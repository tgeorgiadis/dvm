#!/usr/bin/env python3
"""
Extract PA board diagram hotspots.

1) **Layout pp.228–229**: PyMuPDF word boxes on PCB layout (embedded text on drawings).
2) **Assembly p.230**: Two side‑by‑side silhouettes (A side / B side). Silkscreen text is not
   in the PDF text layer — we OCR (RapidOCR) the rendered page, **after cropping off the left
   index column** (~19.5% width). Part numbers / index text on the left are ignored.

OCR misses some small labels; coverage is best‑effort. Re-run after PDF changes:

  .venv-pdf/bin/python scripts/extract_pa_board_diagram_hotspots.py

Requires: rapidocr-onnxruntime, pillow (see scripts/requirements-pdf.txt)

Output: src/lib/paBoardDiagramHotspots.generated.ts
+ writes public/diagrams/bvm-d24/pa-board-228.png … 230b.png via embedded export.
"""
from __future__ import annotations

import re
from collections import defaultdict
from pathlib import Path

import fitz
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
PDF = ROOT / "manuals/Sony_BVM-D20F1U_BVM-D24E1WU_Operation_and_Maintenance_Manual.pdf"
OUT = ROOT / "src" / "lib" / "paBoardDiagramHotspots.generated.ts"
PUBLIC_DIAGRAMS = ROOT / "public" / "diagrams" / "bvm-d24"

# Ref.des: R701, C600, IC805, CN600, TP501, T301, Q101, … (≥2 digits for R/C/L/D/Q/T/J)
REF_OK = re.compile(
    r"^(CN|IC|TP|RV|BAT)\d+([A-Z])?$|^(R|C|L|D|Q|T|J)\d{2,}([A-Z])?$",
    re.I,
)

LAYOUT_VIEWS: list[tuple[str, int, str, str]] = [
    (
        "layout1",
        228,
        "/diagrams/bvm-d24/pa-board-228.png",
        "PA board PCB layout sheet 1 of 2 (Sony manual p.228)",
    ),
    (
        "layout2",
        229,
        "/diagrams/bvm-d24/pa-board-229.png",
        "PA board PCB layout sheet 2 of 2 (Sony manual p.229)",
    ),
]

ASSEMBLY_VIEWS: list[tuple[str, str, str]] = [
    (
        "assemblyA",
        "/diagrams/bvm-d24/pa-board-230a.png",
        "PA board assembly — A side silhouette (Sony manual p.230)",
    ),
    (
        "assemblyB",
        "/diagrams/bvm-d24/pa-board-230b.png",
        "PA board assembly — B side silhouette (Sony manual p.230)",
    ),
]

# Crop from left edge of rendered pixmap (drops index column); must match OCR + PNG export.
LEFT_STRIP_FRAC = 0.195
OCR_ZOOM = 3
PNG_ZOOM = 2
OCR_CONF = 0.82


def normalize_token(raw: str) -> str | None:
    t = raw.strip().replace("*", "")
    t = re.sub(r"\(\d+/\d+\)$", "", t)
    if not REF_OK.match(t):
        return None
    return t.upper()


def allowed_index_refs_page230(page: fitz.Page) -> set[str]:
    """Ref designators listed in the left assembly index (same set as on silhouettes)."""
    allowed: set[str] = set()
    for w in page.get_text("words"):
        t = normalize_token(w[4])
        if t is None:
            continue
        if (w[0] + w[2]) / 2 < 230:
            allowed.add(t)
    return allowed


def inflate_box(
    x0: float,
    y0: float,
    x1: float,
    y1: float,
    pw: float,
    ph: float,
    *,
    min_w_pt: float = 14.0,
    min_h_pt: float = 12.0,
    scale: float = 2.4,
) -> tuple[float, float, float, float]:
    w = x1 - x0
    h = y1 - y0
    cx = (x0 + x1) / 2
    cy = (y0 + y1) / 2
    nw = max(w * scale, min_w_pt)
    nh = max(h * scale, min_h_pt)
    nx0 = cx - nw / 2
    ny0 = cy - nh / 2
    nx1 = cx + nw / 2
    ny1 = cy + nh / 2
    nx0 = max(0, nx0)
    ny0 = max(0, ny0)
    nx1 = min(pw, nx1)
    ny1 = min(ph, ny1)
    return nx0, ny0, nx1 - nx0, ny1 - ny0


def norm(x: float, y: float, w: float, h: float, pw: float, ph: float) -> tuple[float, float, float, float]:
    return (x / pw, y / ph, w / pw, h / ph)


def esc(s: str) -> str:
    return s.replace("\\", "\\\\").replace("'", "\\'")


