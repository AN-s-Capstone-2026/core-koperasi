"""Build the operator handout from bootstrap-admin.md (requires PyMuPDF)."""

from pathlib import Path
import re

import pymupdf as fitz


ROOT = Path(__file__).resolve().parent
SOURCE = ROOT / "bootstrap-admin.md"
OUTPUT = ROOT / "bootstrap-admin.pdf"
PAGE = fitz.paper_rect("a4")
MARGIN = 48


def build():
    document = fitz.open()
    page = None
    y = 0
    code = False

    def new_page():
        nonlocal page, y
        page = document.new_page(width=PAGE.width, height=PAGE.height)
        y = MARGIN

    def write(text, size=10, bold=False, mono=False, space=5):
        nonlocal y
        font = "cour" if mono else ("hebo" if bold else "helv")
        width = PAGE.width - 2 * MARGIN
        words = text.split()
        lines = []
        line = ""
        for word in words:
            candidate = f"{line} {word}".strip()
            if fitz.get_text_length(candidate, fontname=font, fontsize=size) <= width:
                line = candidate
            else:
                if line:
                    lines.append(line)
                line = word
        if line:
            lines.append(line)
        if not lines:
            y += size
        for line in lines:
            if y + size * 1.5 > PAGE.height - MARGIN:
                new_page()
            page.insert_text(
                (MARGIN, y + size),
                line,
                fontsize=size,
                fontname=font,
                color=(0.1, 0.17, 0.23),
            )
            y += size * 1.42
        y += space

    new_page()
    for raw in SOURCE.read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if line.startswith("```"):
            code = not code
            y += 3
            continue
        if not line:
            y += 4
            continue
        # Portable built-in PDF fonts: use ASCII punctuation without touching
        # the authoritative UTF-8 Markdown source.
        line = (line.replace("**", "").replace("`", "")
                .replace("—", "-").replace("–", "-")
                .replace("“", '"').replace("”", '"'))
        line = re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", line)
        if line.startswith("# "):
            write(line[2:], size=18, bold=True, space=14)
        elif line.startswith("## "):
            y += 10
            write(line[3:], size=13, bold=True, space=7)
        elif code:
            write(line, size=9, mono=True, space=3)
        else:
            write(line, size=10, space=5)
    for number, sheet in enumerate(document, 1):
        sheet.insert_text(
            (MARGIN, PAGE.height - 23),
            f"Panduan operator - bootstrap admin | {number}/{len(document)}",
            fontsize=8,
            color=(0.4, 0.4, 0.4),
        )
    document.save(OUTPUT, garbage=4, deflate=True)
    document.close()
    print(f"Created {OUTPUT}")


if __name__ == "__main__":
    build()
