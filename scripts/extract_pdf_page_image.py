#!/usr/bin/env python3
"""
Render a PDF page to a PNG (or extract embedded raster) for board diagrams.

Outputs are derivative works of the source manual; distribution is your responsibility.
Re-run when replacing the PDF.

Requires: pip install -r scripts/requirements-pdf.txt (project .venv-pdf)

Example:
  .venv-pdf/bin/python scripts/extract_pdf_page_image.py \\
    --pdf manuals/Sony_BVM-D20F1U_BVM-D24E1WU_Operation_and_Maintenance_Manual.pdf \\
    --page 230 --out public/diagrams/bvm-d24/pa-board-230.png --zoom 2
"""
from __future__ import annotations

import argparse
from pathlib import Path

import fitz  # PyMuPDF


def main() -> None:
    p = argparse.ArgumentParser(description="Render a PDF page to PNG.")
    p.add_argument("--pdf", type=Path, required=True, help="Path to PDF")
    p.add_argument("--page", type=int, required=True, help="1-based page number")
    p.add_argument("--out", type=Path, required=True, help="Output .png path")
    p.add_argument(
        "--zoom",
        type=float,
        default=2.0,
        help="Render scale (2.0 ≈ 144 DPI from 72 pt page)",
    )
    args = p.parse_args()

    doc = fitz.open(args.pdf)
    idx = args.page - 1
    if idx < 0 or idx >= len(doc):
        raise SystemExit(f"Page {args.page} out of range (1–{len(doc)})")

    page = doc.load_page(idx)
    mat = fitz.Matrix(args.zoom, args.zoom)
    pix = page.get_pixmap(matrix=mat, alpha=False)
    args.out.parent.mkdir(parents=True, exist_ok=True)
    pix.save(str(args.out))
    doc.close()
    print(f"Wrote {args.out} ({pix.width}×{pix.height})")


if __name__ == "__main__":
    main()
