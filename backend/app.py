import json
import logging
import os
import urllib.error
import urllib.request
import warnings
from uuid import uuid4

from flask import Flask, jsonify, request, send_from_directory
from flask_cors import CORS
from werkzeug.utils import secure_filename

try:
    from backend.services.document_exporter import (
        build_preview_text,
        create_docx_from_n8n_response,
        parse_n8n_body,
    )
    from backend.services.prompt_generator import build_payload
except ImportError:
    from services.document_exporter import (
        build_preview_text,
        create_docx_from_n8n_response,
        parse_n8n_body,
    )
    from services.prompt_generator import build_payload

warnings.filterwarnings("ignore")
logging.getLogger("werkzeug").setLevel(logging.ERROR)

app = Flask(__name__)
CORS(app)
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
UPLOAD_DIR = os.path.abspath(os.path.join(BASE_DIR, "..", "uploads"))
GENERATED_DIR = os.path.abspath(os.path.join(BASE_DIR, "..", "generated"))
ALLOWED_EXTENSIONS = {".pdf", ".docx"}
N8N_WEBHOOK_URL = os.getenv(
    "N8N_WEBHOOK_URL",
    "http://localhost:5678/webhook-test/generate-paper",
)


def _save_uploaded_file(uploaded_file):
    if not uploaded_file or not uploaded_file.filename:
        return ""

    original_name = secure_filename(uploaded_file.filename)
    _, extension = os.path.splitext(original_name)
    extension = extension.lower()

    if extension not in ALLOWED_EXTENSIONS:
        return ""

    os.makedirs(UPLOAD_DIR, exist_ok=True)
    saved_name = f"{uuid4().hex}{extension}"
    saved_path = os.path.join(UPLOAD_DIR, saved_name)
    uploaded_file.save(saved_path)
    return saved_path


def _post_to_n8n(payload):
    request_body = json.dumps(payload).encode("utf-8")
    webhook_request = urllib.request.Request(
        N8N_WEBHOOK_URL,
        data=request_body,
        headers={"Content-Type": "application/json"},
        method="POST",
    )

    with urllib.request.urlopen(webhook_request, timeout=60) as response:
        raw_body = response.read().decode("utf-8")
        return {
            "status_code": response.getcode(),
            "body": parse_n8n_body(raw_body),
        }


@app.route("/", methods=["GET"])
def home():
    return jsonify({"message": "Backend running"})


@app.route("/generated/<path:filename>", methods=["GET"])
def generated_file(filename):
    return send_from_directory(GENERATED_DIR, filename, as_attachment=False)


@app.route("/generate", methods=["POST"])
def generate():
    try:
        data = request.form.to_dict() or request.get_json(silent=True) or {}
        uploaded_file = request.files.get("file")
        saved_file_path = _save_uploaded_file(uploaded_file)

        print("\n┌─── REQUEST ───────────────────────────────────────", flush=True)
        print(f"│  Content-Type : {request.content_type}", flush=True)
        print(f"│  Form Keys    : {', '.join(data.keys()) or '(none)'}", flush=True)
        if uploaded_file:
            print(f"│  File         : {uploaded_file.filename}  ({uploaded_file.content_type})", flush=True)
            print(f"│  Saved To     : {saved_file_path}", flush=True)
        else:
            print("│  File         : (none)", flush=True)
        print("└──────────────────────────────────────────────────", flush=True)

        if saved_file_path:
            data["file_path"] = saved_file_path

        payload, debug = build_payload(data)
        source_document = debug.get("source_document", {})
        n8n_result = _post_to_n8n(payload)
        n8n_body = n8n_result.get("body", {})
        preview_text = build_preview_text(n8n_body)
        generated_filename = f"{uuid4().hex}.docx"
        docx_path = create_docx_from_n8n_response(
            n8n_response=n8n_body,
            output_dir=GENERATED_DIR,
            filename=generated_filename,
            title=payload.get("title", "Generated Question Paper"),
        )
        docx_url = f"/generated/{os.path.basename(docx_path)}"

        print("\n┌─── PAYLOAD ───────────────────────────────────────", flush=True)
        print(json.dumps(payload, indent=2, default=str), flush=True)
        print("└──────────────────────────────────────────────────", flush=True)

        src_type = source_document.get("file_type", "") or "(none)"
        src_text_len = len(source_document.get("text", ""))
        src_chunks = len(source_document.get("chunks", []))
        src_selected = len(source_document.get("selected_chunks", []))

        print("\n┌─── SOURCE DOCUMENT ───────────────────────────────", flush=True)
        print(f"│  Type             : {src_type}", flush=True)
        print(f"│  Extracted Text   : {src_text_len} chars", flush=True)
        print(f"│  Total Chunks     : {src_chunks}", flush=True)
        print(f"│  Selected Chunks  : {src_selected}", flush=True)
        print("└──────────────────────────────────────────────────", flush=True)

        print("\n┌─── N8N RESULT ────────────────────────────────────", flush=True)
        print(f"│  Status Code   : {n8n_result.get('status_code')}", flush=True)
        print(f"│  Preview       : {len(preview_text)} chars", flush=True)
        print(f"│  DOCX URL      : {docx_url}", flush=True)
        print("└──────────────────────────────────────────────────", flush=True)

        return jsonify(
            {
                "status": "success",
                "prompt": payload,
                "source_document": source_document,
                "retrieval_topic": debug.get("retrieval_topic", ""),
                "sections": debug.get("sections", []),
                "n8n_webhook_url": N8N_WEBHOOK_URL,
                "n8n_response": n8n_body,
                "preview_text": preview_text,
                "docx_url": docx_url,
                "docx_filename": generated_filename,
            }
        )
    except urllib.error.HTTPError as e:
        error_body = ""
        try:
            error_body = e.read().decode("utf-8")
        except Exception:
            error_body = ""

        print("\n┌─── N8N HTTP ERROR ────────────────────────────────", flush=True)
        print(f"│  Status Code  : {e.code}", flush=True)
        print(f"│  Webhook URL  : {N8N_WEBHOOK_URL}", flush=True)
        print(f"│  Body         : {error_body[:300]}", flush=True)
        print("└──────────────────────────────────────────────────", flush=True)
        return jsonify(
            {
                "status": "error",
                "message": f"n8n webhook returned HTTP {e.code}",
                "n8n_webhook_url": N8N_WEBHOOK_URL,
                "n8n_error_body": error_body,
            }
        ), 502
    except urllib.error.URLError as e:
        print("\n┌─── N8N URL ERROR ─────────────────────────────────", flush=True)
        print(f"│  Webhook URL  : {N8N_WEBHOOK_URL}", flush=True)
        print(f"│  Reason       : {e.reason}", flush=True)
        print("└──────────────────────────────────────────────────", flush=True)
        return jsonify(
            {
                "status": "error",
                "message": f"Unable to reach n8n webhook: {e.reason}",
                "n8n_webhook_url": N8N_WEBHOOK_URL,
            }
        ), 502
    except Exception as e:
        print(f"\n┌─── ERROR ─────────────────────────────────────────", flush=True)
        print(f"│  {e}", flush=True)
        print(f"└──────────────────────────────────────────────────", flush=True)
        return jsonify({"status": "error", "message": str(e)}), 500


if __name__ == "__main__":
    import click

    click.echo = lambda *args, **kwargs: None
    app.run(debug=True, use_reloader=False)
