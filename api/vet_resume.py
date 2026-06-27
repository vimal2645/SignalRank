"""
SignalRank — Resume Auditor (Vet Resume)
=========================================
Analyzes uploaded resumes using Gemini to extract structured data:
skills, experience, education, and generates an embedding for RAG.

Extraction pipeline (best-of-three):
  1. pypdf layout mode
  2. pypdf basic mode
  3. pdfminer.six (robust fallback for complex PDFs)

Endpoint:
  POST /api/vet-resume → Analyze a resume and return structured audit
"""

import io
from fastapi import APIRouter, UploadFile, File, Form
from fastapi.responses import JSONResponse

from pypdf import PdfReader

from .utils.supabase_client import get_supabase_admin
from .utils.gemini_client import generate_structured_output, generate_embedding

router = APIRouter()

RESUME_AUDIT_PROMPT = """You are an expert resume auditor. Analyze the provided resume text and extract structured information.

## Output Format (JSON):
{
    "candidate_name": "Full Name",
    "email": "email@example.com",
    "phone": "phone number or null",
    "location": "City, State/Country",
    "current_title": "Current Job Title",
    "years_experience": number,
    "education": [
        {
            "degree": "Degree Name",
            "institution": "University Name",
            "year": "Graduation Year",
            "field": "Field of Study"
        }
    ],
    "skills": {
        "technical": ["Python", "React", "AWS"],
        "soft": ["Leadership", "Communication"],
        "tools": ["Git", "Docker", "Figma"]
    },
    "experience": [
        {
            "title": "Job Title",
            "company": "Company Name",
            "duration": "Start - End",
            "highlights": ["Key achievement 1", "Key achievement 2"]
        }
    ],
    "certifications": ["Cert 1", "Cert 2"],
    "summary": "2-3 sentence professional summary",
    "strengths": ["Top strength 1", "Top strength 2", "Top strength 3"],
    "red_flags": ["Any concern or gap noted"],
    "impact_score": 85,
    "technical_skills_score": 80,
    "clarity_score": 90,
    "recommended_roles": ["Role 1", "Role 2"],
    "technical_gaps": ["Missing skill 1", "Missing skill 2"],
    "focus_areas": ["Area to prep 1", "Area to prep 2"]
}

## Guidelines:
- Extract ALL skills mentioned, categorized properly
- Note any employment gaps as red_flags
- Score quality based on: clarity, relevance, achievement-oriented language
- Be thorough but honest — don't infer skills not mentioned
- If any field is not present, use null or empty array
- impact_score, technical_skills_score, and clarity_score must be integers 0-100
"""


def _extract_with_pypdf(content: bytes) -> tuple[str, str]:
    """
    Extract text from PDF using pypdf.
    Returns (text, method_used) for the best result from two pypdf methods.
    """
    try:
        reader = PdfReader(io.BytesIO(content))
    except Exception as e:
        raise ValueError(f"Invalid or corrupted PDF: {e}")

    # Method A: layout-aware extraction
    layout_parts = []
    for page in reader.pages:
        try:
            tx = page.extract_text(extraction_mode="layout")
            if tx and tx.strip():
                layout_parts.append(tx)
        except Exception:
            try:
                tx = page.extract_text()
                if tx and tx.strip():
                    layout_parts.append(tx)
            except Exception:
                pass
    text_layout = "\n\n".join(layout_parts).strip()

    # Method B: plain extraction
    basic_parts = []
    for page in reader.pages:
        try:
            tx = page.extract_text()
            if tx and tx.strip():
                basic_parts.append(tx)
        except Exception:
            pass
    text_basic = "\n\n".join(basic_parts).strip()

    if len(text_layout) >= len(text_basic):
        return text_layout, "pypdf_layout"
    return text_basic, "pypdf_basic"


def _extract_with_pdfminer(content: bytes) -> str:
    """
    Extract text from PDF using pdfminer.six (robust fallback).
    Handles complex layouts, multi-column resumes, and unusual fonts better than pypdf.
    """
    try:
        from pdfminer.high_level import extract_text as pdfminer_extract
        return pdfminer_extract(io.BytesIO(content)).strip()
    except ImportError:
        return ""
    except Exception as e:
        print(f"[ResumeParser] pdfminer extraction failed: {e}")
        return ""


def extract_text_from_pdf(content: bytes) -> str:
    """
    Multi-method PDF text extraction. Tries three strategies and returns the best result.
    Priority: pypdf_layout → pypdf_basic → pdfminer.six
    Returns whichever method yields the most text (>= 50 chars).
    """
    texts = {}

    # Try pypdf first (usually fastest)
    try:
        text, method = _extract_with_pypdf(content)
        if text:
            texts[method] = text
    except ValueError:
        raise  # Re-raise validation errors (corrupted PDF, etc.)
    except Exception as e:
        print(f"[ResumeParser] pypdf failed: {e}")

    # Try pdfminer as fallback or to get a competing result
    pdfminer_text = _extract_with_pdfminer(content)
    if pdfminer_text:
        texts["pdfminer"] = pdfminer_text

    if not texts:
        raise ValueError(
            "Could not extract text from this PDF. "
            "The file may be image-based (scanned). "
            "Please try a text-based PDF or paste your resume as a .txt file."
        )

    # Return the longest extraction
    best_method, best_text = max(texts.items(), key=lambda kv: len(kv[1]))
    print(f"[ResumeParser] Best extraction: {best_method} ({len(best_text)} chars)")
    return best_text


