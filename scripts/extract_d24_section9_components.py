#!/usr/bin/env python3
"""
Extract electrical parts from Sony BVM-D20/D24 Operation & Maintenance Manual
Section 9 (PDF pages PAGE_START–PAGE_END, 1-based) and emit convex/functions/d24ComponentSeed.generated.ts

Requires: pip install pypdf (use project .venv-pdf)
"""
from __future__ import annotations

import re
from pathlib import Path

from pypdf import PdfReader

ROOT = Path(__file__).resolve().parents[1]
PDF = ROOT / "manuals/Sony_BVM-D20F1U_BVM-D24E1WU_Operation_and_Maintenance_Manual.pdf"
OUT = ROOT / "convex/functions/d24ComponentSeed.generated.ts"

# PDF page indices (1-based). “Section 9 / Electrical Parts List” is PDF pp.118–159; p.160+ is Section 10 (diagrams).
# Per-page preprocessing fixes pypdf putting the board code at the page footer (e.g. PA caps were mis-tagged as G).
PAGE_START = 118
PAGE_END = 159

BOARD_CODES = frozenset(
    {
        "PC",
        "D",
        "G",
        "BUF",
        "E",
        "EA",
        "HD",
        "BK",
        "BK1",
        "BC",
        "YB",
        "YC",
        "YA",
        "TA",
        "PA",
        "TB",
        "C",
    }
)

# Ref.Des + Sony Part No.: standard "1-234-567-89" or assembly style "X-4033-492-1" (FBT assy, etc.).
# PDFs often insert a remark character between ref and part (e.g. "CN600 ∗ 1-564-513-11" with U+2217,
# or "C901 ! 1-113-907-51"). Optional "." after ref / after part in some layouts.
SONY_PART_NO = r"(?:[A-Z]-\d+-\d+-\d+|\d+-\d+-\d+-\d+)"
PAIR_RE = re.compile(
    r"([A-Z][A-Za-z0-9]*)\.?\s+"
    r"(?:[!*.\u2217]\s+)?"
    rf"({SONY_PART_NO})\.?"
)

SECTION_KIND = re.compile(r"^<([^>]+)>$")

# Headings like "PC BOARD" / "BK1 BOARD" (§9 uses these after rule lines; bare "PC" is often only in the page footer).
BOARD_HEADING_RE = re.compile(r"^([A-Z][A-Z0-9]*)\s+BOARD\b")


def board_code_from_board_heading_line(line: str) -> str | None:
    m = BOARD_HEADING_RE.match(line)
    if not m:
        return None
    code = m.group(1)
    return code if code in BOARD_CODES else None


# Longest token first so BK1 wins over BK, BUF over B, etc.
_BOARD_CODE_ALT = "|".join(sorted(BOARD_CODES, key=len, reverse=True))

# "∗ A-1316-457-A G COMPL", "∗ A-1195-157-A PA COMPL (D24)" — BOM for that board follows.
COMPL_BOARD_RE = re.compile(rf"\b({_BOARD_CODE_ALT})\s+COMPL\b", re.IGNORECASE)

# "∗ A-1131-524-A BK1 MOUNT", "∗ A-1343-730-A EA MOUNT" — BOM for that board follows (no bare "BK1" in text).
MOUNT_BOARD_RE = re.compile(rf"\b({_BOARD_CODE_ALT})\s+MOUNT\b", re.IGNORECASE)


def _canonical_board_code(raw: str) -> str | None:
    for code in BOARD_CODES:
        if code.upper() == raw.upper():
            return code
    return None


def board_code_from_compl_line(line: str) -> str | None:
    m = COMPL_BOARD_RE.search(line)
    if not m:
        return None
    return _canonical_board_code(m.group(1))


def board_code_from_mount_line(line: str) -> str | None:
    m = MOUNT_BOARD_RE.search(line)
    if not m:
        return None
    return _canonical_board_code(m.group(1))


SeedRow = tuple[str, str, str, str, str, int | None, int | None, str | None]


def _prefer_row_for_d24_catalog(existing: SeedRow, new: SeedRow) -> bool:
    """Same board + ref appears twice with (D20) vs (D24) — keep D24 for BVM-D24-first catalog."""
    e_nom, n_nom = existing[3], new[3]
    e_u, n_u = e_nom.upper(), n_nom.upper()
    n_d24 = "(D24)" in n_u
    e_d24 = "(D24)" in e_u
    e_d20 = "(D20)" in e_u
    if n_d24 and not e_d24:
        return True
    if e_d20 and n_d24:
        return True
    return False


