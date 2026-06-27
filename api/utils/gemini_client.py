"""
SignalRank — Multi-Provider AI Client
======================================
Priority chain: Gemini Key 1 → Gemini Key 2 → Gemini Key 3 → Groq Key 1 → Groq Key 2

Available confirmed Gemini models (verified from ListModels):
  gemini-3.5-flash, gemini-2.0-flash, gemini-2.0-flash-lite

Groq free-tier models (always fallback):
  llama-3.3-70b-versatile → llama-3.1-8b-instant → gemma2-9b-it

If ALL providers are exhausted → returns a friendly error instead of crashing.
"""

import os
import sys
import asyncio
import json
import re
from dotenv import load_dotenv

# Force UTF-8 stdout so Unicode chars in print() don't crash on Windows cp1252
try:
    if hasattr(sys.stdout, 'reconfigure'):
        sys.stdout.reconfigure(encoding='utf-8', errors='replace')
except Exception:
    pass

# Load .env from both current dir and parent dir
load_dotenv(override=False)
load_dotenv(dotenv_path=os.path.join(os.path.dirname(__file__), "..", ".env"), override=False)

# ─── Gemini setup ───────────────────────────────────────────
from google import genai
from google.genai import types as gtypes
from google.api_core import exceptions as google_exceptions

# Collect all non-empty Gemini keys
_GEMINI_KEYS = [
    k for k in [
        os.environ.get("GEMINI_API_KEY", ""),
        os.environ.get("GEMINI_API_KEY_2", ""),
        os.environ.get("GEMINI_API_KEY_3", ""),
    ] if k and k.strip()
]

# Verified available models for this account (from ListModels check)
GEMINI_MODELS = [
    os.environ.get("GEMINI_MODEL", "gemini-3.5-flash"),
    "gemini-2.0-flash",
    "gemini-2.0-flash-lite",
]
GEMINI_EMBEDDING_MODEL = os.environ.get("GEMINI_EMBEDDING_MODEL", "text-embedding-004")

# ─── Groq setup ─────────────────────────────────────────────
try:
    from groq import Groq as GroqClient, AsyncGroq as AsyncGroqClient
    _GROQ_AVAILABLE = True
except ImportError:
    _GROQ_AVAILABLE = False

_GROQ_KEYS = [
    k for k in [
        os.environ.get("GROQ_API_KEY_1", ""),
        os.environ.get("GROQ_API_KEY_2", ""),
    ] if k and k.strip()
]

# Groq free-tier models (best → fastest)
GROQ_MODELS = [
    "llama-3.3-70b-versatile",
    "llama-3.1-70b-versatile",
    "llama-3.1-8b-instant",
    "gemma2-9b-it",
]


def _is_quota_error(err_str: str) -> bool:
    """Detect quota/rate-limit errors that should trigger fallback."""
    keywords = ["quota", "429", "resource_exhausted", "rate_limit", "rate limit",
                "too many requests", "limit exceeded", "tokens per"]
    return any(kw in err_str.lower() for kw in keywords)


def _is_model_error(err_str: str) -> bool:
    """Detect model-not-found errors that should skip to next model."""
    keywords = ["404", "not_found", "not found", "invalid model", "model not",
                "not supported", "not exist"]
    return any(kw in err_str.lower() for kw in keywords)


def _is_transient_error(err_str: str) -> bool:
    """Detect transient server errors worth retrying."""
    keywords = ["503", "500", "502", "deadline", "unavailable", "timeout",
                "internal error", "server error"]
    return any(kw in err_str.lower() for kw in keywords)


# ─── Core generation logic ───────────────────────────────────

async def _gemini_generate(key: str, model: str, prompt, system_instruction: str,
                     temperature: float, max_tokens: int, json_mode: bool = False) -> str:
    """Single async Gemini generation call. Returns text."""
    genai.configure(api_key=key)
    config_kwargs = {
        "temperature": temperature,
        "max_output_tokens": max_tokens,
    }
    if json_mode:
        config_kwargs["response_mime_type"] = "application/json"

    config = gtypes.GenerateContentConfig(**config_kwargs)
    model_instance = genai.GenerativeModel(
        model_name=model,
        generation_config=config,
        system_instruction=system_instruction if system_instruction else None
    )
    response = await model_instance.generate_content_async(contents=prompt)
    return response.text


async def _groq_generate(key: str, model: str, prompt: str, system_instruction: str,
                   temperature: float, max_tokens: int, json_mode: bool = False) -> str:
    """Single async Groq generation call. Returns text."""
    if not _GROQ_AVAILABLE:
        raise RuntimeError("Groq package not installed")

    client = AsyncGroqClient(api_key=key)
    messages = []
    if system_instruction:
        messages.append({"role": "system", "content": system_instruction})
    messages.append({"role": "user", "content": prompt if isinstance(prompt, str) else str(prompt)})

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


