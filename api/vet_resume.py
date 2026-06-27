"""
SignalRank — Resume Auditor (Vet Resume)
=========================================
Analyzes uploaded resumes using Gemini to extract structured data:
skills, experience, education, and generates an embedding for RAG.

Fixes:
- Replaced deprecated PyPDF2 with pypdf (modern, better extraction)
- Added DOCX support
- Better text extraction with layout awareness
- Proper error messages for different failure modes

Endpoint:
- POST /api/vet-resume → Analyze a resume and return structured audit
"""

import io
from fastapi import APIRouter, Request, UploadFile, File, Form
from fastapi.responses import JSONResponse

# Use modern pypdf instead of deprecated PyPDF2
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


def extract_text_from_pdf(content: bytes) -> str:
    """Extract text from PDF using pypdf with robust fallbacks."""
    try:
        pdf_reader = PdfReader(io.BytesIO(content))

        # Method A: layout extraction
        parts_layout = []
        for page in pdf_reader.pages:
            try:
                tx = page.extract_text(extraction_mode="layout")
                if tx and tx.strip():
                    parts_layout.append(tx)
            except Exception:
                continue
        text_layout = "\n\n".join(parts_layout).strip()

        # Method B: basic extraction
        parts_basic = []
        for page in pdf_reader.pages:
            try:
                tx = page.extract_text()
                if tx and tx.strip():
                    parts_basic.append(tx)
            except Exception:
                continue
        text_basic = "\n\n".join(parts_basic).strip()

        # Compare and return the better result
        if len(text_layout) >= len(text_basic):
            return text_layout
        return text_basic
    except Exception as e:
        print(f"[ResumeParser] PDF extraction failed: {e}")
        raise ValueError(f"Could not read PDF file: {str(e)}")


def extract_text_from_docx(content: bytes) -> str:
    """Extract text from DOCX file."""
    try:
        import docx
        doc = docx.Document(io.BytesIO(content))
        paragraphs = [para.text for para in doc.paragraphs if para.text.strip()]
        return "\n".join(paragraphs)
    except ImportError:
        raise ValueError("DOCX support requires python-docx. Please upload a PDF instead.")
    except Exception as e:
        raise ValueError(f"Could not read DOCX file: {str(e)}")


@router.post("/api/vet-resume")
async def vet_resume(
    resume_file: UploadFile = File(...),
    candidate_id: str = Form(None),
    job_id: str = Form(None)
):
    """
    Analyze a resume file and return structured audit data.
    Supports PDF, TXT, and DOCX formats.
    """
    try:
        content = await resume_file.read()
        filename = (resume_file.filename or "").lower()
        resume_text = ""

        print(f"[ResumeParser] Processing file: {resume_file.filename}, size: {len(content)} bytes")

        if filename.endswith(".pdf"):
            resume_text = extract_text_from_pdf(content)
        elif filename.endswith(".docx"):
            resume_text = extract_text_from_docx(content)
        elif filename.endswith(".doc"):
            return JSONResponse(
                status_code=400,
                content={"error": "Old .doc format is not supported. Please convert to PDF or .docx and try again."},
            )
        else:
            # Assume plain text
            resume_text = content.decode("utf-8", errors="ignore")

        resume_text = resume_text.strip()
        print(f"[ResumeParser] Extracted {len(resume_text)} characters from resume")

        if not resume_text or len(resume_text) < 50:
            return JSONResponse(
                status_code=400,
                content={
                    "error": "Resume text could not be extracted or is too short. "
                             "This may happen with scanned/image PDFs. "
                             "Please try a text-based PDF or paste your resume as a .txt file."
                },
            )

        # Add job context if available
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

        print("[ResumeParser] Sending to Gemini for analysis...")
        # Analyze with Gemini
        audit = await generate_structured_output(
            prompt=prompt,
            system_instruction=RESUME_AUDIT_PROMPT,
            temperature=0.2,
        )
        print(f"[ResumeParser] Gemini analysis complete. Candidate: {audit.get('candidate_name', 'Unknown')}")

        # Ensure score fields are integers
        for score_field in ["impact_score", "technical_skills_score", "clarity_score"]:
            if score_field in audit:
                try:
                    audit[score_field] = int(audit[score_field])
                except (TypeError, ValueError):
                    audit[score_field] = 70  # Default score

        # Generate embedding for future RAG matching
        try:
            skills_text = " ".join(
                audit.get("skills", {}).get("technical", [])
                + audit.get("skills", {}).get("soft", [])
            )
            embed_text = f"{audit.get('summary', '')} {skills_text} {audit.get('current_title', '')}"
            embedding = await generate_embedding(embed_text)

            # If candidate_id is provided, update their profile
            if candidate_id and candidate_id not in ("undefined", "null", ""):
                try:
                    supabase = get_supabase_admin()
                    supabase.table("profiles").update(
                        {
                            "full_name": audit.get("candidate_name", ""),
                            "resume_embedding": embedding,
                        }
                    ).eq("id", candidate_id).execute()
                except Exception as profile_err:
                    print(f"[ResumeParser] Warning: Could not update profile: {profile_err}")

            audit["embedding_generated"] = True
        except Exception as embed_err:
            print(f"[ResumeParser] Embedding Error: {embed_err}")
            audit["embedding_generated"] = False

        return JSONResponse(content=audit)

    except RuntimeError as re:
        # Specifically catch the "All providers exhausted" error from gemini_client
        error_msg = str(re)
        print(f"[ResumeParser] AI Provider Error: {error_msg}")
        # Return a 503 Service Unavailable, which is more specific than 500
        return JSONResponse(
            status_code=503,
            content={"error": "The AI analysis service is temporarily unavailable due to high traffic or provider issues. Please try again in a few minutes."},
        )
    except ValueError as ve:
        # Known/expected errors (bad file format, etc.)
        print(f"[ResumeParser] Validation Error: {ve}")
        return JSONResponse(
            status_code=400,
            content={"error": str(ve)},
        )
    except Exception as e:
        print(f"[ResumeParser] Fatal Error: {type(e).__name__}: {e}")
        error_msg = str(e)
        
        # Provide helpful messages for common Gemini errors
        if "quota" in error_msg.lower() or "429" in error_msg.lower():
            error_msg = "AI service quota exceeded. Please wait a moment and try again."
        elif "api_key" in error_msg.lower() or "invalid" in error_msg.lower():
            error_msg = "AI service configuration error. Please contact support."
        
        return JSONResponse(
            status_code=500,
            content={"error": f"Resume analysis failed: {error_msg}"},
        )
