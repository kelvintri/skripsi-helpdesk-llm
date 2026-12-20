"""Build docs/proposal/proposal-ta.docx from the friend's template and the chapter Markdown files.

Usage: python docs/proposal/build_proposal_docx.py
The template keeps its styles, numbering, section breaks, and front matter. Chapter bodies are
replaced with content from docs/proposal/bab-*.md. Text inside [[...]] is highlighted yellow.
"""
import copy
import re
import struct
from pathlib import Path
from typing import NamedTuple

import docx
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Cm

ROOT = Path(__file__).resolve().parents[2]
TEMPLATE = ROOT / "docs" / "template" / "template-proposal-teman.docx"
OUT = ROOT / "docs" / "proposal" / "proposal-ta.docx"
PROPOSAL = ROOT / "docs" / "proposal"

TITLE = "Sistem Informasi Helpdesk dengan Triase Tiket Berbasis Large Language Model di PT XYZ"
AUTHOR = "KELVIN TRIANSYAH (230030451)"
YEAR = "2027"
PEMBIMBING_UTAMA = "I Gede Suardika, S.Kom., M.Kom."
PEMBIMBING_PENDAMPING = "[[Nama Dosen Pembimbing Pendamping]]"

CHAPTERS = [
    ("PENDAHULUAN", "bab-1-*.md"),
    ("TINJAUAN PUSTAKA", "bab-2-*.md"),
    ("METODE PENELITIAN", "bab-3-*.md"),
    ("JADWAL KERJA", "bab-4-*.md"),
]

TEXT_REPLACEMENTS = {
    "SISTEM INFORMASI TATA KELOLA UKM PROGRESS ITB STIKOM BALI": TITLE.upper(),
    "WAYAN EVAN ADA MUNAYANA (210030393)": AUTHOR,
    "2024": YEAR,
    "Ketut Gus Oka Ciptahadi, S.Kom., M.Kom.": PEMBIMBING_UTAMA,
    "Gede Herdian Setiawan, S.Kom., M.T.": PEMBIMBING_PENDAMPING,
    "30 Mei 2024": f"[[tanggal]] {YEAR}",
    "Wayan Evan Ada Munayana": "Kelvin Triansyah",
}

INLINE = re.compile(r"(\*\*.+?\*\*(?!\*)|\[\[.+?\]\]|\{\{.+?\}\}|\$[^$\n]+?\$|`[^`\n]+?`|\*[^*\s][^*]*?\*)")

MONTH_NAMES = {
    "jan": "Januari", "feb": "Februari", "mar": "Maret", "apr": "April",
    "mei": "Mei", "jun": "Juni", "jul": "Juli", "agu": "Agustus",
    "sep": "September", "okt": "Oktober", "nov": "November", "des": "Desember",
}
MONTH_ORDER = {k: i + 1 for i, k in enumerate(MONTH_NAMES)}


class GanttTable(NamedTuple):
    year_spans: list[tuple[str, int]]
    months: list[tuple[str, list[str]]]
    rows: list[tuple[str, str, list[bool]]]


def parse_gantt_table(headers, rows, year=YEAR) -> GanttTable | None:
    if len(headers) < 6 or headers[0].strip().lower() != "no" or headers[1].strip().lower() != "kegiatan":
        return None
    months: list[tuple[str, list[str]]] = []
    month_nums: list[int] = []
    for h in headers[2:]:
        m = re.fullmatch(r"([A-Za-z]+)\s+(\d+)", h.strip())
        if not m or m.group(1).lower() not in MONTH_NAMES:
            return None
        code = m.group(1).lower()
        month_name = MONTH_NAMES[code]
        week = m.group(2)
        if months and months[-1][0] == month_name:
            months[-1][1].append(week)
        else:
            months.append((month_name, [week]))
            month_nums.append(MONTH_ORDER[code])
    end_year = int(year)
    month_years = [end_year] * len(months)
    for i in range(len(month_nums) - 2, -1, -1):
        month_years[i] = month_years[i + 1] - (1 if month_nums[i] > month_nums[i + 1] else 0)
    year_spans: list[tuple[str, int]] = []
    for (_, weeks), yr in zip(months, month_years):
        yr_str = str(yr)
        if year_spans and year_spans[-1][0] == yr_str:
            year_spans[-1] = (yr_str, year_spans[-1][1] + len(weeks))
        else:
            year_spans.append((yr_str, len(weeks)))
    n_weeks = len(headers) - 2
    parsed_rows: list[tuple[str, str, list[bool]]] = []
    for r in rows:
        no = r[0].strip() if len(r) > 0 else ""
        keg = r[1].strip() if len(r) > 1 else ""
        active = [bool((r[ci] if ci < len(r) else "").strip()) for ci in range(2, 2 + n_weeks)]
        parsed_rows.append((no, keg, active))
    return GanttTable(year_spans=year_spans, months=months, rows=parsed_rows)


def is_likert_table(headers) -> bool:
    return (
        len(headers) >= 7
        and headers[0].strip().lower() == "no"
        and [h.strip() for h in headers[2:]] == ["1", "2", "3", "4", "5"]
    )


