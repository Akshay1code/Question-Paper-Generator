import json

try:
    from backend.services.file_processor import process_document_for_ai
except ImportError:
    from services.file_processor import process_document_for_ai

def build_payload(data):
    subject = data.get("subject", "General")
    grade = data.get("grade", "Unknown")
    board = data.get("board", "")
    difficulty = data.get("difficulty", "Medium")
    marks = data.get("totalMarks", data.get("marks", 50))
    custom = data.get("prompt", data.get("custom_prompt", ""))
    sections = data.get("sections", [])
    topic = data.get(
        "topic",
        data.get("query", data.get("keyword", data.get("custom_prompt", data.get("prompt", subject)))),
    )
    file_path = data.get("file_path", data.get("pdf_path", ""))

    # --- Clean values ---
    subject = str(subject).strip()
    grade = str(grade).strip()
    board = str(board).strip()
    difficulty = str(difficulty).strip()
    custom = str(custom).strip()
    topic = str(topic).strip()
    file_path = str(file_path).strip()

    try:
        marks = int(marks)
    except Exception:
        marks = 50

    if isinstance(sections, str):
        try:
            sections = json.loads(sections)
        except json.JSONDecodeError:
            sections = []

    if not isinstance(sections, list):
        sections = []

    retrieval_topic = custom or topic or subject

    document_data = process_document_for_ai(file_path, retrieval_topic) if file_path else {
        "file_path": file_path,
        "file_type": "",
        "text": "",
        "chunks": [],
        "selected_chunks": [],
        "context": "",
    }

    selected_chunks = document_data["selected_chunks"][:2] if document_data["selected_chunks"] else []
    if not selected_chunks and document_data["chunks"]:
        selected_chunks = document_data["chunks"][:1]

    file_content = "\n\n".join(chunk.strip() for chunk in selected_chunks if chunk).strip()
    if len(file_content) > 1800:
        file_content = file_content[:1800].rsplit(" ", 1)[0].strip()

    title = f"{subject or 'General'} - {grade or 'General'} Question Paper"
    
    if custom:
        strong_instruction = (
            "CRITICAL DIRECTIVE: You MUST strictly adhere to the following user instructions. "
            "If the user specifies an institute name, university, or header, you MUST include it in a 'header' field at the top level of the JSON. "
            "If the user specifies a time or duration, you MUST include it in a 'time' field at the top level of the JSON. "
            "If the user specifies exact section layouts (e.g., 'Q1 A or Q1 B', specific marks, optional questions), "
            "you MUST format the 'sections' array exactly as requested without any deviation.\n\n"
            f"USER INSTRUCTIONS:\n{custom}"
        )
        custom_instruction = strong_instruction
    else:
        custom_instruction = f"Generate a {subject} question paper for {grade}."

    # --- Final n8n-ready payload ---
    payload = {
        "title": title,
        "subject": subject,
        "marks": marks,
        "total_marks": marks,
        "grade": grade,
        "board": board,
        "difficulty": difficulty,
        "custom_instruction": custom_instruction,
        "user_instructions": custom_instruction,
        "topic": retrieval_topic,
        "file_content": file_content,
        "reference_content": file_content,
        "source_type": document_data["file_type"],
        "has_reference_content": bool(file_content),
    }

    debug = {
        "sections": sections,
        "retrieval_topic": retrieval_topic,
        "source_document": {
            "file_path": document_data["file_path"],
            "file_type": document_data["file_type"],
            "text": document_data["text"],
            "chunks": document_data["chunks"],
            "selected_chunks": document_data["selected_chunks"],
            "context": document_data["context"],
        },
    }

    return payload, debug
