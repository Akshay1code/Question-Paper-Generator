import os
import re
from collections import Counter
from typing import List

import pdfplumber
from docx import Document


def _clean_text(text: str) -> str:
    """Normalize extracted text so downstream chunking is stable."""
    if not text:
        return ""

    cleaned = text.replace("\x00", " ")
    cleaned = re.sub(r"\r\n?", "\n", cleaned)
    cleaned = re.sub(r"[ \t]+", " ", cleaned)
    cleaned = re.sub(r"\n{3,}", "\n\n", cleaned)
    return cleaned.strip()


def extract_text_from_pdf(file_path: str) -> str:
    """Extract and clean text from a PDF file without re-reading it later."""
    if not file_path or not os.path.exists(file_path):
        return ""

    page_texts: List[str] = []

    try:
        with pdfplumber.open(file_path) as pdf:
            if not pdf.pages:
                return ""

            for page in pdf.pages:
                raw_text = page.extract_text() if page else ""
                cleaned_page = _clean_text(raw_text or "")
                if cleaned_page:
                    page_texts.append(cleaned_page)
    except Exception as exc:
        print(f"PDF extraction error: {exc}", flush=True)
        return ""

    return "\n\n".join(page_texts).strip()


def chunk_text(text: str, chunk_size: int = 1200) -> List[str]:
    """Split text into readable chunks near the requested character size."""
    cleaned_text = _clean_text(text)
    if not cleaned_text:
        return []

    paragraphs = [part.strip() for part in cleaned_text.split("\n\n") if part.strip()]
    if not paragraphs:
        return []

    chunks: List[str] = []
    current_chunk = ""
    max_chunk_size = max(chunk_size, 1000)

    for paragraph in paragraphs:
        if len(paragraph) > max_chunk_size:
            if current_chunk:
                chunks.append(current_chunk.strip())
                current_chunk = ""

            start = 0
            paragraph_length = len(paragraph)
            while start < paragraph_length:
                end = min(start + max_chunk_size, paragraph_length)
                if end < paragraph_length:
                    split_at = paragraph.rfind(" ", start, end)
                    if split_at > start:
                        end = split_at

                piece = paragraph[start:end].strip()
                if piece:
                    chunks.append(piece)
                start = end + 1 if end < paragraph_length and paragraph[end:end + 1] == " " else end
            continue

        separator = "\n\n" if current_chunk else ""
        candidate = f"{current_chunk}{separator}{paragraph}" if current_chunk else paragraph

        if len(candidate) <= max_chunk_size:
            current_chunk = candidate
        else:
            if current_chunk:
                chunks.append(current_chunk.strip())
            current_chunk = paragraph

    if current_chunk:
        chunks.append(current_chunk.strip())

    return chunks


def _tokenize_query(query: str) -> List[str]:
    return re.findall(r"\b\w+\b", (query or "").lower())


def find_relevant_chunks(chunks: List[str], query: str, top_k: int = 3) -> List[str]:
    """Return the most relevant chunks for a topic, with a safe fallback."""
    if not chunks:
        return []

    normalized_query = (query or "").strip().lower()
    query_tokens = _tokenize_query(normalized_query)

    if not normalized_query:
        return chunks[: max(1, min(top_k, len(chunks)))]

    ranked_chunks = []
    for index, chunk in enumerate(chunks):
        lowered_chunk = chunk.lower()
        chunk_tokens = Counter(re.findall(r"\b\w+\b", lowered_chunk))

        score = 0
        if normalized_query in lowered_chunk:
            score += 5

        for token in query_tokens:
            score += chunk_tokens.get(token, 0)

        if score > 0:
            ranked_chunks.append((score, index, chunk))

    if not ranked_chunks:
        return chunks[:1]

    ranked_chunks.sort(key=lambda item: (-item[0], item[1]))
    limit = max(1, min(top_k, 3, len(ranked_chunks)))
    return [chunk for _, _, chunk in ranked_chunks[:limit]]


def process_pdf_for_ai(file_path: str, topic: str) -> str:
    """Build an AI-ready context string from a PDF and topic."""
    extracted_text = extract_text_from_pdf(file_path)
    if not extracted_text:
        return ""

    chunks = chunk_text(extracted_text)
    if not chunks:
        return extracted_text[:1200].strip()

    relevant_chunks = find_relevant_chunks(chunks, topic, top_k=3)
    return "\n\n".join(chunk for chunk in relevant_chunks if chunk).strip()


def process_document_for_ai(file_path: str, topic: str, chunk_size: int = 1200) -> dict:
    """Extract, chunk, and retrieve context from a supported document."""
    if not file_path or not os.path.exists(file_path):
        return {
            "file_path": file_path or "",
            "file_type": "",
            "text": "",
            "chunks": [],
            "selected_chunks": [],
            "context": "",
        }

    _, extension = os.path.splitext(file_path)
    extension = extension.lower()

    if extension == ".pdf":
        extracted_text = extract_text_from_pdf(file_path)
    elif extension == ".docx":
        extracted_text = extract_text_from_docx(file_path)
    else:
        extracted_text = ""

    chunks = chunk_text(extracted_text, chunk_size=chunk_size) if extracted_text else []
    selected_chunks = find_relevant_chunks(chunks, topic, top_k=3) if chunks else []
    context = "\n\n".join(selected_chunks).strip()

    return {
        "file_path": file_path,
        "file_type": extension.lstrip("."),
        "text": extracted_text,
        "chunks": chunks,
        "selected_chunks": selected_chunks,
        "context": context,
    }


def extract_text_from_docx(file_path: str) -> str:
    """Extract text from DOCX files to preserve existing project support."""
    if not file_path or not os.path.exists(file_path):
        return ""

    paragraphs: List[str] = []

    try:
        document = Document(file_path)
        for paragraph in document.paragraphs:
            cleaned_paragraph = _clean_text(paragraph.text)
            if cleaned_paragraph:
                paragraphs.append(cleaned_paragraph)
    except Exception as exc:
        print(f"DOCX extraction error: {exc}", flush=True)
        return ""

    return "\n\n".join(paragraphs).strip()


def process_file(file_path: str) -> str:
    """Process supported files while keeping the existing public helper."""
    if not file_path:
        return ""

    _, extension = os.path.splitext(file_path)
    extension = extension.lower()

    if extension == ".pdf":
        print("Processing PDF file...", flush=True)
        return extract_text_from_pdf(file_path)

    if extension == ".docx":
        print("Processing DOCX file...", flush=True)
        return extract_text_from_docx(file_path)

    print("Unsupported file type", flush=True)
    return ""
