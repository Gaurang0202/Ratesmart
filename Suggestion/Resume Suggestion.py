import fitz  # PyMuPDF
import json
import requests
from PIL import Image, ImageDraw
import matplotlib.pyplot as plt


class ResumeLLMAnalyzer:
    def __init__(
        self,
        llm_base_url="http://localhost:11434/v1",
        llm_model="mistral",
        visualize=True
    ):
        self.llm_base_url = llm_base_url.rstrip("/")
        self.llm_model = llm_model
        self.visualize = visualize

    # ================= SAFE JSON =================
    def _safe_json_parse(self, text, default):
        if not text:
            return default
        try:
            return json.loads(text)
        except json.JSONDecodeError:
            pass

        start = min([i for i in [text.find("{"), text.find("[")] if i != -1], default=-1)
        end = max(text.rfind("}"), text.rfind("]"))

        if start == -1 or end <= start:
            return default

        try:
            return json.loads(text[start:end + 1])
        except json.JSONDecodeError:
            return default

    # ================= LLM CALL =================
    def call_llm(self, prompt, temperature=0.2, max_tokens=900):
        url = f"{self.llm_base_url}/chat/completions"
        headers = {
            "Authorization": "Bearer EMPTY",
            "Content-Type": "application/json"
        }
        payload = {
            "model": self.llm_model,
            "messages": [
                {"role": "system", "content": "You are an expert resume formatting and UX reviewer."},
                {"role": "user", "content": prompt}
            ],
            "temperature": temperature,
            "max_tokens": max_tokens
        }

        try:
            r = requests.post(url, headers=headers, json=payload, timeout=90)
            r.raise_for_status()
            print("✅ LLM responded successfully")
            return r.json()["choices"][0]["message"]["content"].strip()
        except Exception as e:
            print("❌ LLM call failed:", e)
            return None

    # ================= LAYOUT =================
    def extract_layout_facts(self, doc):
        layout = []
        for page in doc:
            for block in page.get_text("dict")["blocks"]:
                if "lines" not in block:
                    continue
                x0, y0, x1, y1 = block["bbox"]
                layout.append({
                    "page": page.number + 1,
                    "x0": x0,
                    "x1": x1,
                    "y_top": y0,
                    "y_bottom": y1
                })
        return sorted(layout, key=lambda b: (b["page"], b["y_top"]))

    # ================= FORMATTING JUDGMENT =================
    def llm_formatting_judge(self, layout):
        prompt = f"""
Evaluate resume formatting ONLY.

Return strict JSON:
{{
  "verdict": "excellent | good | needs_improvement",
  "summary": string,
  "issues": [string],
  "strengths": [string]
}}

LAYOUT DATA:
{json.dumps(layout)}
"""
        return self._safe_json_parse(self.call_llm(prompt), None)

    # ================= LENGTH JUDGMENT =================
    def llm_resume_length_judge(self, pages):
        prompt = f"""
Judge resume length and UX suitability.

Return strict JSON:
{{
  "verdict": "too_short | optimal | too_long",
  "explanation": string,
  "suggestion": string
}}

PAGES: {pages}
"""
        return self._safe_json_parse(self.call_llm(prompt), None)

    # ================= VISUALIZATION (TIGHT BOXES ONLY) =================
    def _visualize(self, doc, layout):
        images = []

        for page in doc:
            pix = page.get_pixmap(matrix=fitz.Matrix(2, 2))
            img = Image.frombytes("RGB", [pix.width, pix.height], pix.samples)
            draw = ImageDraw.Draw(img)

            blocks = [b for b in layout if b["page"] == page.number + 1]

            for i in range(len(blocks) - 1):
                prev, nxt = blocks[i], blocks[i + 1]

                y0 = int(prev["y_bottom"] * 2)
                y1 = int(nxt["y_top"] * 2)

                if y1 > y0 + 40:
                    x0 = int(min(prev["x0"], nxt["x0"]) * 2)
                    x1 = int(max(prev["x1"], nxt["x1"]) * 2)

                    draw.rectangle(
                        [(x0, y0), (x1, y1)],
                        outline=(255, 0, 0),
                        width=3
                    )

            images.append(img)

        print(f"🖼️ Generated {len(images)} image(s)")
        return images

    # ================= ANALYZE =================
    def analyze(self, pdf_path):
        doc = fitz.open(pdf_path)

        layout = self.extract_layout_facts(doc)
        formatting = self.llm_formatting_judge(layout)
        length = self.llm_resume_length_judge(doc.page_count)

        images = []
        if self.visualize and formatting and formatting["verdict"] != "excellent":
            images = self._visualize(doc, layout)

        return {
            "pages": doc.page_count,
            "formatting": formatting,
            "length": length,
            "visual_pages": images
        }


# ================= RUN (DUMMY TEST) =================
if __name__ == "__main__":
    analyzer = ResumeLLMAnalyzer()

    result = analyzer.analyze(
        r"C:\Users\singh\OneDrive\Desktop\Untitled.pdf"
    )

    print("\n--- RESUME ANALYSIS (FORMATTING + LENGTH) ---\n")
    print("Pages:", result["pages"])

    fmt = result["formatting"]
    if fmt:
        print("\nFormatting Verdict:", fmt["verdict"])
        print("Summary:", fmt["summary"])

        if fmt.get("issues"):
            print("\nFormatting Issues:")
            for i in fmt["issues"]:
                print("•", i)

        if fmt.get("strengths"):
            print("\nFormatting Strengths:")
            for s in fmt["strengths"]:
                print("•", s)

    length = result["length"]
    if length:
        print("\nResume Length & User Experience:")
        print("Verdict:", length["verdict"])
        print("Explanation:", length["explanation"])
        print("Suggestion:", length["suggestion"])

    for img in result["visual_pages"]:
        plt.figure(figsize=(8, 11))
        plt.imshow(img)
        plt.axis("off")
        plt.show()