async def _multi_provider_generate(prompt, system_instruction: str = "", temperature: float = 0.7,
                              max_tokens: int = 2048, json_mode: bool = False) -> str:
    """
    Smart provider cascade:
    1. Try each Gemini key × each Gemini model
    2. Fall back to each Groq key × each Groq model
    3. Raise a clear error if everything fails
    """
    all_errors = []

    # ── Phase 1: Gemini ──────────────────────────────────────
    for key_idx, key in enumerate(_GEMINI_KEYS):
        for model in GEMINI_MODELS:
            attempt_label = f"Gemini key#{key_idx+1}/{model}"
            for retry in range(2):  # 2 retries for transient errors
                try:
                    print(f"[AI] Trying {attempt_label} (attempt {retry+1})")
                    text = await _gemini_generate(key, model, prompt, system_instruction,
                                            temperature, max_tokens, json_mode)
                    print(f"[AI] OK  Success with {attempt_label}")
                    return text
                except Exception as e:
                    err = str(e)
                    all_errors.append(f"{attempt_label}: {err[:120]}")

                    if _is_quota_error(err):
                        print(f"[AI] QUOTA  on {attempt_label} -> trying next")
                        break  # skip to next model/key

                    if _is_model_error(err):
                        print(f"[AI] SKIP  Model not found: {model} -> skipping model")
                        break  # skip retries, try next model

                    if _is_transient_error(err):
                        wait = 1 * (2 ** retry) # 1s, 2s
                        print(f"[AI] RETRY Transient error on {attempt_label}, retrying in {wait}s...")
                        await asyncio.sleep(wait)
                        continue

                    # Unknown error — skip this combination
                    print(f"[AI] ERR   Unknown error on {attempt_label}: {err[:80]}")
                    break

    # ── Phase 2: Groq fallback ───────────────────────────────
    if _GROQ_AVAILABLE and _GROQ_KEYS:
        print("[AI] All Gemini providers exhausted -> falling back to Groq")
        for key_idx, key in enumerate(_GROQ_KEYS):
            for model in GROQ_MODELS:
                attempt_label = f"Groq key#{key_idx+1}/{model}"
                try:
                    print(f"[AI] Trying {attempt_label}")
                    text = await _groq_generate(key, model, prompt, system_instruction,
                                          temperature, min(max_tokens, 8192), json_mode)
                    print(f"[AI] OK  Success with {attempt_label}")
                    return text
                except Exception as e:
                    err = str(e)
                    all_errors.append(f"{attempt_label}: {err[:120]}")

                    if _is_quota_error(err):
                        print(f"[AI] QUOTA Groq {attempt_label} -> trying next Groq model")
                        continue

                    print(f"[AI] ERR  Groq error on {attempt_label}: {err[:80]}")
                    continue

    # ── All providers failed ─────────────────────────────────
    summary = "\n".join(all_errors[-6:])  # Show last 6 errors
    raise RuntimeError(
        f"All AI providers exhausted.\n"
        f"Recent errors:\n{summary}\n\n"
        f"Solutions:\n"
        f"  1. Add more Gemini keys at https://aistudio.google.com (GEMINI_API_KEY_2)\n"
        f"  2. Add more Groq keys at https://console.groq.com (GROQ_API_KEY_2)\n"
        f"  3. Wait a few minutes for quotas to reset"
    )


# ─── Public API (same interface as before) ──────────────────

async def generate_text(prompt: str, system_instruction: str = "",
                  temperature: float = 0.7, max_tokens: int = 2048) -> str:
    """Generate text using the best available provider."""
    return await _multi_provider_generate(
        prompt=prompt,
        system_instruction=system_instruction,
        temperature=temperature,
        max_tokens=max_tokens,
        json_mode=False,
    )


async def generate_structured_output(prompt: str, system_instruction: str = "",
                                response_schema: dict = None,
                                temperature: float = 0.3) -> dict:
    """
    Generate structured JSON output.
    Tries Gemini native JSON mode, falls back to Groq with JSON instructions.
    """
    # For Groq fallback, we need the system prompt to explicitly demand JSON
    json_system = system_instruction
    if system_instruction and "json" not in system_instruction.lower():
        json_system = system_instruction + "\n\nIMPORTANT: Respond with ONLY valid JSON matching the schema above. No markdown, no explanation."

    raw = await _multi_provider_generate(
        prompt=prompt,
        system_instruction=json_system,
        temperature=temperature,
        max_tokens=4096,
        json_mode=True,
    )

    # Parse JSON from response
    try:
        return json.loads(raw)
    except json.JSONDecodeError:
        text = raw.strip()
        # Strip markdown code fences (use MULTILINE so ^ and $ match per-line)
        text = re.sub(r'^```(?:json)?\s*', '', text, flags=re.MULTILINE)
        text = re.sub(r'^```\s*$', '', text, flags=re.MULTILINE)
        try:
            return json.loads(text.strip())
        except json.JSONDecodeError:
            # Last resort: find the outermost JSON object by tracking brace depth.
            # Avoids the greedy re.DOTALL approach that can swallow trailing garbage.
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
                            candidate = text[start:idx + 1]
                            try:
                                return json.loads(candidate)
                            except json.JSONDecodeError:
                                break
            raise ValueError(
                f"Could not parse JSON from AI response. "
                f"Raw response snippet: {raw[:300]}"
            )