def math_to_unicode(expr):
    s = expr.strip()
    s = s.replace("{,}", ",")
    s = re.sub(r"\\text\{([^}]*)\}", r"\1", s)
    s = re.sub(r"\\mathbb\{([^}]*)\}", r"\1", s)
    s = re.sub(r"\\hat\{([a-zA-Z])\}", lambda m: m.group(1) + "\u0302", s)
    repls = [
        (r"\left[", "["), (r"\right]", "]"), (r"\left(", "("), (r"\right)", ")"),
        (r"\times", "×"), (r"\kappa", "κ"), (r"\in", "∈"),
        (r"\{", "\ue000"), (r"\}", "\ue001"), (r"\sum_", "∑_"), (r"\sum", "∑"),
    ]
    for old, new in repls:
        s = s.replace(old, new)
    for _ in range(3):
        s = re.sub(r"\^\{([^{}]+)\}", r"^\1", s)
        s = re.sub(r"_\{([^{}]+)\}", lambda m: f"_({m.group(1)})" if " " in m.group(1) else f"_{m.group(1)}", s)
    for _ in range(3):
        s = re.sub(r"\\frac\{([^{}]+)\}\{([^{}]+)\}", r"(\1) / (\2)", s)
    s = s.replace("\ue000", "{").replace("\ue001", "}")
    return re.sub(r"\s+", " ", s).strip()


def tag(el):
    return el.tag.split("}")[1]


def text_of(el):
    return "".join(t.text or "" for t in el.iter(qn("w:t")))


def style_of(p):
    ppr = p.find(qn("w:pPr"))
    ps = ppr.find(qn("w:pStyle")) if ppr is not None else None
    return ps.get(qn("w:val")) if ps is not None else ""


def has_sect(el):
    ppr = el.find(qn("w:pPr")) if tag(el) == "p" else None
    return ppr is not None and ppr.find(qn("w:sectPr")) is not None


def is_heading1(el):
    return tag(el) == "p" and style_of(el) == "Heading1" and text_of(el).strip() != ""


def pure_pagebreak(el):
    return tag(el) == "p" and not text_of(el).strip() and any(
        b.get(qn("w:type")) == "page" for b in el.iter(qn("w:br")))


def is_boundary(el):
    return el is None or tag(el) == "sectPr" or (tag(el) == "p" and (has_sect(el) or is_heading1(el)))


def next_nonblank(el):
    nxt = el.getnext()
    while nxt is not None and tag(nxt) == "p" and not text_of(nxt).strip() and not has_sect(nxt) \
            and not list(nxt.iter(qn("w:drawing"))) and not pure_pagebreak(nxt):
        nxt = nxt.getnext()
    return nxt


def norm(s):
    return re.sub(r"\s+", " ", s.replace("\xa0", " ")).strip()


def make_run(text, rpr=None, bold=False, italic=False, highlight=False, mono=False):
    r = OxmlElement("w:r")
    props = copy.deepcopy(rpr) if rpr is not None else OxmlElement("w:rPr")
    for flag, name in ((bold, "w:b"), (italic, "w:i")):
        if flag and props.find(qn(name)) is None:
            props.append(OxmlElement(name))
    if mono:
        rf = props.find(qn("w:rFonts"))
        if rf is None:
            rf = OxmlElement("w:rFonts")
            props.insert(0, rf)
        for attr in ("w:ascii", "w:hAnsi", "w:cs"):
            rf.set(qn(attr), "Consolas")
    if highlight:
        h = OxmlElement("w:highlight")
        h.set(qn("w:val"), "yellow")
        props.append(h)
    if len(props):
        r.append(props)
    t = OxmlElement("w:t")
    t.set("{http://www.w3.org/XML/1998/namespace}space", "preserve")
    t.text = text
    r.append(t)
    return r


def inline_runs(text, rpr=None, bold=False):
    runs = []
    for part in INLINE.split(text):
        if not part:
            continue
        if part.startswith("**") and part.endswith("**"):
            runs += inline_runs(part[2:-2], rpr, bold=True)
        elif part.startswith("[["):
            runs.append(make_run(part, rpr, bold=bold, highlight=True))
        elif part.startswith("{{"):
            runs.append(make_run(part[2:-2], rpr, bold=bold))
        elif part.startswith("$") and part.endswith("$") and len(part) > 2:
            runs.append(make_run(math_to_unicode(part[1:-1]), rpr, bold=bold, italic=True))
        elif part.startswith("`") and part.endswith("`") and len(part) > 2:
            runs.append(make_run(part[1:-1], rpr, bold=bold, mono=True))
        elif part.startswith("*") and part.endswith("*") and len(part) > 2:
            runs.append(make_run(part[1:-1], rpr, bold=bold, italic=True))
        else:
            runs.append(make_run(part, rpr, bold=bold))
    return runs


def make_p(runs, ppr=None, style=None):
    p = OxmlElement("w:p")
    props = copy.deepcopy(ppr) if ppr is not None else None
    if style:
        props = props if props is not None else OxmlElement("w:pPr")
        ps = OxmlElement("w:pStyle")
        ps.set(qn("w:val"), style)
        props.insert(0, ps)
    if props is not None:
        p.append(props)
    for r in runs:
        p.append(r)
    return p


def first_rpr(p):
    r = p.find(qn("w:r"))
    rpr = r.find(qn("w:rPr")) if r is not None else None
    if rpr is None:
        return None
    rpr = copy.deepcopy(rpr)
    for h in rpr.findall(qn("w:highlight")):
        rpr.remove(h)
    return rpr


def body_ppr():
    ppr = OxmlElement("w:pPr")
    ind = OxmlElement("w:ind")
    ind.set(qn("w:firstLine"), "709")
    ppr.append(ind)
    return ppr


def set_text(p, text):
    rpr = first_rpr(p)
    for r in list(p):
        if tag(r) in ("r", "hyperlink"):
            p.remove(r)
    for r in inline_runs(text, rpr):
        p.append(r)