def collect_layout_page(doc: fitz.Document, pdf_page_1based: int) -> dict[str, tuple[float, float, float, float]]:
    page = doc[pdf_page_1based - 1]
    pw, ph = page.rect.width, page.rect.height
    words = page.get_text("words")
    clusters: dict[str, list[tuple[float, float, float, float]]] = {}

    for w in words:
        t = normalize_token(w[4])
        if t is None:
            continue
        x0, y0, x1, y1 = w[0], w[1], w[2], w[3]
        clusters.setdefault(t, []).append((x0, y0, x1, y1))

    out: dict[str, tuple[float, float, float, float]] = {}
    for t, boxes in clusters.items():
        x0 = min(b[0] for b in boxes)
        y0 = min(b[1] for b in boxes)
        x1 = max(b[2] for b in boxes)
        y1 = max(b[3] for b in boxes)
        ix0, iy0, iw, ih = inflate_box(x0, y0, x1, y1, pw, ph)
        nx, ny, nw, nh = norm(ix0, iy0, iw, ih, pw, ph)
        out[t] = (round(nx, 6), round(ny, 6), round(nw, 6), round(nh, 6))
    return out


def quad_to_rect(q: list) -> tuple[float, float, float, float]:
    xs = [p[0] for p in q]
    ys = [p[1] for p in q]
    return min(xs), min(ys), max(xs), max(ys)


def inflate_px(
    x0: float,
    y0: float,
    x1: float,
    y1: float,
    pw: float,
    ph: float,
    *,
    scale: float = 2.2,
    minw: float = 36.0,
    minh: float = 28.0,
) -> tuple[float, float, float, float]:
    w = x1 - x0
    h = y1 - y0
    cx = (x0 + x1) / 2
    cy = (y0 + y1) / 2
    nw = max(w * scale, minw)
    nh = max(h * scale, minh)
    nx0 = max(0.0, cx - nw / 2)
    ny0 = max(0.0, cy - nh / 2)
    nx1 = min(pw, cx + nw / 2)
    ny1 = min(ph, cy + nh / 2)
    return nx0, ny0, nx1 - nx0, ny1 - ny0


def clean_ocr(s: str) -> str:
    return re.sub(r"[^A-Z0-9]", "", s.upper())


def match_ocr_to_allowed(clean: str, allowed: set[str]) -> str | None:
    if clean in allowed:
        return clean
    if len(clean) > 4 and clean[0] == "1" and clean[1:] in allowed:
        return clean[1:]
    if clean.startswith("IC"):
        alt = clean.replace("O", "0")
        if alt in allowed:
            return alt
    return None


def render_page_pil(doc: fitz.Document, pdf_page_1based: int, zoom: float) -> Image.Image:
    page = doc[pdf_page_1based - 1]
    mat = fitz.Matrix(zoom, zoom)
    pix = page.get_pixmap(matrix=mat, alpha=False)
    return Image.frombytes("RGB", [pix.width, pix.height], pix.samples)


def crop_assembly_halves(img: Image.Image) -> tuple[Image.Image, Image.Image]:
    w, h = img.size
    x0 = int(w * LEFT_STRIP_FRAC)
    crop = img.crop((x0, 0, w, h))
    cw, ch = crop.size
    mid = cw // 2
    return crop.crop((0, 0, mid, ch)), crop.crop((mid, 0, cw, ch))


def export_assembly_pngs(doc: fitz.Document) -> None:
    img = render_page_pil(doc, 230, PNG_ZOOM)
    a, b = crop_assembly_halves(img)
    PUBLIC_DIAGRAMS.mkdir(parents=True, exist_ok=True)
    a.save(PUBLIC_DIAGRAMS / "pa-board-230a.png")
    b.save(PUBLIC_DIAGRAMS / "pa-board-230b.png")