async def generate_text_stream(prompt: str, system_instruction: str = "",
                         history: list = None, temperature: float = 0.7,
                         max_tokens: int = 2048):
    """
    Stream text from the best available provider.
    Gemini: real SSE stream. Groq: simulates streaming by chunking response.
    """
    # Try Gemini streaming first
    for key_idx, key in enumerate(_GEMINI_KEYS):
        for model in GEMINI_MODELS:
            try:
                genai.configure(api_key=key)
                config_kwargs = {"temperature": temperature, "max_output_tokens": max_tokens}

                config = gtypes.GenerateContentConfig(**config_kwargs)
                contents = []
                
                # NOTE: Gemini API v1 doesn't support system_instruction with history in streaming
                if system_instruction and not history:
                    contents.append(gtypes.Content(parts=[gtypes.Part.from_text(system_instruction)], role="system"))
                if history:
                    for msg in history:
                        contents.append(gtypes.Content(
                            role=msg["role"],
                            parts=[gtypes.Part.from_text(text=msg["text"])],
                        ))
                contents.append(gtypes.Content(
                    role="user",
                    parts=[gtypes.Part.from_text(text=prompt)],
                ))

                print(f"[AI] Streaming with Gemini key#{key_idx+1}/{model}")
                model_instance = genai.GenerativeModel(model_name=model, generation_config=config)
                
                response = await model_instance.generate_content_async(contents, stream=True)
                async for chunk in response:
                    if chunk.text:
                        yield chunk.text
                return  # Success

            except Exception as e:
                err = str(e)
                if _is_quota_error(err) or _is_model_error(err):
                    print(f"[AI] Stream fallback from Gemini key#{key_idx+1}/{model}: {err[:100]}")
                    continue
                # For other errors, raise them to be caught by the endpoint
                print(f"[AI] Stream error on Gemini key#{key_idx+1}/{model}: {err}")
                raise e

    # Groq fallback — simulate streaming by yielding word-by-word
    if _GROQ_AVAILABLE and _GROQ_KEYS:
        print("[AI] Stream: falling back to Groq (non-streaming)")
        for key_idx, key in enumerate(_GROQ_KEYS):
            for model in GROQ_MODELS:
                try:
                    # Build messages with history
                    messages = []
                    if system_instruction:
                        messages.append({"role": "system", "content": system_instruction})
                    if history:
                        for msg in history:
                            role = "assistant" if msg["role"] == "model" else "user"
                            messages.append({"role": role, "content": msg["text"]})
                    messages.append({"role": "user", "content": prompt})

                    client = AsyncGroqClient(api_key=key)
                    # Use actual streaming from Groq
                    stream = await client.chat.completions.create(
                        model=model,
                        messages=messages,
                        temperature=temperature,
                        max_tokens=min(max_tokens, 8192),
                        stream=True,
                    )
                    print(f"[AI] OK Streaming with Groq key#{key_idx+1}/{model}")
                    async for chunk in stream:
                        delta = chunk.choices[0].delta.content
                        if delta:
                            yield delta
                    return

                except Exception as e:
                    err = str(e)
                    if _is_quota_error(err):
                        continue
                    raise e

    raise RuntimeError("All providers exhausted for streaming")


async def generate_embedding(text: str) -> list:
    """
    Generate embedding vector using Gemini's embedding model.
    Groq does not support embeddings, so this Gemini-only with graceful fallback.
    """
    for key in _GEMINI_KEYS:
        try:
            genai.configure(api_key=key)
            result = await genai.embed_content_async(
                model=GEMINI_EMBEDDING_MODEL,
                content=text,
            )
            return result["embedding"]
        except (Exception, google_exceptions.GoogleAPICallError) as e:
            err = str(e)
            if _is_quota_error(err):
                continue
            print(f"[AI] Embedding error: {err[:80]}")
            # Return zero vector as fallback (won't break the app)
            return [0.0] * 768

    print("[AI] Warning: All Gemini keys exhausted for embedding, returning zero vector")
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
    print(f"[AI] [OK] Multi-provider client ready: {' + '.join(providers)}")