class Numbering:
    def __init__(self, document, proto_num_id):
        self.root = document.part.numbering_part.element
        num = next(n for n in self.root.findall(qn("w:num")) if n.get(qn("w:numId")) == proto_num_id)
        self.abstract_id = num.find(qn("w:abstractNumId")).get(qn("w:val"))

    def new_list(self):
        ids = [int(n.get(qn("w:numId"))) for n in self.root.findall(qn("w:num"))]
        num = OxmlElement("w:num")
        nid = str(max(ids) + 1)
        num.set(qn("w:numId"), nid)
        a = OxmlElement("w:abstractNumId")
        a.set(qn("w:val"), self.abstract_id)
        num.append(a)
        for lvl in ("0", "1"):
            o = OxmlElement("w:lvlOverride")
            o.set(qn("w:ilvl"), lvl)
            s = OxmlElement("w:startOverride")
            s.set(qn("w:val"), "1")
            o.append(s)
            num.append(o)
        self.root.append(num)
        return nid


def list_ppr(proto_ppr, num_id, ilvl):
    ppr = copy.deepcopy(proto_ppr)
    old = ppr.find(qn("w:numPr"))
    if old is not None:
        ppr.remove(old)
    np_ = OxmlElement("w:numPr")
    lv = OxmlElement("w:ilvl")
    lv.set(qn("w:val"), str(ilvl))
    ni = OxmlElement("w:numId")
    ni.set(qn("w:val"), num_id)
    np_.append(lv)
    np_.append(ni)
    ps = ppr.find(qn("w:pStyle"))
    (ps.addnext if ps is not None else (lambda e: ppr.insert(0, e)))(np_)
    return ppr


def parse_chapter(md_text):
    """Yield blocks: ('h2'|'h3', text) | ('p', text) | ('li', level, text) | ('sist', title, desc)
    | ('table', caption, headers, rows) | ('img', caption, path) | ('eq', math_text) | ('break',)."""
    body = md_text.split("\n## Daftar pustaka")[0]
    lines = body.splitlines()
    i, n = 0, len(lines)
    in_list = False
    pending_caption = None

    def flush_list():
        nonlocal in_list
        if in_list:
            in_list = False
            return True
        return False

    while i < n:
        line = lines[i].rstrip()
        stripped = line.strip()
        if not stripped:
            if flush_list():
                yield ("break",)
            i += 1
            continue
        if line.startswith("# ") or line.startswith(">") or line.startswith("**Judul kerja"):
            i += 1
            continue
        if stripped.startswith("Table:"):
            if flush_list():
                yield ("break",)
            pending_caption = stripped[len("Table:"):].strip()
            i += 1
            continue
        if stripped.startswith("|") and stripped.endswith("|"):
            if flush_list():
                yield ("break",)
            tbl_lines = []
            while i < n and lines[i].strip().startswith("|") and lines[i].strip().endswith("|"):
                tbl_lines.append(lines[i].strip())
                i += 1
            parsed = [[c.strip() for c in row.strip("|").split("|")] for row in tbl_lines]
            headers = parsed[0]
            rows = [r for r in parsed[1:] if not all(re.fullmatch(r":?-{2,}:?", c) for c in r)]
            yield ("table", pending_caption or "", headers, rows)
            pending_caption = None
            continue
        if stripped.startswith("$$"):
            if flush_list():
                yield ("break",)
            if stripped.endswith("$$") and len(stripped) > 4:
                yield ("eq", stripped[2:-2].strip())
                i += 1
                continue
            eq_lines = []
            i += 1
            while i < n and not lines[i].strip().startswith("$$"):
                eq_lines.append(lines[i].strip())
                i += 1
            i += 1
            yield ("eq", " ".join(eq_lines).strip())
            continue
        m = re.match(r"^!\[([^\]]*)\]\(([^)]+)\)$", stripped)
        if m:
            if flush_list():
                yield ("break",)
            yield ("img", m.group(1).strip(), m.group(2).strip())
            i += 1
            continue
        if line.startswith("### "):
            if flush_list():
                yield ("break",)
            yield ("h3", re.sub(r"^\d+(\.\d+)*\s+", "", line[4:].strip()))
            i += 1
            continue
        if line.startswith("## "):
            if flush_list():
                yield ("break",)
            yield ("h2", re.sub(r"^\d+(\.\d+)*\s+", "", line[3:].strip()))
            i += 1
            continue
        m = re.match(r"^(\s*)(\d+|[a-z])\.\s+(.*)$", line)
        if m:
            in_list = True
            yield ("li", 1 if m.group(1) else 0, m.group(3))
            i += 1
            continue
        if flush_list():
            yield ("break",)
        m = re.match(r"^\*\*([^*]+?)\.\*\*\s+(.*)$", line)
        if m and m.group(1).isupper():
            yield ("sist", m.group(1), m.group(2))
            i += 1
            continue
        yield ("p", line)
        i += 1
    if in_list:
        yield ("break",)


def make_field_runs(instr_text, *, display=None, rpr=None):
    runs = []
    for ftype in ("begin",):
        r = OxmlElement("w:r")
        fc = OxmlElement("w:fldChar")
        fc.set(qn("w:fldCharType"), ftype)
        r.append(fc)
        runs.append(r)
    r_instr = OxmlElement("w:r")
    it = OxmlElement("w:instrText")
    it.set("{http://www.w3.org/XML/1998/namespace}space", "preserve")
    it.text = f" {instr_text} "
    r_instr.append(it)
    runs.append(r_instr)
    if display is not None:
        r_sep = OxmlElement("w:r")
        fc = OxmlElement("w:fldChar")
        fc.set(qn("w:fldCharType"), "separate")
        r_sep.append(fc)
        runs.append(r_sep)
        runs.append(make_run(display, rpr))
    r_end = OxmlElement("w:r")
    fc = OxmlElement("w:fldChar")
    fc.set(qn("w:fldCharType"), "end")
    r_end.append(fc)
    runs.append(r_end)
    return runs


