"""
SignalRank — Multi-Provider AI Client
======================================
Priority chain: Gemini Key 1 → Gemini Key 2 → Gemini Key 3 → Groq Key 1 → Groq Key 2

Uses google-genai SDK v1.x (new API).
Groq free-tier models as fallback when Gemini quota exceeded.

If ALL providers are exhausted → raises a RuntimeError with a clear message.
"""

import os
import asyncio
import json
import re
import sys
from dotenv import load_dotenv

# Force UTF-8 stdout
try:
    if hasattr(sys.stdout, 'reconfigure'):
        sys.stdout.reconfigure(encoding='utf-8', errors='replace')
except Exception:
    pass

# Load .env from both current dir and parent dir
load_dotenv(override=False)
load_dotenv(dotenv_path=os.path.join(os.path.dirname(__file__), "..", ".env"), override=False)
load_dotenv(dotenv_path=os.path.join(os.path.dirname(__file__), "..", "..", ".env"), override=False)

# ─── Google Gemini SDK (google-genai v1.x) ─────────────────
from google import genai
from google.genai import types as gtypes

# Collect all non-empty Gemini keys
_GEMINI_KEYS = [
    k for k in [
        os.environ.get("GEMINI_API_KEY", ""),
        os.environ.get("GEMINI_API_KEY_2", ""),
        os.environ.get("GEMINI_API_KEY_3", ""),
    ] if k and k.strip()
]

# Model fallback chain — verified Gemini models
GEMINI_MODELS = [
    os.environ.get("GEMINI_MODEL", "gemini-2.0-flash"),
    "gemini-2.0-flash",
    "gemini-2.0-flash-lite",
    "gemini-1.5-flash",
]
# Deduplicate while preserving order
_seen = set()
GEMINI_MODELS = [m for m in GEMINI_MODELS if not (m in _seen or _seen.add(m))]

GEMINI_EMBEDDING_MODEL = os.environ.get("GEMINI_EMBEDDING_MODEL", "text-embedding-004")

# ─── Groq fallback ─────────────────────────────────────────
try:
    from groq import AsyncGroq as AsyncGroqClient
    _GROQ_AVAILABLE = True
except ImportError:
    _GROQ_AVAILABLE = False

_GROQ_KEYS = [
    k for k in [
        os.environ.get("GROQ_API_KEY_1", ""),
        os.environ.get("GROQ_API_KEY_2", ""),
    ] if k and k.strip()
]

GROQ_MODELS = [
    "llama-3.3-70b-versatile",
    "llama-3.1-70b-versatile",
    "llama-3.1-8b-instant",
    "gemma2-9b-it",
]


# ─── Error classification ───────────────────────────────────

def _is_quota_error(err_str: str) -> bool:
    keywords = ["quota", "429", "resource_exhausted", "rate_limit", "rate limit",
                "too many requests", "limit exceeded", "tokens per"]
    return any(kw in err_str.lower() for kw in keywords)


def _is_model_error(err_str: str) -> bool:
    keywords = ["404", "not_found", "not found", "invalid model", "model not",
                "not supported", "does not exist", "unknown model"]
    return any(kw in err_str.lower() for kw in keywords)


def _is_transient_error(err_str: str) -> bool:
    keywords = ["503", "500", "502", "deadline", "unavailable", "timeout",
                "internal error", "server error"]
    return any(kw in err_str.lower() for kw in keywords)


# ─── Gemini Client factory ──────────────────────────────────

def _gemini_client(key: str) -> genai.Client:
    return genai.Client(api_key=key)


def _build_contents(prompt, history: list = None):
    """Build the contents list for a Gemini request."""
    contents = []
    if history:
        for msg in history:
            role = msg.get("role", "user")
            text = msg.get("text", "") or msg.get("content", "")
            contents.append(
                gtypes.Content(
                    role=role,
                    parts=[gtypes.Part.from_text(text=text)],
                )
            )
    # Add the current prompt
    if isinstance(prompt, str):
        contents.append(
            gtypes.Content(role="user", parts=[gtypes.Part.from_text(text=prompt)])
        )
    else:
        contents.extend(prompt)  # already a list of Content objects
    return contents


