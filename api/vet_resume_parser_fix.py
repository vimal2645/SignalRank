"""Resume parsing fix / fallback utilities.

This file is not wired into your FastAPI routes yet.
Use it as a reference if you want to apply the patch in api/vet_resume.py.

Main idea:
- pypdf returns text for most PDFs.
- Some PDFs still yield empty/garbage text.
- Add a deterministic fallback: extract raw text via pypdf 'extract_text()'
  across all pages and prefer whichever yields more non-empty characters.
- Optional: OCR fallback using pytesseract+pdf2image if you later install deps.

No external OCR dependencies are included by default.
"""

from __future__ import annotations

import io
from typing import Tuple

from pypdf import PdfReader


def extract_text_from_pdf_safely(content: bytes) -> Tuple[str, str]:
    """Return (text, method_label)."""
    pdf_reader = PdfReader(io.BytesIO(content))

    # Method A: layout extraction
    parts_layout = []
    for page_num, page in enumerate(pdf_reader.pages):
        try:
            tx = page.extract_text(extraction_mode="layout")
            if tx and tx.strip():
                parts_layout.append(tx)
        except Exception:
            continue
    text_layout = "\n\n".join(parts_layout).strip()

    # Method B: basic extraction
    parts_basic = []
    for page_num, page in enumerate(pdf_reader.pages):
        try:
            tx = page.extract_text()
            if tx and tx.strip():
                parts_basic.append(tx)
        except Exception:
            continue
    text_basic = "\n\n".join(parts_basic).strip()

    if len(text_layout) >= len(text_basic) and len(text_layout) >= 50:
        return text_layout, "pypdf_layout"
    if len(text_basic) >= 50:
        return text_basic, "pypdf_basic"

    # Last resort: return the better of the two even if small
    if len(text_layout) >= len(text_basic):
        return text_layout, "pypdf_layout_fallback_small"
    return text_basic, "pypdf_basic_fallback_small"