def _plain_caption(text):
    s = re.sub(r"\[\[(.+?)\]\]", r"\1", text)
    s = re.sub(r"\{\{(.+?)\}\}", r"\1", s)
    return s.replace("**", "").replace("*", "").replace("`", "").replace('"', "'").strip()


def make_caption_p(text, rpr, keep_next=True, tof_flag=None):
    ppr = OxmlElement("w:pPr")
    jc = OxmlElement("w:jc")
    jc.set(qn("w:val"), "center")
    ppr.append(jc)
    if keep_next:
        ppr.append(OxmlElement("w:keepNext"))
    sp = OxmlElement("w:spacing")
    sp.set(qn("w:before"), "120" if keep_next else "60")
    sp.set(qn("w:after"), "80" if keep_next else "120")
    ppr.append(sp)
    runs = inline_runs(text, rpr, bold=True)
    if tof_flag:
        # Field TC tersembunyi menghubungkan keterangan bernomor ke Daftar Tabel/Gambar Word tanpa mengubah penomoran bab.
        runs.extend(make_field_runs(f'TC "{_plain_caption(text)}" \\f {tof_flag} \\l 1'))
    return make_p(runs, ppr)


def resolve_image_path(rel_path):
    for base in (ROOT / "docs" / "latex", PROPOSAL, ROOT):
        cand = base / rel_path
        if cand.is_file():
            return cand
    raise SystemExit(f"Image file not found: {rel_path}")


def make_figure_blocks(document, img_rel, caption, rpr):
    img_path = resolve_image_path(img_rel)
    max_w_cm, max_h_cm = 13.3, 17.5
    width_cm = max_w_cm
    if img_path.suffix.lower() == ".png":
        hdr = img_path.read_bytes()[:24]
        if len(hdr) >= 24 and hdr[:8] == b"\x89PNG\r\n\x1a\n":
            w_px, h_px = struct.unpack(">II", hdr[16:24])
            if w_px > 0 and h_px > 0:
                width_cm = w_px * min(max_w_cm / w_px, max_h_cm / h_px)
    pic_p = document.add_paragraph()
    pic_p.add_run().add_picture(str(img_path), width=Cm(width_cm))
    p_el = pic_p._element
    document.element.body.remove(p_el)
    ppr = p_el.find(qn("w:pPr"))
    if ppr is None:
        ppr = OxmlElement("w:pPr")
        p_el.insert(0, ppr)
    jc = OxmlElement("w:jc")
    jc.set(qn("w:val"), "center")
    ppr.append(jc)
    if caption:
        ppr.append(OxmlElement("w:keepNext"))
    sp = OxmlElement("w:spacing")
    sp.set(qn("w:before"), "120")
    sp.set(qn("w:after"), "60")
    ppr.append(sp)
    blocks = [p_el]
    if caption:
        tof_flag = "g" if caption.startswith("Gambar ") else None
        blocks.append(make_caption_p(caption, rpr, keep_next=False, tof_flag=tof_flag))
    return blocks


def make_eq_p(math_expr, eq_label, rpr):
    ppr = OxmlElement("w:pPr")
    jc = OxmlElement("w:jc")
    jc.set(qn("w:val"), "center")
    ppr.append(jc)
    sp = OxmlElement("w:spacing")
    sp.set(qn("w:before"), "80")
    sp.set(qn("w:after"), "80")
    ppr.append(sp)
    return make_p([make_run(f"{math_to_unicode(math_expr)}    ({eq_label})", rpr)], ppr)


def _new_table_shell(col_widths):
    tbl = OxmlElement("w:tbl")
    tblPr = OxmlElement("w:tblPr")
    tblW = OxmlElement("w:tblW")
    tblW.set(qn("w:w"), "5000")
    tblW.set(qn("w:type"), "pct")
    tblPr.append(tblW)
    borders = OxmlElement("w:tblBorders")
    for side in ("top", "left", "bottom", "right", "insideH", "insideV"):
        b = OxmlElement(f"w:{side}")
        b.set(qn("w:val"), "single")
        b.set(qn("w:sz"), "4")
        b.set(qn("w:space"), "0")
        b.set(qn("w:color"), "000000")
        borders.append(b)
    tblPr.append(borders)
    cellMar = OxmlElement("w:tblCellMar")
    for side, val in (("top", "60"), ("bottom", "60"), ("left", "90"), ("right", "90")):
        m = OxmlElement(f"w:{side}")
        m.set(qn("w:w"), val)
        m.set(qn("w:type"), "dxa")
        cellMar.append(m)
    tblPr.append(cellMar)
    tbl.append(tblPr)
    grid = OxmlElement("w:tblGrid")
    for w in col_widths:
        gc = OxmlElement("w:gridCol")
        gc.set(qn("w:w"), str(w))
        grid.append(gc)
    tbl.append(grid)
    return tbl


def _cell_rpr(base_rpr):
    rpr = copy.deepcopy(base_rpr) if base_rpr is not None else OxmlElement("w:rPr")
    for sz_tag in ("w:sz", "w:szCs"):
        el = rpr.find(qn(sz_tag))
        if el is None:
            el = OxmlElement(sz_tag)
            rpr.append(el)
        el.set(qn("w:val"), "19")
    return rpr