# ─── Single-call generators ─────────────────────────────────

async def _gemini_generate(
    key: str, model: str, prompt, system_instruction: str,
    temperature: float, max_tokens: int,
    history: list = None, json_mode: bool = False
) -> str:
    """Single async Gemini generation call using google-genai SDK v1.x."""
    client = _gemini_client(key)
    config_kwargs = {
        "temperature": temperature,
        "max_output_tokens": max_tokens,
    }
    if system_instruction:
        config_kwargs["system_instruction"] = system_instruction
    if json_mode:
        config_kwargs["response_mime_type"] = "application/json"

    config = gtypes.GenerateContentConfig(**config_kwargs)
    contents = _build_contents(prompt, history)

    response = await client.aio.models.generate_content(
        model=model,
        contents=contents,
        config=config,
    )
    return response.text


async def _groq_generate(
    key: str, model: str, prompt: str, system_instruction: str,
    temperature: float, max_tokens: int,
    history: list = None, json_mode: bool = False
) -> str:
    """Single async Groq generation call."""
    if not _GROQ_AVAILABLE:
        raise RuntimeError("Groq package not installed")

    client = AsyncGroqClient(api_key=key)
    messages = []
    if system_instruction:
        messages.append({"role": "system", "content": system_instruction})
    if history:
        for msg in history:
            role = "assistant" if msg.get("role") == "model" else "user"
            text = msg.get("text", "") or msg.get("content", "")
            messages.append({"role": role, "content": text})
    messages.append({"role": "user", "content": str(prompt)})

    request_kwargs = {
        "model": model,
        "messages": messages,
        "temperature": temperature,
        "max_tokens": max_tokens,
    }
    if json_mode:
        request_kwargs["response_format"] = {"type": "json_object"}

    response = await client.chat.completions.create(**request_kwargs)
    return response.choices[0].message.content


# ─── Multi-provider cascade ──────────────────────────────────

async def _multi_provider_generate(
    prompt, system_instruction: str = "", temperature: float = 0.7,
    max_tokens: int = 2048, json_mode: bool = False,
    history: list = None
) -> str:
    """
    Smart provider cascade:
    1. Try each Gemini key × each Gemini model
    2. Fall back to each Groq key × each Groq model
    3. Raise a clear error if everything fails
    """
    all_errors = []

    # ── Phase 1: Gemini ─────────────────────────────────────
    for key_idx, key in enumerate(_GEMINI_KEYS):
        for model in GEMINI_MODELS:
            label = f"Gemini key#{key_idx+1}/{model}"
            for retry in range(2):
                try:
                    print(f"[AI] Trying {label} (attempt {retry+1})")
                    text = await _gemini_generate(
                        key, model, prompt, system_instruction,
                        temperature, max_tokens, history, json_mode
                    )
                    print(f"[AI] ✓ Success with {label}")
                    return text
                except Exception as e:
                    err = str(e)
                    all_errors.append(f"{label}: {err[:120]}")

                    if _is_quota_error(err):
                        print(f"[AI] QUOTA on {label} → next key/model")
                        break
                    if _is_model_error(err):
                        print(f"[AI] SKIP model not found: {model}")
                        break
                    if _is_transient_error(err):
                        wait = 1 * (2 ** retry)
                        print(f"[AI] RETRY transient error, waiting {wait}s...")
                        await asyncio.sleep(wait)
                        continue
                    print(f"[AI] ERR unknown error on {label}: {err[:80]}")
                    break

    # ── Phase 2: Groq fallback ───────────────────────────────
    if _GROQ_AVAILABLE and _GROQ_KEYS:
        print("[AI] All Gemini providers exhausted → falling back to Groq")
        for key_idx, key in enumerate(_GROQ_KEYS):
            for model in GROQ_MODELS:
                label = f"Groq key#{key_idx+1}/{model}"
                try:
                    print(f"[AI] Trying {label}")
                    text = await _groq_generate(
                        key, model, prompt, system_instruction,
                        temperature, min(max_tokens, 8192),
                        history, json_mode
                    )
                    print(f"[AI] ✓ Success with {label}")
                    return text
                except Exception as e:
                    err = str(e)
                    all_errors.append(f"{label}: {err[:120]}")
                    if _is_quota_error(err):
                        print(f"[AI] QUOTA on {label} → next Groq model")
                        continue
                    print(f"[AI] ERR on {label}: {err[:80]}")
                    continue

    # ── All providers failed ─────────────────────────────────
    summary = "\n".join(all_errors[-6:])
    raise RuntimeError(
        f"All AI providers exhausted.\n"
        f"Recent errors:\n{summary}\n\n"
        f"Solutions:\n"
        f"  1. Add more Gemini keys at https://aistudio.google.com\n"
        f"  2. Add Groq keys at https://console.groq.com\n"
        f"  3. Wait a few minutes for quotas to reset"
    )