# µ / μ → u for parsing
UF_RE = re.compile(
    r"(\d+(?:\.\d+)?)\s*[uµμ]\s*F\b", re.IGNORECASE
)
PF_RE = re.compile(r"(\d+(?:\.\d+)?)\s*PF\b", re.IGNORECASE)
NF_RE = re.compile(r"(\d+(?:\.\d+)?)\s*N[Ff]\b")
PCT_RE = re.compile(r"(\d+(?:\.\d+)?)\s*%")
VOLT_RE = re.compile(r"(\d+(?:\.\d+)?)\s*V\b")


def section_to_kind(tag: str) -> str:
    u = tag.upper()
    if "CAPACITOR" in u or "CAP " in u:
        return "capacitor_section"
    if "RESISTOR" in u:
        return "resistor"
    if "DIODE" in u:
        return "diode"
    if u.startswith("IC") or " IC" in u or u == "IC":
        return "ic"
    if "CONNECTOR" in u:
        return "connector"
    if "TRANSISTOR" in u or u.startswith("Q") and "TRANS" in u:
        return "transistor"
    if "COIL" in u or "INDUCTOR" in u:
        return "inductor"
    if "FUSE" in u:
        return "fuse"
    if "FILTER" in u or "FERRITE" in u or "BEAD" in u:
        return "filter"
    if "PHOTO" in u:
        return "opto"
    if "CRYSTAL" in u or "RESONATOR" in u:
        return "crystal"
    if "RELAY" in u:
        return "relay"
    if "MISCELLANEOUS" in u or "HOLDER" in u or "BATTERY" in u:
        return "misc"
    return "other"


def refine_component_kind(section: str, desc: str) -> str:
    d = desc.upper()
    if section == "capacitor_section":
        if "ELECT" in d or "ELECTROLY" in d:
            return "electrolytic"
        if "CERAMIC" in d or "CHIP" in d and "CERAMIC" in d:
            return "ceramic"
        if "FILM" in d:
            return "film_cap"
        return "capacitor"
    if section == "resistor":
        return "resistor"
    if section == "diode":
        return "diode"
    if section == "ic":
        return "ic"
    if section == "connector":
        return "connector"
    if section == "transistor":
        return "transistor"
    if section == "inductor":
        return "inductor"
    if section == "fuse":
        return "fuse"
    if section == "filter":
        return "filter"
    if section == "opto":
        return "opto"
    if section == "crystal":
        return "crystal"
    if section == "relay":
        return "relay"
    return "other"


def parse_cap_fields(desc: str) -> tuple[int | None, int | None, str | None]:
    """Returns (capacitancePicofarads, tolerancePercentMillis, voltageRating).

    Normalizes odd PDF spacing / unicode so µF and V land in structured fields on every capacitor row.
    """
    t = desc.replace("µ", "u").replace("μ", "u")
    for ch in ("\u00a0", "\xa0", "\u2009", "\u202f"):
        t = t.replace(ch, " ")
    t = re.sub(r"\s+", " ", t).strip()

    cap_pf: int | None = None
    m = UF_RE.search(t)
    if m:
        val = float(m.group(1))
        cap_pf = int(round(val * 1_000_000))
    else:
        # Lenient: "220uF", "220 u F" (rare PDF breaks), "100µ F" (space between µ and F already in UF_RE)
        m2 = re.search(
            r"(\d+(?:\.\d+)?)\s*u\s*F\b",
            t,
            re.IGNORECASE,
        )
        if m2:
            val = float(m2.group(1))
            cap_pf = int(round(val * 1_000_000))
        else:
            m = NF_RE.search(t)
            if m:
                val = float(m.group(1))
                cap_pf = int(round(val * 1_000))
            else:
                m = PF_RE.search(t)
                if m:
                    cap_pf = int(round(float(m.group(1))))

    tol_ms: int | None = None
    m = PCT_RE.search(t)
    if m:
        tol_ms = int(round(float(m.group(1)) * 100))

    v_rating: str | None = None
    m = VOLT_RE.search(t)
    if m:
        v_rating = f"{m.group(1)}V"

    return cap_pf, tol_ms, v_rating