def _make_cell(width_dxa, runs, *, align=None, fill=None, grid_span=1, v_merge=None, v_align=None, tight_lr=False):
    tc = OxmlElement("w:tc")
    tcPr = OxmlElement("w:tcPr")
    tcW = OxmlElement("w:tcW")
    tcW.set(qn("w:w"), str(width_dxa))
    tcW.set(qn("w:type"), "dxa")
    tcPr.append(tcW)
    if grid_span > 1:
        gs = OxmlElement("w:gridSpan")
        gs.set(qn("w:val"), str(grid_span))
        tcPr.append(gs)
    if v_merge is not None:
        vm = OxmlElement("w:vMerge")
        if v_merge == "restart":
            vm.set(qn("w:val"), "restart")
        tcPr.append(vm)
    if fill:
        shd = OxmlElement("w:shd")
        shd.set(qn("w:val"), "clear")
        shd.set(qn("w:color"), "auto")
        shd.set(qn("w:fill"), fill)
        tcPr.append(shd)
    if tight_lr:
        # Margin kiri/kanan diperkecil agar angka minggu pada kolom 260 dxa tidak terpotong atau turun baris.
        tcMar = OxmlElement("w:tcMar")
        for side in ("left", "right"):
            m = OxmlElement(f"w:{side}")
            m.set(qn("w:w"), "20")
            m.set(qn("w:type"), "dxa")
            tcMar.append(m)
        tcPr.append(tcMar)
    if v_align:
        va = OxmlElement("w:vAlign")
        va.set(qn("w:val"), v_align)
        tcPr.append(va)
    tc.append(tcPr)
    ppr = OxmlElement("w:pPr")
    sp = OxmlElement("w:spacing")
    sp.set(qn("w:before"), "0")
    sp.set(qn("w:after"), "0")
    sp.set(qn("w:line"), "260")
    sp.set(qn("w:lineRule"), "auto")
    ppr.append(sp)
    if align:
        jc = OxmlElement("w:jc")
        jc.set(qn("w:val"), align)
        ppr.append(jc)
    tc.append(make_p(runs, ppr))
    return tc


def _add_table_row(tbl, cells, *, is_header=False):
    tr = OxmlElement("w:tr")
    trPr = OxmlElement("w:trPr")
    trPr.append(OxmlElement("w:cantSplit"))
    if is_header:
        trPr.append(OxmlElement("w:tblHeader"))
    tr.append(trPr)
    for tc in cells:
        tr.append(tc)
    tbl.append(tr)


def _weighted_widths(headers, rows, col_indices, avail_dxa, min_w=0):
    weights = [
        max(sum(len(r[ci]) for r in rows if ci < len(r)) / max(len(rows), 1), len(headers[ci]), 8) ** 0.55
        for ci in col_indices
    ]
    wsum = sum(weights) or 1.0
    return [max(min_w, int(avail_dxa * w / wsum)) for w in weights]


def make_gantt_word_table(gantt: GanttTable, base_rpr):
    total_dxa = 7938
    total_weeks = sum(len(weeks) for _, weeks in gantt.months)
    no_w = 450
    rem = 4160  # Mengikuti total lebar 16 minggu pada template agar kolom Kegiatan tetap proporsional.
    week_w = 260 if total_weeks == 16 else int(rem / total_weeks)
    keg_w = total_dxa - no_w - week_w * total_weeks
    col_widths = [no_w, keg_w] + [week_w] * total_weeks
    tbl = _new_table_shell(col_widths)
    rpr = _cell_rpr(base_rpr)

    def hdr_cell(w, text, *, grid_span=1, v_merge=None, tight_lr=False):
        return _make_cell(
            w, inline_runs(text, rpr, bold=True), align="center",
            fill="E6E6E6", grid_span=grid_span, v_merge=v_merge,
            v_align="center", tight_lr=tight_lr,
        )

    row1 = [
        hdr_cell(no_w, "No", v_merge="restart"),
        hdr_cell(keg_w, "Kegiatan", v_merge="restart"),
    ]
    for yr, span in gantt.year_spans:
        row1.append(hdr_cell(week_w * span, yr, grid_span=span))
    _add_table_row(tbl, row1, is_header=True)

    row2 = [hdr_cell(no_w, "", v_merge="continue"), hdr_cell(keg_w, "", v_merge="continue")]
    for month_name, weeks in gantt.months:
        row2.append(hdr_cell(week_w * len(weeks), month_name, grid_span=len(weeks)))
    _add_table_row(tbl, row2, is_header=True)

    row3 = [hdr_cell(no_w, "", v_merge="continue"), hdr_cell(keg_w, "", v_merge="continue")]
    for _, weeks in gantt.months:
        for wk in weeks:
            row3.append(hdr_cell(week_w, wk, tight_lr=True))
    _add_table_row(tbl, row3, is_header=True)

    for no_val, keg_val, active_flags in gantt.rows:
        cells = [
            _make_cell(no_w, inline_runs(no_val, rpr), align="center", v_align="center"),
            _make_cell(keg_w, inline_runs(keg_val, rpr), align="left", v_align="center"),
        ]
        for active in active_flags:
            cells.append(_make_cell(week_w, [], fill="00B0F0" if active else None, tight_lr=True))
        _add_table_row(tbl, cells, is_header=False)
    return tbl