# ─── Public API ─────────────────────────────────────────────

async def generate_text(
    prompt: str,
    system_instruction: str = "",
    temperature: float = 0.7,
    max_tokens: int = 2048,
) -> str:
    """Generate text using the best available provider."""
    return await _multi_provider_generate(
        prompt=prompt,
        system_instruction=system_instruction,
        temperature=temperature,
        max_tokens=max_tokens,
        json_mode=False,
    )


async def generate_structured_output(
    prompt: str,
    system_instruction: str = "",
    response_schema: dict = None,
    temperature: float = 0.3,
) -> dict:
    """
    Generate structured JSON output.
    Tries Gemini native JSON mode, falls back to Groq with explicit JSON instructions.
    """
    json_system = system_instruction
    if system_instruction and "json" not in system_instruction.lower():
        json_system = (
            system_instruction
            + "\n\nIMPORTANT: Respond with ONLY valid JSON. No markdown, no explanation."
        )

    raw = await _multi_provider_generate(
        prompt=prompt,
        system_instruction=json_system,
        temperature=temperature,
        max_tokens=4096,
        json_mode=True,
    )

    # Parse JSON — handle markdown fences and extract outermost object
    try:
        return json.loads(raw)
    except json.JSONDecodeError:
        text = raw.strip()
        # Strip markdown code fences
        text = re.sub(r'^```(?:json)?\s*', '', text, flags=re.MULTILINE)
        text = re.sub(r'^```\s*$', '', text, flags=re.MULTILINE)
        text = text.strip()
        try:
            return json.loads(text)
        except json.JSONDecodeError:
            # Find outermost JSON object by brace tracking
            start = text.find('{')
            if start == -1:
                start = text.find('[')
            if start != -1:
                open_ch = text[start]
                close_ch = '}' if open_ch == '{' else ']'
                depth = 0
                for idx in range(start, len(text)):
                    if text[idx] == open_ch:
                        depth += 1
                    elif text[idx] == close_ch:
                        depth -= 1
                        if depth == 0:
                            try:
                                return json.loads(text[start:idx + 1])
                            except json.JSONDecodeError:
                                break
            raise ValueError(
                f"Could not parse JSON from AI response. "
                f"Raw snippet: {raw[:300]}"
            )