def extract_text_from_docx(content: bytes) -> str:
    """Extract text from DOCX including tables and headers."""
    try:
        import docx
        doc = docx.Document(io.BytesIO(content))
        parts = []

        # Paragraphs
        for para in doc.paragraphs:
            if para.text.strip():
                parts.append(para.text)

        # Tables (important: resumes often have skill/experience tables)
        for table in doc.tables:
            for row in table.rows:
                row_text = " | ".join(
                    cell.text.strip() for cell in row.cells if cell.text.strip()
                )
                if row_text:
                    parts.append(row_text)

        return "\n".join(parts)
    except ImportError:
        raise ValueError(
            "DOCX support requires python-docx. "
            "Please upload a PDF or .txt file instead."
        )
    except Exception as e:
        raise ValueError(f"Could not read DOCX file: {str(e)}")


@router.post("/api/vet-resume")
async def vet_resume(
    resume_file: UploadFile = File(...),
    candidate_id: str = Form(None),
    job_id: str = Form(None),
):
    """
    Analyze a resume file and return structured audit data.
    Supports PDF, DOCX, and TXT formats.
    """
    try:
        content = await resume_file.read()
        filename = (resume_file.filename or "").lower()
        resume_text = ""

        print(
            f"[ResumeParser] Processing: {resume_file.filename}, "
            f"size: {len(content):,} bytes"
        )

        if filename.endswith(".pdf"):
            resume_text = extract_text_from_pdf(content)
        elif filename.endswith(".docx"):
            resume_text = extract_text_from_docx(content)
        elif filename.endswith(".doc"):
            return JSONResponse(
                status_code=400,
                content={
                    "error": (
                        "Old .doc format is not supported. "
                        "Please convert to PDF or .docx and try again."
                    )
                },
            )
        else:
            # Assume plain text (UTF-8 with fallback)
            resume_text = content.decode("utf-8", errors="ignore")

        resume_text = resume_text.strip()
        print(f"[ResumeParser] Extracted {len(resume_text):,} characters")

        if not resume_text or len(resume_text) < 50:
            return JSONResponse(
                status_code=400,
                content={
                    "error": (
                        "Resume text could not be extracted or is too short. "
                        "This may happen with image-based (scanned) PDFs. "
                        "Please try a text-based PDF or paste your resume as a .txt file."
                    )
                },
            )

        # Build the analysis prompt
        prompt_parts = [f"## Resume to Analyze:\n\n{resume_text}"]

        if job_id:
            try:
                supabase = get_supabase_admin()
                job = (
                    supabase.table("job_postings")
                    .select("title, description, skills_required, requirements")
                    .eq("id", job_id)
                    .single()
                    .execute()
                )
                if job.data:
                    prompt_parts.append(
                        f"\n## Target Job (evaluate fit):\n"
                        f"- Title: {job.data.get('title', 'N/A')}\n"
                        f"- Required Skills: {', '.join(job.data.get('skills_required', []))}\n"
                        f"- Requirements: {', '.join(job.data.get('requirements', []))}\n"
                    )
            except Exception as job_err:
                print(f"[ResumeParser] Warning: Could not fetch job context: {job_err}")

        prompt = "\n".join(prompt_parts)

        print("[ResumeParser] Sending to AI for analysis...")
        audit = await generate_structured_output(
            prompt=prompt,
            system_instruction=RESUME_AUDIT_PROMPT,
            temperature=0.2,
        )
        print(
            f"[ResumeParser] Analysis complete. "
            f"Candidate: {audit.get('candidate_name', 'Unknown')}"
        )

        # Coerce score fields to integers
        for field in ["impact_score", "technical_skills_score", "clarity_score"]:
            if field in audit:
                try:
                    audit[field] = max(0, min(100, int(audit[field])))
                except (TypeError, ValueError):
                    audit[field] = 70

        # Generate embedding for RAG matching
        try:
            skills_text = " ".join(
                audit.get("skills", {}).get("technical", [])
                + audit.get("skills", {}).get("soft", [])
            )
            embed_text = (
                f"{audit.get('summary', '')} "
                f"{skills_text} "
                f"{audit.get('current_title', '')}"
            )
            embedding = await generate_embedding(embed_text)

            if candidate_id and candidate_id not in ("undefined", "null", ""):
                try:
                    supabase = get_supabase_admin()
                    supabase.table("profiles").update(
                        {
                            "full_name": audit.get("candidate_name") or None,
                            "resume_embedding": embedding,
                        }
                    ).eq("id", candidate_id).execute()
                except Exception as profile_err:
                    print(
                        f"[ResumeParser] Warning: Could not update profile: {profile_err}"
                    )

            audit["embedding_generated"] = True
        except Exception as embed_err:
            print(f"[ResumeParser] Embedding error: {embed_err}")
            audit["embedding_generated"] = False

        return JSONResponse(content=audit)

    except RuntimeError as re:
        error_msg = str(re)
        print(f"[ResumeParser] AI Provider Error: {error_msg}")
        return JSONResponse(
            status_code=503,
            content={
                "error": (
                    "The AI analysis service is temporarily unavailable. "
                    "Please try again in a few minutes."
                )
            },
        )
    except ValueError as ve:
        print(f"[ResumeParser] Validation Error: {ve}")
        return JSONResponse(status_code=400, content={"error": str(ve)})
    except Exception as e:
        print(f"[ResumeParser] Fatal Error: {type(e).__name__}: {e}")
        error_msg = str(e)
        if "quota" in error_msg.lower() or "429" in error_msg.lower():
            error_msg = "AI quota exceeded. Please wait a moment and try again."
        elif "api_key" in error_msg.lower() or "invalid" in error_msg.lower():
            error_msg = "AI configuration error. Please contact support."
        return JSONResponse(
            status_code=500,
            content={"error": f"Resume analysis failed: {error_msg}"},
        )