def esc(s: str) -> str:
    return s.replace("\\", "\\\\").replace("'", "\\'")


def _nonempty_lines(page_text: str) -> list[str]:
    return [ln.strip() for ln in page_text.splitlines() if ln.strip()]


def _expand_compound_board_footers(lines: list[str]) -> list[str]:
    """
    Split lines where the entire line is 2+ known board codes (e.g. 'G HD', 'PA PC').
    Printed p.9-40 ends with 'PA PC'; without this, p.9-41 PC connectors (CN1…, 1-774-525-11)
    are mis-tagged as PA.
    """
    out: list[str] = []
    for line in lines:
        parts = line.split()
        if len(parts) >= 2 and all(p in BOARD_CODES for p in parts):
            out.extend(parts)
        else:
            out.append(line)
    return out


def _inject_trailing_board_before_first_row(lines: list[str]) -> list[str]:
    """
    pypdf often emits the board code (BC, PA, G, …) at the *bottom* of a page while BOM rows
    start at the top. Without this, the next page's rows inherit the wrong board (e.g. PA caps
    tagged as G) and dedupe drops real refs that collide across boards.
    """
    first_pair_i: int | None = None
    for i, line in enumerate(lines):
        if PAIR_RE.search(line):
            first_pair_i = i
            break
    if first_pair_i is None:
        return lines

    trailing_boards = [
        lines[i] for i in range(len(lines)) if i > first_pair_i and lines[i] in BOARD_CODES
    ]
    if len(trailing_boards) != 1:
        return lines
    board = trailing_boards[0]

    insert_at = first_pair_i
    for j in range(first_pair_i - 1, -1, -1):
        if SECTION_KIND.match(lines[j]):
            insert_at = j
            break

    if insert_at > 0 and lines[insert_at - 1] == board:
        return lines
    return lines[:insert_at] + [board] + lines[insert_at:]


def _inject_line_before_first_match(lines: list[str], needle: str, insert: str) -> list[str]:
    for i, line in enumerate(lines):
        if line.startswith(needle):
            if i > 0 and lines[i - 1] == insert:
                return lines
            return lines[:i] + [insert] + lines[i:]
    return lines


def _page_has_plain_misc_heading(lines: list[str]) -> bool:
    return any(ln.upper() == "MISCELLANEOUS" for ln in lines)


def preprocess_page(
    pdf_page_1based: int, page_text: str, *, skip_trailing_board_inject: bool = False
) -> list[str]:
    lines = _nonempty_lines(page_text)
    lines = _expand_compound_board_footers(lines)
    if not skip_trailing_board_inject:
        lines = _inject_trailing_board_before_first_row(lines)
    # Printed PDF p.151: G resistors then HD connectors/diodes; "G HD" footer — HD must apply mid-page.
    if pdf_page_1based == 151:
        lines = _inject_line_before_first_match(lines, "<CONNECTOR>", "HD")
    return lines


