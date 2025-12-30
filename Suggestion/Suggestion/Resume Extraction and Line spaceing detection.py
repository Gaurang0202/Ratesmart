import os
import fitz  # PyMuPDF
import json
import base64
import requests
import re
import unicodedata
import ast
from io import BytesIO
from pdf2image import convert_from_path
from docx import Document
import openpyxl
from PIL import Image

# =====================================================
# CONFIG
# =====================================================
SUPPORTED_IMAGE_EXT = (".png", ".jpg", ".jpeg", ".webp", ".tiff")
OUTPUT_DPI = 200
MAX_BASE64_SIZE = 4_000_000
DEBUG = False


def log(msg):
    if DEBUG:
        print(msg)


# =====================================================
# FILE VALIDATION
# =====================================================
def validate_file(file_path):
    if not os.path.exists(file_path):
        raise FileNotFoundError(f"File not found: {file_path}")

    if os.path.getsize(file_path) == 0:
        raise ValueError("File is empty")

    if not file_path.lower().endswith(
        (".pdf", ".docx", ".xlsx", ".xls", *SUPPORTED_IMAGE_EXT)
    ):
        raise ValueError("Unsupported file format")


# =====================================================
# DOCUMENT → IMAGE
# =====================================================
class UniversalDocumentToJPG:
    def __init__(self, output_dir="output_images"):
        self.output_dir = output_dir
        os.makedirs(self.output_dir, exist_ok=True)

    def convert(self, file_path):
        validate_file(file_path)
        ext = file_path.lower()

        if ext.endswith(".pdf"):
            return self._pdf_to_jpg(file_path)
        elif ext.endswith(".docx"):
            return self._docx_to_jpg(file_path)
        elif ext.endswith((".xlsx", ".xls")):
            return self._excel_to_jpg(file_path)
        elif ext.endswith(SUPPORTED_IMAGE_EXT):
            return self._image_to_jpg(file_path)
        return []

    def _pdf_to_jpg(self, pdf_path):
        images = []
        try:
            doc = fitz.open(pdf_path)
            if doc.needs_pass:
                return []

            for page in doc:
                try:
                    pix = page.get_pixmap(dpi=min(OUTPUT_DPI, 200))
                    img = Image.frombytes("RGB", [pix.width, pix.height], pix.samples)
                    images.append(self._save(img, pdf_path, page.number))
                except Exception:
                    continue
        except Exception:
            try:
                pages = convert_from_path(pdf_path, dpi=150)
                for i, img in enumerate(pages):
                    images.append(self._save(img, pdf_path, i))
            except Exception:
                return []
        return images

    def _docx_to_jpg(self, docx_path):
        doc = Document(docx_path)
        content = []

        for p in doc.paragraphs:
            if p.text.strip():
                content.append(p.text)

        for table in doc.tables:
            for row in table.rows:
                content.append(" | ".join(cell.text for cell in row.cells))

        if not content:
            content = ["[Empty Document]"]

        images = []
        for i in range(0, len(content), 40):
            img = self._text_to_image("\n".join(content[i:i + 40]))
            images.append(self._save(img, docx_path, i // 40))
        return images

    def _excel_to_jpg(self, excel_path):
        wb = openpyxl.load_workbook(excel_path)
        images = []

        for sheet in wb.worksheets:
            rows = []
            for row in sheet.iter_rows(values_only=True):
                if any(cell is not None for cell in row):
                    rows.append(" | ".join("" if c is None else str(c) for c in row))

            if not rows:
                rows = ["[Empty Sheet]"]

            img = self._text_to_image("\n".join(rows[:80]))
            images.append(self._save(img, excel_path, sheet.title))
        return images

    def _image_to_jpg(self, img_path):
        try:
            img = Image.open(img_path).convert("RGB")
            img.thumbnail((2000, 3000))
            return [self._save(img, img_path, 0)]
        except Exception:
            return []

    def _text_to_image(self, text, width=1650, line_height=28):
        lines = text.split("\n")
        height = max(1200, len(lines) * line_height + 40)
        return Image.new("RGB", (width, height), "white")

    def _save(self, img, original_path, index):
        base = os.path.splitext(os.path.basename(original_path))[0]
        out = os.path.join(self.output_dir, f"{base}_page_{index}.jpg")
        img.save(out, "JPEG", quality=95)
        return out


# =====================================================
# VISION LLM ANALYZER (ALL FORMATTING ISSUES)
# =====================================================
class VisionLLMAnalyzer:
    BASE_PROMPT = """
You are a resume formatting expert.

You are given ONE resume page as an image.

TASK:
Identify any VISUAL formatting issues on this page.

Formatting issues include (but are not limited to):
- spacing issues
- alignment issues
- merged sections
- layout inconsistencies
- font inconsistencies
- readability problems

RULES:
- Return JSON ONLY
- One issue per item
- One sentence per issue
- Mention the affected section(s)
- Include the page number
- Do NOT explain causes
- Do NOT give suggestions
- Do NOT include extra text

OUTPUT FORMAT:
[
  {
    "statement": "There is a <FORMATTING ISSUE> in/between the <SECTION NAME(S)> section(s) on page <PAGE NUMBER>."
  }
]

If there are NO formatting issues, return [].
"""

    def __init__(
        self,
        llm_url="http://10.10.110.25:11434/api/chat",
        llm_model="llava:34b",
        timeout=120
    ):
        self.llm_url = llm_url
        self.llm_model = llm_model
        self.timeout = timeout

    def _encode_image(self, image_path):
        with Image.open(image_path) as img:
            buf = BytesIO()
            img.convert("RGB").save(buf, format="JPEG")
            return base64.b64encode(buf.getvalue()).decode()

    def _call_llm(self, image_b64, prompt):
        if len(image_b64) > MAX_BASE64_SIZE:
            return None

        payload = {
            "model": self.llm_model,
            "messages": [{
                "role": "user",
                "content": prompt,
                "images": [image_b64]
            }],
            "stream": False
        }

        try:
            r = requests.post(self.llm_url, json=payload, timeout=self.timeout)
            if r.status_code != 200:
                return None
            return r.json().get("message", {}).get("content")
        except Exception:
            return None

    # ================= BULLETPROOF PARSER =================
    def _safe_parse(self, text):
        if not isinstance(text, str):
            return []

        # Normalize unicode
        text = unicodedata.normalize("NFKC", text)
        for k, v in {
            "“": '"', "”": '"', "‘": "'", "’": "'",
            "—": "-", "–": "-"
        }.items():
            text = text.replace(k, v)

        # Try JSON
        extracted = self._extract_json(text)
        if extracted is not None:
            return self._clean(extracted)

        # Try Python literal
        try:
            extracted = ast.literal_eval(self._extract_json_like(text))
            if isinstance(extracted, list):
                return self._clean(extracted)
        except Exception:
            pass

        # Regex fallback
        return self._regex_fallback(text)

    def _extract_json(self, text):
        s, e = text.find("["), text.rfind("]")
        if s == -1 or e == -1:
            return None
        try:
            return json.loads(text[s:e + 1])
        except Exception:
            return None

    def _extract_json_like(self, text):
        s, e = text.find("["), text.rfind("]")
        return text[s:e + 1] if s != -1 and e != -1 else ""

    def _regex_fallback(self, text):
        results = []
        pattern = re.compile(
            r"(spacing|alignment|formatting|layout|font|readability).*?page\s+\d+",
            re.IGNORECASE
        )

        for m in pattern.findall(text):
            sentence = m.strip()
            if not sentence.lower().startswith("there is"):
                sentence = "There is " + sentence
            results.append({"statement": sentence})

        return results

    def _clean(self, data):
        clean = []
        if not isinstance(data, list):
            return clean

        for item in data:
            stmt = item.get("statement") if isinstance(item, dict) else None
            if not isinstance(stmt, str):
                continue

            s = stmt.lower()
            if "page" in s:
                clean.append({"statement": stmt.strip()})

        return clean

    def analyze_page(self, image_path, page_number):
        image_b64 = self._encode_image(image_path)
        prompt = self.BASE_PROMPT + f"\nPAGE NUMBER: {page_number}"
        raw = self._call_llm(image_b64, prompt)
        return self._safe_parse(raw)


# =====================================================
# MAIN
# =====================================================
if __name__ == "__main__":
    file_path = r"C:\Users\singh\OneDrive\Desktop\student-herman-walton-junior-resume-example.pdf"

    images = UniversalDocumentToJPG().convert(file_path)
    analyzer = VisionLLMAnalyzer()

    found = False
    for i, img in enumerate(images, start=1):
        issues = analyzer.analyze_page(img, i)
        if issues:
            found = True
            for issue in issues:
                print(issue["statement"])

    if not found:
        print("✅ No formatting issues detected.")