def make_word_table(headers, rows, base_rpr):
    gantt = parse_gantt_table(headers, rows)
    if gantt is not None:
        return make_gantt_word_table(gantt, base_rpr)

    total_dxa = 7938
    likert = is_likert_table(headers)
    has_no = headers[0].strip().lower() == "no"
    is_compact_matrix = (not has_no) and all(len(c) <= 28 for r in rows for c in r)
    if likert:
        no_w, likert_w = 480, 420
        col_widths = [no_w, total_dxa - no_w - 5 * likert_w] + [likert_w] * 5
    elif has_no and len(headers) > 1:
        no_w = 500
        col_widths = [no_w] + _weighted_widths(headers, rows, range(1, len(headers)), total_dxa - no_w)
    elif is_compact_matrix:
        col_widths = [total_dxa // len(headers)] * len(headers)
    else:
        raw = _weighted_widths(headers, rows, range(len(headers)), total_dxa, min_w=900)
        scale = total_dxa / sum(raw)
        col_widths = [int(w * scale) for w in raw]

    tbl = _new_table_shell(col_widths)
    rpr = _cell_rpr(base_rpr)

    def add_row(cells, is_header=False):
        row_cells = []
        for ci in range(len(headers)):
            val = cells[ci] if ci < len(cells) else ""
            center = is_header or (ci == 0 and has_no) or (likert and ci >= 2)
            row_cells.append(_make_cell(
                col_widths[ci],
                inline_runs(val, rpr, bold=is_header),
                align="center" if center else None,
                fill="E6E6E6" if is_header else None,
            ))
        _add_table_row(tbl, row_cells, is_header=is_header)

    add_row(headers, is_header=True)
    for row in rows:
        add_row(row, is_header=False)
    return tbl


def references_from(md_text):
    sec = md_text.split("\n## Daftar pustaka", 1)
    if len(sec) < 2:
        return []
    refs = []
    for line in sec[1].splitlines():
        m = re.match(r"^\[(\d+)\]\s+(.*?)(?:\s+`\[(\w+)\]`)?$", line.strip())
        if m:
            refs.append((m.group(1), m.group(2), m.group(3)))
    return refs


def main():
    d = docx.Document(str(TEMPLATE))
    body = d.element.body
    els = list(body.iterchildren())

    def find_heading(text):
        return next(e for e in els if is_heading1(e) and text_of(e).strip() == text)

    def find_p(pred):
        return next(e for e in els if tag(e) == "p" and pred(e))

    proto_body = find_p(lambda e: text_of(e).startswith("UKM PROGRESS ITB STIKOM Bali memiliki"))
    proto_list = find_p(lambda e: style_of(e) == "ListParagraph" and text_of(e).startswith("Meminimalisir"))
    proto_sist_title = find_p(lambda e: style_of(e) != "Heading1" and text_of(e).strip() == "BAB I PENDAHULUAN")
    proto_sist_desc = proto_sist_title.getnext()
    proto_ref = find_p(lambda e: text_of(e).startswith("[1]"))
    proto_h2 = find_p(lambda e: style_of(e) == "Heading2" and text_of(e).strip() == "Latar Belakang")
    h2_ppr = copy.deepcopy(proto_h2.find(qn("w:pPr")))
    proto_h3 = find_p(lambda e: style_of(e) == "Heading3" and text_of(e).strip() == "Observasi")
    h3_ppr = copy.deepcopy(proto_h3.find(qn("w:pPr")))
    for hppr in (h2_ppr, h3_ppr):
        sp = hppr.find(qn("w:spacing"))
        if sp is None:
            sp = OxmlElement("w:spacing")
            hppr.append(sp)
        sp.set(qn("w:before"), "200")
        sp.set(qn("w:after"), "0")
    h_run_rpr = OxmlElement("w:rPr")
    for st in d.styles.element.findall(qn("w:style")):
        sid = st.get(qn("w:styleId"))
        if sid == "Heading1":
            rpr = st.find(qn("w:rPr"))
            if rpr is None:
                rpr = OxmlElement("w:rPr")
                st.append(rpr)
            for btag in ("w:b", "w:bCs"):
                if rpr.find(qn(btag)) is None:
                    rpr.append(OxmlElement(btag))
        if sid in ("Heading2", "Heading3"):
            rpr = st.find(qn("w:rPr"))
            if rpr is None:
                rpr = OxmlElement("w:rPr")
                st.append(rpr)
            for child in list(rpr):
                rpr.remove(child)
            rf = OxmlElement("w:rFonts")
            for attr in ("w:ascii", "w:hAnsi", "w:cs", "w:eastAsia"):
                rf.set(qn(attr), "Arial")
            rpr.append(rf)
            rpr.append(OxmlElement("w:b"))
            rpr.append(OxmlElement("w:bCs"))
            col = OxmlElement("w:color")
            col.set(qn("w:val"), "000000")
            rpr.append(col)
            for sztag in ("w:sz", "w:szCs"):
                sz = OxmlElement(sztag)
                sz.set(qn("w:val"), "22")
                rpr.append(sz)
        if sid in ("TOC1", "TOC2", "TOC3"):
            ppr = st.find(qn("w:pPr"))
            if ppr is None:
                ppr = OxmlElement("w:pPr")
                st.append(ppr)
            sp = ppr.find(qn("w:spacing"))
            if sp is None:
                sp = OxmlElement("w:spacing")
                ppr.append(sp)
            sp.set(qn("w:before"), "0")
            sp.set(qn("w:after"), "0")
            rpr = st.find(qn("w:rPr"))
            if rpr is None:
                rpr = OxmlElement("w:rPr")
                st.append(rpr)
            for btag in ("w:b", "w:bCs"):
                bel = rpr.find(qn(btag))
                if bel is None:
                    bel = OxmlElement(btag)
                    rpr.append(bel)
                bel.set(qn("w:val"), "0")
    # Remove direct bold on Heading1 runs so Word TOC inherits non-bold TOC1 style while Heading1 stays bold via style.
    for p in body.iter(qn("w:p")):
        if style_of(p) == "Heading1":
            for r in p.findall(qn("w:r")):
                rpr = r.find(qn("w:rPr"))
                if rpr is not None:
                    for btag in ("w:b", "w:bCs"):
                        for bel in rpr.findall(qn(btag)):
                            rpr.remove(bel)

    body_rpr = first_rpr(proto_body)
    list_proto_ppr = copy.deepcopy(proto_list.find(qn("w:pPr")))
    list_rpr = first_rpr(proto_list)
    sist_title_ppr, sist_title_rpr = copy.deepcopy(proto_sist_title.find(qn("w:pPr"))), first_rpr(proto_sist_title)
    sist_desc_ppr, sist_desc_rpr = copy.deepcopy(proto_sist_desc.find(qn("w:pPr"))), first_rpr(proto_sist_desc)
    ref_ppr, ref_rpr = copy.deepcopy(proto_ref.find(qn("w:pPr"))), first_rpr(proto_ref)
    proto_num_id = proto_list.find(qn("w:pPr")).find(qn("w:numPr")).find(qn("w:numId")).get(qn("w:val"))
    numbering = Numbering(d, proto_num_id)

    for p in body.iter(qn("w:p")):
        t = norm(text_of(p))
        if t in TEXT_REPLACEMENTS:
            set_text(p, TEXT_REPLACEMENTS[t])
        elif t.startswith("Berkat Rahmat Tuhan Yang Maha Esa"):
            set_text(p, f"Berkat rahmat Tuhan Yang Maha Esa, penulis dapat menyelesaikan Proposal Tugas Akhir "
                        f"yang berjudul \u201c{TITLE.upper()}\u201d sesuai dengan waktu yang telah direncanakan. "
                        f"Selanjutnya, penulis menyampaikan terima kasih kepada:")
        elif "Dr. Dadang Hermawan" in t:
            set_text(p, "Bapak Dr. Dadang Hermawan selaku Rektor ITB STIKOM Bali;")
        elif "Dr. Roy Rudolf Huizen" in t:
            set_text(p, "Bapak Dr. Roy Rudolf Huizen, S.T., M.T. selaku Wakil Rektor I ITB STIKOM Bali;")
        elif "Dr. Ni Luh Putri Srinadi" in t:
            set_text(p, "Ibu Dr. Ni Luh Putri Srinadi, SE., MM.Kom. selaku Wakil Rektor II ITB STIKOM Bali;")
        elif "Ni Ketut Dewi Ari Jayanti" in t:
            set_text(p, "Ibu Ni Ketut Dewi Ari Jayanti, S.T., M.Kom. selaku Dekan Fakultas Informatika dan Komputer ITB STIKOM Bali;")
        elif "Pande Putu Gede Putra Pertama" in t and "selaku" in t:
            set_text(p, "Bapak Pande Putu Gede Putra Pertama, S.T., M.T. selaku Ketua Program Studi Sistem Informasi ITB STIKOM Bali;")
        elif "selaku Dosen Pembimbing Utama" in t:
            set_text(p, f"Bapak {PEMBIMBING_UTAMA} selaku Dosen Pembimbing Utama yang telah membimbing penulis "
                        f"selama menyusun Proposal Tugas Akhir;")
        elif "selaku Dosen Pembimbing Pendamping" in t:
            set_text(p, f"{PEMBIMBING_PENDAMPING} selaku Dosen Pembimbing Pendamping yang turut membimbing penulis "
                        f"selama menyusun Proposal Tugas Akhir;")
            extra = copy.deepcopy(p)
            set_text(extra, "Bapak Ade Lukman Pramana, S.Kom. selaku Kabag/Manager IT, rekan *IT support*, serta karyawan "
                            "PT XYZ yang telah memberikan izin, data, dan dukungan selama penelitian; dan")
            p.addnext(extra)
        elif t.startswith("Semua teman dan berbagai pihak"):
            set_text(p, "semua teman dan berbagai pihak yang telah membantu serta mendukung penulis dalam penyusunan Proposal Tugas Akhir ini.")
        elif t.startswith("Semoga hasil penulisan Proposal Tugas Akhir"):
            set_text(p, "Semoga hasil penulisan Proposal Tugas Akhir ini bermanfaat bagi pihak yang berkepentingan.")

    for t in body.iter(qn("w:t")):
        if t.text and "30 Mei 2024" in t.text:
            t.text = t.text.replace("30 Mei 2024", "Desember 2026")

    def clear_after(anchor):
        nxt = anchor.getnext()
        doomed = []
        while not is_boundary(nxt):
            if pure_pagebreak(nxt) and is_boundary(next_nonblank(nxt)):
                break
            doomed.append(nxt)
            nxt = nxt.getnext()
        for e in doomed:
            body.remove(e)

    references, global_nums = [], {}

    def remap_cites(text, local_map):
        def repl(m):
            n = m.group(1)
            if n not in local_map:
                return m.group(0)
            entry, key = local_map[n]
            k = key or entry
            if k not in global_nums:
                g = len(references) + 1
                global_nums[k] = g
                references.append((str(g), entry, key))
            return f"[{global_nums[k]}]"
        return re.sub(r"\[(\d+)\]", repl, text)

    lamp_h2_rpr = OxmlElement("w:rPr")
    lamp_rf = OxmlElement("w:rFonts")
    for attr in ("w:ascii", "w:hAnsi", "w:cs"):
        lamp_rf.set(qn(attr), "Arial")
    lamp_h2_rpr.append(lamp_rf)
    lamp_h2_rpr.append(OxmlElement("w:b"))
    lamp_h2_rpr.append(OxmlElement("w:bCs"))
    for sztag in ("w:sz", "w:szCs"):
        sz = OxmlElement(sztag)
        sz.set(qn("w:val"), "22")
        lamp_h2_rpr.append(sz)

    def make_lamp_h2_ppr(page_break):
        ppr = OxmlElement("w:pPr")
        ppr.append(OxmlElement("w:keepNext"))
        if page_break:
            ppr.append(OxmlElement("w:pageBreakBefore"))
        sp = OxmlElement("w:spacing")
        sp.set(qn("w:before"), "200")
        sp.set(qn("w:after"), "80")
        ppr.append(sp)
        return ppr

    def render_blocks(md, eq_prefix, *, numbered_h2=True):
        local_map = {n: (entry, key) for n, entry, key in references_from(md)}
        new, num_id, eq_idx, seen_h2 = [], None, 0, False
        for block in parse_chapter(md):
            kind = block[0]
            if kind == "break":
                num_id = None
            elif kind == "h2":
                if numbered_h2:
                    new.append(make_p(inline_runs(block[1], h_run_rpr, bold=False), h2_ppr))
                else:
                    # Setiap lampiran selain yang pertama dimulai di halaman baru tanpa style Heading2 agar tidak masuk Daftar Isi.
                    new.append(make_p(inline_runs(block[1], lamp_h2_rpr, bold=True), make_lamp_h2_ppr(seen_h2)))
                    seen_h2 = True
            elif kind == "h3":
                new.append(make_p(inline_runs(block[1], h_run_rpr, bold=False), h3_ppr))
            elif kind == "p":
                new.append(make_p(inline_runs(remap_cites(block[1], local_map), body_rpr), body_ppr()))
            elif kind == "li":
                if num_id is None:
                    num_id = numbering.new_list()
                new.append(make_p(inline_runs(remap_cites(block[2], local_map), list_rpr),
                                  list_ppr(list_proto_ppr, num_id, block[1])))
            elif kind == "sist":
                new.append(make_p(inline_runs(block[1], sist_title_rpr, bold=True), sist_title_ppr))
                new.append(make_p(inline_runs(remap_cites(block[2], local_map), sist_desc_rpr), sist_desc_ppr))
            elif kind == "table":
                cap, hdrs, rows = block[1], block[2], block[3]
                if cap:
                    remapped_cap = remap_cites(cap, local_map)
                    tof_flag = "t" if (numbered_h2 and remapped_cap.startswith("Tabel ")) else None
                    new.append(make_caption_p(remapped_cap, body_rpr, tof_flag=tof_flag))
                remapped_hdrs = [remap_cites(c, local_map) for c in hdrs]
                remapped_rows = [[remap_cites(c, local_map) for c in r] for r in rows]
                new.append(make_word_table(remapped_hdrs, remapped_rows, body_rpr))
            elif kind == "img":
                cap = remap_cites(block[1], local_map) if block[1] else ""
                new.extend(make_figure_blocks(d, block[2], cap, body_rpr))
            elif kind == "eq":
                eq_idx += 1
                new.append(make_eq_p(block[1], f"{eq_prefix}.{eq_idx}", body_rpr))
        return new

    def insert_after(anchor, blocks):
        cursor = anchor
        for p in blocks:
            cursor.addnext(p)
            cursor = p

    def replace_tof(heading_text, flag):
        anchor = find_heading(heading_text)
        nxt = anchor.getnext()
        to_remove = []
        while nxt is not None and not is_boundary(nxt) and not pure_pagebreak(nxt):
            if style_of(nxt) == "TableofFigures":
                to_remove.append(nxt)
            nxt = nxt.getnext()
        insert_after_el = anchor
        for el in to_remove:
            body.remove(el)
        # Field TOC berbasis flag TC (\f t / \f g) mencakup seluruh bab termasuk Bab III yang tidak ada di template lama.
        tof_p = make_p(make_field_runs(f'TOC \\h \\z \\f {flag} \\l "1-1"', display="", rpr=body_rpr), style="TableofFigures")
        insert_after_el.addnext(tof_p)

    replace_tof("DAFTAR TABEL", "t")
    replace_tof("DAFTAR GAMBAR", "g")

    for chap_idx, (heading_text, pattern) in enumerate(CHAPTERS, start=1):
        anchor = find_heading(heading_text)
        clear_after(anchor)
        files = sorted(PROPOSAL.glob(pattern))
        if not files:
            new = [make_p(inline_runs(f"[[BAB {heading_text} belum disusun. Tulis di docs/proposal/{pattern}]]", body_rpr))]
        else:
            new = render_blocks(files[0].read_text(encoding="utf-8"), str(chap_idx), numbered_h2=True)
        insert_after(anchor, new)

    lampiran = find_heading("LAMPIRAN")
    clear_after(lampiran)
    lampiran_md = PROPOSAL / "lampiran.md"
    if lampiran_md.is_file():
        insert_after(lampiran, render_blocks(lampiran_md.read_text(encoding="utf-8"), "L", numbered_h2=False))

    pustaka = find_heading("DAFTAR PUSTAKA")
    clear_after(pustaka)
    cursor = pustaka
    for n, entry, _key in references:
        tab = OxmlElement("w:r")
        tab.append(OxmlElement("w:tab"))
        p = make_p([make_run(f"[{n}]", ref_rpr), tab] + inline_runs(entry, ref_rpr), ref_ppr)
        cursor.addnext(p)
        cursor = p

    settings = d.settings.element
    if settings.find(qn("w:updateFields")) is None:
        uf = OxmlElement("w:updateFields")
        uf.set(qn("w:val"), "true")
        settings.append(uf)

    d.save(str(OUT))
    print(f"saved {OUT} | references {len(references)}")


if __name__ == "__main__":
    main()