def main() -> None:
    reader = PdfReader(str(PDF))
    start = PAGE_START - 1
    end = min(PAGE_END, len(reader.pages))
    flat_lines: list[str] = []
    skip_footer_inject_next = False
    for i in range(start, end):
        page_num = i + 1
        raw = reader.pages[i].extract_text() or ""
        page_lines = preprocess_page(
            page_num, raw, skip_trailing_board_inject=skip_footer_inject_next
        )
        flat_lines.extend(page_lines)
        skip_footer_inject_next = _page_has_plain_misc_heading(page_lines)

    text = "\n".join(flat_lines)

    current_board: str | None = None
    section_bucket = "other"
    rows: list[SeedRow] = []

    for raw in text.splitlines():
        line = raw.strip()
        if not line:
            continue
        if line.startswith("--- PAGE"):
            continue
        if line.startswith("9-") and "BVM-" in line:
            continue
        if line.startswith("Section 9"):
            continue
        if "Ref.No." in line and "Part No." in line:
            continue
        if line.startswith("NOTE") or line.startswith("•"):
            continue
        if line.startswith("RESISTORS") or line.startswith("The components"):
            continue
        if line.startswith("factory-selected"):
            continue
        if line in BOARD_CODES:
            current_board = line
            continue

        board_heading = board_code_from_board_heading_line(line)
        if board_heading is not None:
            current_board = board_heading
            continue

        compl_board = board_code_from_compl_line(line)
        if compl_board is not None:
            current_board = compl_board
            continue

        mount_board = board_code_from_mount_line(line)
        if mount_board is not None:
            current_board = mount_board
            continue

        # Plain "MISCELLANEOUS" (not <MISCELLANEOUS>) ends board-scoped BOM; following parts are set-level
        # (e.g. p.158: F1 fuse, V901 CRT after YC block — not YC board components).
        if line.upper() == "MISCELLANEOUS":
            current_board = None
            section_bucket = section_to_kind("MISCELLANEOUS")
            continue

        sm = SECTION_KIND.match(line)
        if sm:
            section_bucket = section_to_kind(sm.group(1))
            continue

        if current_board is None:
            continue

        pairs = list(PAIR_RE.finditer(line))
        if not pairs:
            continue

        for i, m in enumerate(pairs):
            ref, part_no = m.group(1), m.group(2)
            if ref in BOARD_CODES:
                continue
            end = m.end()
            start_next = pairs[i + 1].start() if i + 1 < len(pairs) else len(line)
            desc = line[end:start_next].strip()
            kind = refine_component_kind(section_bucket, desc)
            nominal = desc[:220] if len(desc) > 220 else desc
            if not nominal:
                nominal = "—"

            cap_pf, tol_ms, v_rat = (None, None, None)
            if kind in ("electrolytic", "ceramic", "film_cap", "capacitor"):
                cap_pf, tol_ms, v_rat = parse_cap_fields(desc)
                # If the text between ref pairs is truncated oddly, µF/V may only appear on the full line (single BOM row).
                if (cap_pf is None or v_rat is None) and len(pairs) == 1:
                    cap2, tol2, v2 = parse_cap_fields(line)
                    if cap_pf is None and cap2 is not None:
                        cap_pf = cap2
                    if tol_ms is None and tol2 is not None:
                        tol_ms = tol2
                    if v_rat is None and v2 is not None:
                        v_rat = v2

            rows.append((current_board, ref, kind, nominal, part_no, cap_pf, tol_ms, v_rat))

    # Dedupe by (board, ref). Prefer (D24) over (D20) when the manual lists both for one ref (e.g. C-board J1).
    by_key: dict[tuple[str, str], SeedRow] = {}
    for t in rows:
        key = (t[0], t[1])
        if key not in by_key:
            by_key[key] = t
        elif _prefer_row_for_d24_catalog(by_key[key], t):
            by_key[key] = t
    unique_rows = list(by_key.values())

    lines_out = [
        "// biome-ignore-all lint: generated by scripts/extract_d24_section9_components.py",
        "// Source: Sony BVM-D20F1U / BVM-D24E1WU Operation & Maintenance Manual, Section 9 (Electrical Parts List), PDF pp.118–159.",
        "// Boards with tabular parts in this PDF range: BC, BK, BK1, BUF, E, G, HD, PA, PC. §2-1-2 lists more boards; their BOM may live in other manual sections.",
        "",
        "export type D24ComponentSeedRow = {",
        "  boardCode: string",
        "  refDes: string",
        "  kind: string",
        "  nominalDisplay: string",
        "  partNumber: string",
        "  capacitancePicofarads?: number",
        "  tolerancePercentMillis?: number",
        "  voltageRating?: string",
        "}",
        "",
        "export const D24_COMPONENT_SEED: D24ComponentSeedRow[] = [",
    ]

    for bc, ref, kind, nom, pn, cpf, tol, vr in unique_rows:
        parts = [
            f"{{ boardCode: '{esc(bc)}', refDes: '{esc(ref)}', kind: '{esc(kind)}', nominalDisplay: '{esc(nom)}', partNumber: '{esc(pn)}'",
        ]
        if cpf is not None:
            parts[0] += f", capacitancePicofarads: {cpf}"
        if tol is not None:
            parts[0] += f", tolerancePercentMillis: {tol}"
        if vr is not None:
            parts[0] += f", voltageRating: '{esc(vr)}'"
        parts[0] += " },"
        lines_out.append("  " + parts[0])

    lines_out.append("]")
    lines_out.append("")

    OUT.write_text("\n".join(lines_out), encoding="utf-8")
    boards_found = sorted({t[0] for t in unique_rows})
    print(f"Wrote {len(unique_rows)} components to {OUT.relative_to(ROOT)}")
    print("Boards:", ", ".join(boards_found))


if __name__ == "__main__":
    main()