async def generate_text_stream(
    prompt: str,
    system_instruction: str = "",
    history: list = None,
    temperature: float = 0.7,
    max_tokens: int = 2048,
):
    """
    Async generator that streams text from the best available provider.
    Gemini: native SSE stream. Groq: native streaming.
    """
    # ── Gemini streaming ─────────────────────────────────────
    for key_idx, key in enumerate(_GEMINI_KEYS):
        for model in GEMINI_MODELS:
            label = f"Gemini key#{key_idx+1}/{model}"
            try:
                client = _gemini_client(key)
                config_kwargs = {
                    "temperature": temperature,
                    "max_output_tokens": max_tokens,
                }
                if system_instruction:
                    config_kwargs["system_instruction"] = system_instruction
                config = gtypes.GenerateContentConfig(**config_kwargs)
                contents = _build_contents(prompt, history)

                print(f"[AI] Streaming with {label}")
                async for chunk in await client.aio.models.generate_content_stream(
                    model=model,
                    contents=contents,
                    config=config,
                ):
                    if chunk.text:
                        yield chunk.text
                return  # Success

            except Exception as e:
                err = str(e)
                if _is_quota_error(err) or _is_model_error(err):
                    print(f"[AI] Stream fallback from {label}: {err[:100]}")
                    continue
                print(f"[AI] Stream error on {label}: {err}")
                raise

    # ── Groq streaming fallback ──────────────────────────────
    if _GROQ_AVAILABLE and _GROQ_KEYS:
        print("[AI] Stream: falling back to Groq")
        for key_idx, key in enumerate(_GROQ_KEYS):
            for model in GROQ_MODELS:
                label = f"Groq key#{key_idx+1}/{model}"
                try:
                    client = AsyncGroqClient(api_key=key)
                    messages = []
                    if system_instruction:
                        messages.append({"role": "system", "content": system_instruction})
                    if history:
                        for msg in history:
                            role = "assistant" if msg.get("role") == "model" else "user"
                            text = msg.get("text", "") or msg.get("content", "")
                            messages.append({"role": role, "content": text})
                    messages.append({"role": "user", "content": prompt})

                    print(f"[AI] Streaming with {label}")
                    stream = await client.chat.completions.create(
                        model=model,
                        messages=messages,
                        temperature=temperature,
                        max_tokens=min(max_tokens, 8192),
                        stream=True,
                    )
                    async for chunk in stream:
                        delta = chunk.choices[0].delta.content
                        if delta:
                            yield delta
                    return

                except Exception as e:
                    err = str(e)
                    if _is_quota_error(err):
                        continue
                    raise

    raise RuntimeError("All providers exhausted for streaming")


async def generate_embedding(text: str) -> list:
    """
    Generate a vector embedding using Gemini's embedding model.
    Returns a list of floats (768-dim). Falls back to zero vector on failure.
    """
    for key_idx, key in enumerate(_GEMINI_KEYS):
        try:
            client = _gemini_client(key)
            result = await client.aio.models.embed_content(
                model=GEMINI_EMBEDDING_MODEL,
                contents=text,
            )
            # result.embeddings is a list of ContentEmbedding objects
            if result.embeddings and result.embeddings[0].values:
                return list(result.embeddings[0].values)
            # Fallback path
            return [0.0] * 768
        except Exception as e:
            err = str(e)
            if _is_quota_error(err):
                print(f"[AI] Embedding quota on key#{key_idx+1} → next key")
                continue
            print(f"[AI] Embedding error on key#{key_idx+1}: {err[:80]}")
            return [0.0] * 768

    print("[AI] Warning: All Gemini keys exhausted for embedding → zero vector")
    return [0.0] * 768


# ─── Startup validation ──────────────────────────────────────
if not _GEMINI_KEYS and not _GROQ_KEYS:
    print("⚠ WARNING: No AI API keys configured! Set GEMINI_API_KEY or GROQ_API_KEY_1 in .env")
else:
    providers = []
    if _GEMINI_KEYS:
        providers.append(f"{len(_GEMINI_KEYS)} Gemini key(s) × {len(GEMINI_MODELS)} models")
    if _GROQ_KEYS and _GROQ_AVAILABLE:
        providers.append(f"{len(_GROQ_KEYS)} Groq key(s) × {len(GROQ_MODELS)} models")
    print(f"[AI] ✓ Multi-provider client ready: {' + '.join(providers)}")