def ocr_assembly_hotspots(allowed: set[str]) -> dict[str, list[tuple[str, float, float, float, float]]]:
    from rapidocr_onnxruntime import RapidOCR

    doc = fitz.open(PDF)
    img = render_page_pil(doc, 230, OCR_ZOOM)
    doc.close()
    half_a, half_b = crop_assembly_halves(img)
    ocr = RapidOCR()
    by_ref: dict[str, list[tuple[str, float, float, float, float]]] = defaultdict(list)

    for view_id, half in (("assemblyA", half_a), ("assemblyB", half_b)):
        res, _ = ocr(np.array(half))
        pw, ph = half.size
        for row in res or []:
            if row[2] < OCR_CONF:
                continue
            c = clean_ocr(row[1])
            ref = match_ocr_to_allowed(c, allowed)
            if ref is None:
                continue
            x0, y0, x1, y1 = quad_to_rect(row[0])
            ix0, iy0, iw, ih = inflate_px(x0, y0, x1, y1, pw, ph)
            nx, ny, nw, nh = (
                round(ix0 / pw, 6),
                round(iy0 / ph, 6),
                round(iw / pw, 6),
                round(ih / ph, 6),
            )
            by_ref[ref].append((view_id, nx, ny, nw, nh))

    # Merge multiple OCR boxes for same ref on same view (union in normalized space)
    merged: dict[str, list[tuple[str, float, float, float, float]]] = {}
    for ref, boxes in by_ref.items():
        by_view: dict[str, list[tuple[float, float, float, float]]] = defaultdict(list)
        for vid, x, y, w, h in boxes:
            by_view[vid].append((x, y, w, h))
        out_list: list[tuple[str, float, float, float, float]] = []
        for vid, blist in by_view.items():
            x0 = min(b[0] for b in blist)
            y0 = min(b[1] for b in blist)
            x1 = max(b[0] + b[2] for b in blist)
            y1 = max(b[1] + b[3] for b in blist)
            out_list.append((vid, round(x0, 6), round(y0, 6), round(x1 - x0, 6), round(y1 - y0, 6)))
        merged[ref] = out_list
    return merged


def export_layout_pngs(doc: fitz.Document) -> None:
    PUBLIC_DIAGRAMS.mkdir(parents=True, exist_ok=True)
    for _vid, page_num, _src, _cap in LAYOUT_VIEWS:
        img = render_page_pil(doc, page_num, PNG_ZOOM)
        out = PUBLIC_DIAGRAMS / f"pa-board-{page_num}.png"
        img.save(out)


def main() -> None:
    doc = fitz.open(PDF)
    # --- layout (228–229) ---
    layout_entries: dict[str, list[tuple[str, float, float, float, float]]] = {}
    for view_id, pdf_page, _src, _cap in LAYOUT_VIEWS:
        page_refs = collect_layout_page(doc, pdf_page)
        for ref, box in page_refs.items():
            if ref in layout_entries:
                raise SystemExit(f"Duplicate layout ref {ref!r}")
            x, y, w, h = box
            layout_entries[ref] = [(view_id, x, y, w, h)]

    allowed = allowed_index_refs_page230(doc[229])
    export_layout_pngs(doc)
    export_assembly_pngs(doc)
    doc.close()

    try:
        assembly_entries = ocr_assembly_hotspots(allowed)
        ocr_n = sum(len(v) for v in assembly_entries.values())
        print(f"Assembly OCR: {len(assembly_entries)} refs, {ocr_n} view boxes (allowed index had {len(allowed)} refs)")
    except ImportError as e:
        raise SystemExit(
            "rapidocr-onnxruntime is required for p.230 assembly hotspots. "
            f"pip install -r scripts/requirements-pdf.txt ({e})"
        ) from e

    merged: dict[str, list[tuple[str, float, float, float, float]]] = {}
    for ref, lst in layout_entries.items():
        merged[ref] = list(lst)
    for ref, lst in assembly_entries.items():
        if ref not in merged:
            merged[ref] = []
        merged[ref].extend(lst)

    lines = [
        "/**",
        " * PA board diagram hotspots.",
        " * Layout: PyMuPDF pp.228–229. Assembly p.230: RapidOCR on A/B silhouettes (left index cropped).",
        " * Generated by scripts/extract_pa_board_diagram_hotspots.py. Do not edit.",
        " */",
        "",
        "export const PA_BOARD_VIEW_IMAGES = [",
    ]
    for view_id, pdf_page, src, cap in LAYOUT_VIEWS:
        lines.append(
            f"  {{ id: '{view_id}', imageSrc: '{src}', manualPage: {pdf_page}, caption: '{esc(cap)}' }},"
        )
    for view_id, src, cap in ASSEMBLY_VIEWS:
        lines.append(
            f"  {{ id: '{view_id}', imageSrc: '{src}', manualPage: 230, caption: '{esc(cap)}' }},"
        )
    lines.append("] as const")
    lines.append("")
    lines.append(
        "export const PA_BOARD_HOTSPOTS_FROM_PDF: Record<string, { viewId: string; x: number; y: number; w: number; h: number }[]> = {"
    )
    for k in sorted(merged.keys()):
        parts = merged[k]
        inner = ", ".join(
            f"{{ viewId: '{p[0]}', x: {p[1]}, y: {p[2]}, w: {p[3]}, h: {p[4]} }}" for p in parts
        )
        lines.append(f"  '{esc(k)}': [{inner}],")
    lines.append("}")
    lines.append("")

    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text("\n".join(lines), encoding="utf-8")
    print(f"Wrote {len(merged)} refs ({sum(len(v) for v in merged.values())} total hotspot boxes) to {OUT}")


if __name__ == "__main__":
    main()
