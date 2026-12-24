"""Build docs/proposal/proposal-ta.docx from the friend's template and the chapter Markdown files.

Usage: python docs/proposal/build_proposal_docx.py
The template keeps its styles, numbering, section breaks, and front matter. Chapter bodies are
replaced with content from docs/proposal/bab-*.md. Text inside [[...]] is highlighted yellow.
"""
import argparse
import copy
from datetime import datetime, timezone
import os
import re
import struct
import subprocess
import sys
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


MATH_SYMBOLS = {
    "times": "\u00d7", "cdot": "\u00b7", "pm": "\u00b1", "mp": "\u2213",
    "in": "\u2208", "notin": "\u2209", "subset": "\u2282", "subseteq": "\u2286",
    "cup": "\u222a", "cap": "\u2229", "to": "\u2192", "rightarrow": "\u2192",
    "leq": "\u2264", "le": "\u2264", "geq": "\u2265", "ge": "\u2265",
    "neq": "\u2260", "ne": "\u2260", "approx": "\u2248", "equiv": "\u2261",
    "infty": "\u221e", "partial": "\u2202", "ldots": "\u2026", "dots": "\u2026",
    "alpha": "\u03b1", "beta": "\u03b2", "gamma": "\u03b3", "delta": "\u03b4",
    "epsilon": "\u03b5", "varepsilon": "\u03b5", "zeta": "\u03b6", "eta": "\u03b7",
    "theta": "\u03b8", "iota": "\u03b9", "kappa": "\u03ba", "lambda": "\u03bb",
    "mu": "\u03bc", "nu": "\u03bd", "xi": "\u03be", "pi": "\u03c0",
    "rho": "\u03c1", "sigma": "\u03c3", "tau": "\u03c4", "upsilon": "\u03c5",
    "phi": "\u03c6", "varphi": "\u03c6", "chi": "\u03c7", "psi": "\u03c8", "omega": "\u03c9",
    "Gamma": "\u0393", "Delta": "\u0394", "Theta": "\u0398", "Lambda": "\u039b",
    "Xi": "\u039e", "Pi": "\u03a0", "Sigma": "\u03a3", "Phi": "\u03a6",
    "Psi": "\u03a8", "Omega": "\u03a9",
}
NARY_OPS = {"sum": "\u2211", "prod": "\u220f", "int": "\u222b"}
ACCENT_CHARS = {"hat": "\u0302", "bar": "\u0304", "tilde": "\u0303", "vec": "\u20d7"}
DOUBLE_STRUCK_SPECIAL = {
    "C": "\u2102", "H": "\u210d", "N": "\u2115", "P": "\u2119",
    "Q": "\u211a", "R": "\u211d", "Z": "\u2124",
}


def _to_double_struck(text):
    out = []
    for ch in text:
        if ch in DOUBLE_STRUCK_SPECIAL:
            out.append(DOUBLE_STRUCK_SPECIAL[ch])
        elif "A" <= ch <= "Z":
            out.append(chr(0x1D538 + ord(ch) - ord("A")))
        elif "a" <= ch <= "z":
            out.append(chr(0x1D552 + ord(ch) - ord("a")))
        else:
            out.append(ch)
    return "".join(out)


def _omml_w_rpr(base_rpr, bold=False):
    wrpr = OxmlElement("w:rPr")
    rf = OxmlElement("w:rFonts")
    for attr in ("w:ascii", "w:hAnsi", "w:cs"):
        rf.set(qn(attr), "Cambria Math")
    wrpr.append(rf)
    if bold:
        wrpr.append(OxmlElement("w:b"))
        wrpr.append(OxmlElement("w:bCs"))
    sz_val = None
    if base_rpr is not None:
        sz_el = base_rpr.find(qn("w:sz"))
        if sz_el is not None:
            sz_val = sz_el.get(qn("w:val"))
    for sz_tag in ("w:sz", "w:szCs"):
        el = OxmlElement(sz_tag)
        el.set(qn("w:val"), sz_val or "22")
        wrpr.append(el)
    return wrpr


def _omml_run(text, base_rpr=None, *, normal=False, plain=False, bold=False):
    mr = OxmlElement("m:r")
    if normal or plain:
        mrpr = OxmlElement("m:rPr")
        if normal:
            mrpr.append(OxmlElement("m:nor"))
        if plain:
            sty = OxmlElement("m:sty")
            sty.set(qn("m:val"), "p")
            mrpr.append(sty)
        mr.append(mrpr)
    mr.append(_omml_w_rpr(base_rpr, bold=bold))
    mt = OxmlElement("m:t")
    mt.set("{http://www.w3.org/XML/1998/namespace}space", "preserve")
    mt.text = text
    mr.append(mt)
    return mr


def _omml_wrap(tag_name, nodes):
    el = OxmlElement(tag_name)
    for n in nodes:
        el.append(n)
    return el


def _omml_delim(beg, end, inner_nodes):
    d = OxmlElement("m:d")
    dpr = OxmlElement("m:dPr")
    if beg != "(":
        bc = OxmlElement("m:begChr")
        bc.set(qn("m:val"), beg)
        dpr.append(bc)
    if end != ")":
        ec = OxmlElement("m:endChr")
        ec.set(qn("m:val"), end)
        dpr.append(ec)
    if len(dpr):
        d.append(dpr)
    d.append(_omml_wrap("m:e", inner_nodes))
    return d


class _LatexToOmml:
    """Recursive-descent converter from LaTeX math to native Word OMML (m:oMath)."""

    def __init__(self, src, base_rpr=None, *, display=False, bold=False):
        self.src = src
        self.n = len(src)
        self.pos = 0
        self.base_rpr = base_rpr
        self.display = display
        self.bold = bold

    def _skip_ws(self):
        while self.pos < self.n and self.src[self.pos].isspace():
            self.pos += 1

    def _peek(self):
        self._skip_ws()
        return self.src[self.pos] if self.pos < self.n else ""

    def _peek_cmd(self):
        self._skip_ws()
        if self.pos >= self.n or self.src[self.pos] != "\\":
            return ""
        j = self.pos + 1
        if j < self.n and not self.src[j].isalpha():
            return self.src[j]
        while j < self.n and self.src[j].isalpha():
            j += 1
        return self.src[self.pos + 1:j]

    def _read_cmd(self):
        self._skip_ws()
        assert self.src[self.pos] == "\\"
        self.pos += 1
        if self.pos < self.n and not self.src[self.pos].isalpha():
            ch = self.src[self.pos]
            self.pos += 1
            return ch
        start = self.pos
        while self.pos < self.n and self.src[self.pos].isalpha():
            self.pos += 1
        return self.src[start:self.pos]

    def _read_raw_brace_group(self):
        self._skip_ws()
        if self.pos >= self.n or self.src[self.pos] != "{":
            if self.pos < self.n:
                ch = self.src[self.pos]
                self.pos += 1
                return ch
            return ""
        self.pos += 1
        depth = 1
        start = self.pos
        while self.pos < self.n and depth > 0:
            ch = self.src[self.pos]
            if ch == "\\" and self.pos + 1 < self.n:
                self.pos += 2
                continue
            if ch == "{":
                depth += 1
            elif ch == "}":
                depth -= 1
                if depth == 0:
                    res = self.src[start:self.pos]
                    self.pos += 1
                    return res
            self.pos += 1
        return self.src[start:self.pos]

    def _read_delim_char(self):
        self._skip_ws()
        if self.pos >= self.n:
            return ""
        if self.src[self.pos] == "\\":
            cmd = self._read_cmd()
            return {"{": "{", "}": "}", "|": "|", "langle": "\u27e8", "rangle": "\u27e9"}.get(cmd, "")
        ch = self.src[self.pos]
        self.pos += 1
        return "" if ch == "." else ch

    def _run(self, text, *, normal=False, plain=False):
        return _omml_run(text, self.base_rpr, normal=normal, plain=plain, bold=self.bold)

    def _parse_arg(self, *, in_frac=False):
        self._skip_ws()
        if self.pos >= self.n:
            return []
        if self.src[self.pos] == "{":
            self.pos += 1
            nodes = self.parse_seq(stop_chars={"}" }, in_frac=in_frac)
            if self.pos < self.n and self.src[self.pos] == "}":
                self.pos += 1
            return nodes
        return self._parse_atom(in_frac=in_frac)

    def _is_nary_stop(self, stop_chars, stop_right):
        ch = self._peek()
        if not ch or ch in stop_chars or ch in "+-=<>,":
            return True
        if ch == "\\":
            cmd = self._peek_cmd()
            if stop_right and cmd == "right":
                return True
            if cmd in ("leq", "le", "geq", "ge", "neq", "ne", "approx", "equiv", "to", "rightarrow"):
                return True
        return False

    def _parse_nary(self, sym, *, in_frac=False):
        sub_nodes, sup_nodes = None, None
        for _ in range(2):
            ch = self._peek()
            if ch == "_" and sub_nodes is None:
                self.pos += 1
                sub_nodes = self._parse_arg(in_frac=True)
            elif ch == "^" and sup_nodes is None:
                self.pos += 1
                sup_nodes = self._parse_arg(in_frac=True)
            else:
                break
        body_nodes = []
        while not self._is_nary_stop({"}", ")", "]"}, stop_right=True):
            chunk = self._parse_scripted(in_frac=in_frac)
            if not chunk:
                break
            body_nodes.extend(chunk)
        nary = OxmlElement("m:nary")
        npr = OxmlElement("m:naryPr")
        chr_el = OxmlElement("m:chr")
        chr_el.set(qn("m:val"), sym)
        npr.append(chr_el)
        lim = OxmlElement("m:limLoc")
        lim.set(qn("m:val"), "undOvr" if (self.display and not in_frac) else "subSup")
        npr.append(lim)
        grow = OxmlElement("m:grow")
        grow.set(qn("m:val"), "1")
        npr.append(grow)
        if sub_nodes is None:
            sh = OxmlElement("m:subHide")
            sh.set(qn("m:val"), "1")
            npr.append(sh)
        if sup_nodes is None:
            sph = OxmlElement("m:supHide")
            sph.set(qn("m:val"), "1")
            npr.append(sph)
        nary.append(npr)
        nary.append(_omml_wrap("m:sub", sub_nodes or []))
        nary.append(_omml_wrap("m:sup", sup_nodes or []))
        nary.append(_omml_wrap("m:e", body_nodes))
        return [nary]

    def _parse_atom(self, *, in_frac=False):
        self._skip_ws()
        if self.pos >= self.n:
            return []
        ch = self.src[self.pos]
        if ch == "\\":
            cmd = self._read_cmd()
            if cmd in NARY_OPS:
                return self._parse_nary(NARY_OPS[cmd], in_frac=in_frac)
            if cmd == "frac":
                num = self._parse_arg(in_frac=True)
                den = self._parse_arg(in_frac=True)
                f = OxmlElement("m:f")
                fpr = OxmlElement("m:fPr")
                ft = OxmlElement("m:type")
                ft.set(qn("m:val"), "bar")
                fpr.append(ft)
                f.append(fpr)
                f.append(_omml_wrap("m:num", num))
                f.append(_omml_wrap("m:den", den))
                return [f]
            if cmd == "sqrt":
                inner = self._parse_arg(in_frac=in_frac)
                rad = OxmlElement("m:rad")
                rpr = OxmlElement("m:radPr")
                dh = OxmlElement("m:degHide")
                dh.set(qn("m:val"), "1")
                rpr.append(dh)
                rad.append(rpr)
                rad.append(OxmlElement("m:deg"))
                rad.append(_omml_wrap("m:e", inner))
                return [rad]
            if cmd in ACCENT_CHARS:
                inner = self._parse_arg(in_frac=in_frac)
                acc = OxmlElement("m:acc")
                apr = OxmlElement("m:accPr")
                ac = OxmlElement("m:chr")
                ac.set(qn("m:val"), ACCENT_CHARS[cmd])
                apr.append(ac)
                acc.append(apr)
                acc.append(_omml_wrap("m:e", inner))
                return [acc]
            if cmd == "text":
                return [self._run(self._read_raw_brace_group(), normal=True)]
            if cmd in ("mathrm", "operatorname"):
                return [self._run(self._read_raw_brace_group(), plain=True)]
            if cmd == "mathbb":
                return [self._run(_to_double_struck(self._read_raw_brace_group()), plain=True)]
            if cmd == "left":
                beg = self._read_delim_char()
                inner = self.parse_seq(stop_right=True, in_frac=in_frac)
                end = ""
                if self._peek_cmd() == "right":
                    self._read_cmd()
                    end = self._read_delim_char()
                return [_omml_delim(beg, end, inner)]
            if cmd in ("{", "}"):
                return [self._run(cmd, plain=True)]
            if cmd in (",", ";", ":", "!", " "):
                return []
            if cmd in MATH_SYMBOLS:
                return [self._run(MATH_SYMBOLS[cmd])]
            return [self._run(cmd, normal=True)]
        if ch == "{":
            self.pos += 1
            nodes = self.parse_seq(stop_chars={"}"}, in_frac=in_frac)
            if self.pos < self.n and self.src[self.pos] == "}":
                self.pos += 1
            return nodes
        if ch == "(":
            saved = self.pos
            self.pos += 1
            inner = self.parse_seq(stop_chars={")"}, in_frac=in_frac)
            if self.pos < self.n and self.src[self.pos] == ")":
                self.pos += 1
                return [_omml_delim("(", ")", inner)]
            self.pos = saved + 1
            return [self._run("(", plain=True)]
        if ch.isdigit():
            # Gabungkan digit beserta koma desimal bahasa Indonesia ({,} atau , di antara digit) dalam satu run.
            buf = []
            while self.pos < self.n:
                c = self.src[self.pos]
                if c.isdigit():
                    buf.append(c)
                    self.pos += 1
                elif self.src[self.pos:self.pos + 3] == "{,}":
                    buf.append(",")
                    self.pos += 3
                elif c == "." and self.pos + 1 < self.n and self.src[self.pos + 1].isdigit():
                    buf.append(".")
                    self.pos += 1
                else:
                    break
            return [self._run("".join(buf), plain=True)]
        self.pos += 1
        if ch == "-":
            return [self._run("\u2212", plain=True)]
        if ch.isalpha():
            return [self._run(ch)]
        return [self._run(ch, plain=True)]

    def _parse_scripted(self, *, in_frac=False):
        base = self._parse_atom(in_frac=in_frac)
        if not base:
            return []
        if len(base) == 1 and base[0].tag == qn("m:nary"):
            return base
        sub_nodes, sup_nodes = None, None
        for _ in range(2):
            ch = self._peek()
            if ch == "_" and sub_nodes is None:
                self.pos += 1
                sub_nodes = self._parse_arg(in_frac=True)
            elif ch == "^" and sup_nodes is None:
                self.pos += 1
                sup_nodes = self._parse_arg(in_frac=True)
            else:
                break
        if sub_nodes is not None and sup_nodes is not None:
            el = OxmlElement("m:sSubSup")
            el.append(_omml_wrap("m:e", base))
            el.append(_omml_wrap("m:sub", sub_nodes))
            el.append(_omml_wrap("m:sup", sup_nodes))
            return [el]
        if sub_nodes is not None:
            el = OxmlElement("m:sSub")
            el.append(_omml_wrap("m:e", base))
            el.append(_omml_wrap("m:sub", sub_nodes))
            return [el]
        if sup_nodes is not None:
            el = OxmlElement("m:sSup")
            el.append(_omml_wrap("m:e", base))
            el.append(_omml_wrap("m:sup", sup_nodes))
            return [el]
        return base

    def parse_seq(self, *, stop_chars=(), stop_right=False, in_frac=False):
        nodes = []
        while True:
            ch = self._peek()
            if not ch or ch in stop_chars:
                break
            if stop_right and ch == "\\" and self._peek_cmd() == "right":
                break
            chunk = self._parse_scripted(in_frac=in_frac)
            if not chunk:
                break
            nodes.extend(chunk)
        return nodes


def latex_to_omath(expr, base_rpr=None, *, display=False, bold=False):
    omath = OxmlElement("m:oMath")
    parser = _LatexToOmml(expr.strip(), base_rpr, display=display, bold=bold)
    for node in parser.parse_seq():
        omath.append(node)
    return omath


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
            runs.append(latex_to_omath(part[1:-1], rpr, display=False, bold=bold))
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


def body_ppr(*, space_before=None):
    ppr = OxmlElement("w:pPr")
    if space_before:
        sp = OxmlElement("w:spacing")
        sp.set(qn("w:before"), str(space_before))
        ppr.append(sp)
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
    | ('table', caption, headers, rows) | ('img', caption, path) | ('eq', caption, math_text) | ('break',)."""
    body = md_text.split("\n## Daftar pustaka")[0]
    lines = body.splitlines()
    i, n = 0, len(lines)
    in_list = False
    pending_caption = None
    pending_eq_caption = None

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
        if stripped.startswith("Formula:"):
            if flush_list():
                yield ("break",)
            pending_eq_caption = stripped[len("Formula:"):].strip()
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
                yield ("eq", pending_eq_caption or "", stripped[2:-2].strip())
                pending_eq_caption = None
                i += 1
                continue
            eq_lines = []
            i += 1
            while i < n and not lines[i].strip().startswith("$$"):
                eq_lines.append(lines[i].strip())
                i += 1
            i += 1
            yield ("eq", pending_eq_caption or "", " ".join(eq_lines).strip())
            pending_eq_caption = None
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


def make_eq_block(math_expr, eq_label, eq_caption, rpr):
    # Tabel 3 kolom simetris tanpa batas: rumus OMML display tepat di tengah halaman dan nomor rumus rata kanan.
    side_w, eq_w = 1350, 5237
    tbl = OxmlElement("w:tbl")
    tblPr = OxmlElement("w:tblPr")
    tblW = OxmlElement("w:tblW")
    tblW.set(qn("w:w"), str(side_w * 2 + eq_w))
    tblW.set(qn("w:type"), "dxa")
    tblPr.append(tblW)
    tblLayout = OxmlElement("w:tblLayout")
    tblLayout.set(qn("w:type"), "fixed")
    tblPr.append(tblLayout)
    borders = OxmlElement("w:tblBorders")
    for side in ("top", "left", "bottom", "right", "insideH", "insideV"):
        b = OxmlElement(f"w:{side}")
        b.set(qn("w:val"), "none")
        b.set(qn("w:sz"), "0")
        b.set(qn("w:space"), "0")
        b.set(qn("w:color"), "auto")
        borders.append(b)
    tblPr.append(borders)
    cellMar = OxmlElement("w:tblCellMar")
    for side, val in (("top", "40"), ("bottom", "40"), ("left", "0"), ("right", "0")):
        m = OxmlElement(f"w:{side}")
        m.set(qn("w:w"), val)
        m.set(qn("w:type"), "dxa")
        cellMar.append(m)
    tblPr.append(cellMar)
    tbl.append(tblPr)
    grid = OxmlElement("w:tblGrid")
    for w in (side_w, eq_w, side_w):
        gc = OxmlElement("w:gridCol")
        gc.set(qn("w:w"), str(w))
        grid.append(gc)
    tbl.append(grid)

    def make_eq_cell(width_dxa, p_el):
        tc = OxmlElement("w:tc")
        tcPr = OxmlElement("w:tcPr")
        tcW = OxmlElement("w:tcW")
        tcW.set(qn("w:w"), str(width_dxa))
        tcW.set(qn("w:type"), "dxa")
        tcPr.append(tcW)
        va = OxmlElement("w:vAlign")
        va.set(qn("w:val"), "center")
        tcPr.append(va)
        tc.append(tcPr)
        tc.append(p_el)
        return tc

    pad_ppr = OxmlElement("w:pPr")
    pad_ind = OxmlElement("w:ind")
    pad_ind.set(qn("w:firstLine"), "0")
    pad_ppr.append(pad_ind)
    pad_p = make_p([], pad_ppr)

    eq_ppr = OxmlElement("w:pPr")
    eq_jc = OxmlElement("w:jc")
    eq_jc.set(qn("w:val"), "center")
    eq_ppr.append(eq_jc)
    eq_sp = OxmlElement("w:spacing")
    eq_sp.set(qn("w:before"), "40")
    eq_sp.set(qn("w:after"), "40")
    eq_ppr.append(eq_sp)
    eq_ind = OxmlElement("w:ind")
    eq_ind.set(qn("w:firstLine"), "0")
    eq_ppr.append(eq_ind)
    omath_para = OxmlElement("m:oMathPara")
    omp_pr = OxmlElement("m:oMathParaPr")
    omp_jc = OxmlElement("m:jc")
    omp_jc.set(qn("m:val"), "center")
    omp_pr.append(omp_jc)
    omath_para.append(omp_pr)
    omath_para.append(latex_to_omath(math_expr, rpr, display=True))
    eq_p = make_p([omath_para], eq_ppr)

    num_ppr = OxmlElement("w:pPr")
    num_jc = OxmlElement("w:jc")
    num_jc.set(qn("w:val"), "right")
    num_ppr.append(num_jc)
    num_sp = OxmlElement("w:spacing")
    num_sp.set(qn("w:before"), "40")
    num_sp.set(qn("w:after"), "40")
    num_ppr.append(num_sp)
    num_ind = OxmlElement("w:ind")
    num_ind.set(qn("w:firstLine"), "0")
    num_ppr.append(num_ind)
    num_runs = [make_run(f"({eq_label})", rpr)]
    if eq_caption:
        num_runs.extend(make_field_runs(f'TC "{_plain_caption(eq_caption)}" \\f r \\l 1'))
    num_p = make_p(num_runs, num_ppr)

    _add_table_row(tbl, [make_eq_cell(side_w, pad_p), make_eq_cell(eq_w, eq_p), make_eq_cell(side_w, num_p)], is_header=False)
    return tbl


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
    h_low = [h.strip().lower() for h in headers]
    is_compact_matrix = (not has_no) and all(len(c) <= 28 for r in rows for c in r)
    if likert:
        no_w, likert_w = 480, 420
        col_widths = [no_w, total_dxa - no_w - 5 * likert_w] + [likert_w] * 5
    elif len(headers) == 4 and has_no and h_low[1] == "peneliti dan tahun":
        col_widths = [500, 1400, 2158, 3880]
    elif len(headers) == 6 and h_low[0] == "kode" and "modul" in h_low[1]:
        col_widths = [752, 1598, 1953, 2059, 788, 788]
    elif len(headers) == 6 and has_no and h_low[1] == "peran pengguna":
        col_widths = [482, 1535, 2189, 1932, 847, 953]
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


def main(*, max_chapter=4, out_path=None):
    target_out = Path(out_path) if out_path else OUT
    target_out.parent.mkdir(parents=True, exist_ok=True)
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
    if sist_title_ppr.find(qn("w:keepNext")) is None:
        sist_title_ppr.append(OxmlElement("w:keepNext"))
    sist_sp = sist_title_ppr.find(qn("w:spacing"))
    if sist_sp is None:
        sist_sp = OxmlElement("w:spacing")
        sist_title_ppr.append(sist_sp)
    sist_sp.set(qn("w:before"), "180")
    sist_sp.set(qn("w:after"), "0")
    sist_desc_ppr, sist_desc_rpr = copy.deepcopy(proto_sist_desc.find(qn("w:pPr"))), first_rpr(proto_sist_desc)
    ref_ppr, ref_rpr = copy.deepcopy(proto_ref.find(qn("w:pPr"))), first_rpr(proto_ref)
    proto_num_id = proto_list.find(qn("w:pPr")).find(qn("w:numPr")).find(qn("w:numId")).get(qn("w:val"))
    numbering = Numbering(d, proto_num_id)

    for p in body.iter(qn("w:p")):
        t = norm(text_of(p))
        if t in TEXT_REPLACEMENTS:
            set_text(p, TEXT_REPLACEMENTS[t])
            if TEXT_REPLACEMENTS[t] == "Kelvin Triansyah":
                ppr = p.find(qn("w:pPr"))
                if ppr is None:
                    ppr = OxmlElement("w:pPr")
                    p.insert(0, ppr)
                for old_jc in ppr.findall(qn("w:jc")):
                    ppr.remove(old_jc)
                jc = OxmlElement("w:jc")
                jc.set(qn("w:val"), "left")
                ppr.append(jc)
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
                        f"selama menyusun Proposal Tugas Akhir; dan")
        elif t.startswith("Semua teman dan berbagai pihak"):
            set_text(p, "rekan kerja di PT XYZ, semua teman, serta berbagai pihak yang telah membantu dan mendukung penulis dalam penyusunan Proposal Tugas Akhir ini.")
        elif t.startswith("Semoga hasil penulisan Proposal Tugas Akhir"):
            set_text(p, "Semoga hasil penulisan Proposal Tugas Akhir ini bermanfaat bagi pihak yang berkepentingan.")
            prev_el = p.getprevious()
            if prev_el is not None and tag(prev_el) == "p" and not text_of(prev_el).strip() and not pure_pagebreak(prev_el):
                body.remove(prev_el)
            # Sisakan satu baris kosong sebelum tabel tanda tangan agar blok penutup tidak terpotong ke halaman berikutnya.
            blanks = []
            cur = p.getnext()
            while cur is not None and tag(cur) == "p" and not text_of(cur).strip() and not pure_pagebreak(cur):
                blanks.append(cur)
                cur = cur.getnext()
            if cur is not None and tag(cur) == "tbl" and len(blanks) > 1:
                for b in blanks[1:]:
                    body.remove(b)
        elif "Denpasar," in t and "30 Mei 2024" in t:
            set_text(p, "Denpasar, Desember 2026")
            ppr = p.find(qn("w:pPr"))
            if ppr is None:
                ppr = OxmlElement("w:pPr")
                p.insert(0, ppr)
            for old_jc in ppr.findall(qn("w:jc")):
                ppr.remove(old_jc)
            jc = OxmlElement("w:jc")
            jc.set(qn("w:val"), "left")
            ppr.append(jc)

    def clear_after(anchor):
        nxt = anchor.getnext()
        doomed = []
        while not is_boundary(nxt):
            doomed.append(nxt)
            nxt = nxt.getnext()
        for e in doomed:
            body.remove(e)
        # Jika Heading1 berikutnya tidak didahului section break (Daftar Pustaka / Lampiran), pakai pageBreakBefore agar tidak meluber di akhir halaman.
        if nxt is not None and is_heading1(nxt) and not has_sect(nxt):
            ppr = nxt.find(qn("w:pPr"))
            if ppr is None:
                ppr = OxmlElement("w:pPr")
                nxt.insert(0, ppr)
            if ppr.find(qn("w:pageBreakBefore")) is None:
                ppr.append(OxmlElement("w:pageBreakBefore"))

    def remove_section_heading(heading_text, *, drop_trailing_sect=False):
        anchor = find_heading(heading_text)
        nxt = anchor.getnext()
        doomed = [anchor]
        while not is_boundary(nxt):
            doomed.append(nxt)
            nxt = nxt.getnext()
        if drop_trailing_sect and nxt is not None and tag(nxt) == "p" and has_sect(nxt):
            doomed.append(nxt)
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
        new, num_id, eq_idx, seen_h2, prev_kind = [], None, 0, False, None
        for block in parse_chapter(md):
            kind = block[0]
            if kind == "break":
                num_id = None
                continue
            if kind == "h2":
                if numbered_h2:
                    new.append(make_p(inline_runs(block[1], h_run_rpr, bold=False), h2_ppr))
                else:
                    # Setiap lampiran selain yang pertama dimulai di halaman baru tanpa style Heading2 agar tidak masuk Daftar Isi.
                    new.append(make_p(inline_runs(block[1], lamp_h2_rpr, bold=True), make_lamp_h2_ppr(seen_h2)))
                    seen_h2 = True
            elif kind == "h3":
                new.append(make_p(inline_runs(block[1], h_run_rpr, bold=False), h3_ppr))
            elif kind == "p":
                sb = 160 if prev_kind == "table" else None
                new.append(make_p(inline_runs(remap_cites(block[1], local_map), body_rpr), body_ppr(space_before=sb)))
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
                eq_cap = remap_cites(block[1], local_map) if block[1] else ""
                new.append(make_eq_block(block[2], f"Rumus {eq_prefix}.{eq_idx}", eq_cap, body_rpr))
            prev_kind = kind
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

    def insert_daftar_rumus():
        anchor = find_heading("DAFTAR GAMBAR")
        nxt = anchor.getnext()
        duplex_nodes = []
        while nxt is not None and not is_boundary(nxt):
            if style_of(nxt) != "TableofFigures":
                duplex_nodes.append(nxt)
            nxt = nxt.getnext()
        if nxt is None:
            return
        h_rumus = copy.deepcopy(anchor)
        set_text(h_rumus, "DAFTAR RUMUS")
        tof_rumus = make_p(make_field_runs('TOC \\h \\z \\f r \\l "1-1"', display="", rpr=body_rpr), style="TableofFigures")
        nxt.addprevious(h_rumus)
        nxt.addprevious(tof_rumus)
        for dn in duplex_nodes:
            nxt.addprevious(copy.deepcopy(dn))

    has_tables, has_figures, has_formulas = False, False, False
    for chap_idx, (heading_text, pattern) in enumerate(CHAPTERS, start=1):
        if chap_idx > max_chapter:
            remove_section_heading(heading_text, drop_trailing_sect=True)
            continue
        anchor = find_heading(heading_text)
        clear_after(anchor)
        files = sorted(PROPOSAL.glob(pattern))
        if not files:
            new = [make_p(inline_runs(f"[[BAB {heading_text} belum disusun. Tulis di docs/proposal/{pattern}]]", body_rpr))]
        else:
            md_text = files[0].read_text(encoding="utf-8")
            for b in parse_chapter(md_text):
                if b[0] == "table" and b[1].startswith("Tabel "):
                    has_tables = True
                elif b[0] == "img" and b[1].startswith("Gambar "):
                    has_figures = True
                elif b[0] == "eq" and b[1]:
                    has_formulas = True
            new = render_blocks(md_text, str(chap_idx), numbered_h2=True)
        insert_after(anchor, new)

    if has_formulas:
        insert_daftar_rumus()
    if not has_tables:
        remove_section_heading("DAFTAR TABEL")
    if not has_figures:
        remove_section_heading("DAFTAR GAMBAR")

    # Ganti page break manual tepat setelah Daftar Isi (SDT) dengan pageBreakBefore pada bagian berikutnya agar tidak tercipta halaman kosong tak berlabel.
    daftar_isi = find_heading("DAFTAR ISI")
    nxt_di = daftar_isi.getnext()
    while nxt_di is not None and not is_boundary(nxt_di):
        if pure_pagebreak(nxt_di):
            to_rm = nxt_di
            nxt_di = nxt_di.getnext()
            body.remove(to_rm)
            continue
        nxt_di = nxt_di.getnext()
    if nxt_di is not None and is_heading1(nxt_di) and not has_sect(nxt_di):
        ppr = nxt_di.find(qn("w:pPr"))
        if ppr is None:
            ppr = OxmlElement("w:pPr")
            nxt_di.insert(0, ppr)
        if ppr.find(qn("w:pageBreakBefore")) is None:
            ppr.append(OxmlElement("w:pageBreakBefore"))
    elif nxt_di is not None and has_sect(nxt_di) and not (has_tables or has_figures or has_formulas):
        # Daftar Isi Bab I muat satu halaman (v); beri label halaman kosong dupleks pada halaman vi sebelum section break Bab I.
        nxt_di.addprevious(_make_blank_duplex_p())

    if max_chapter >= len(CHAPTERS):
        lampiran = find_heading("LAMPIRAN")
        clear_after(lampiran)
        lampiran_md = PROPOSAL / "lampiran.md"
        if lampiran_md.is_file():
            insert_after(lampiran, render_blocks(lampiran_md.read_text(encoding="utf-8"), "L", numbered_h2=False))
    else:
        remove_section_heading("LAMPIRAN")

    pustaka = find_heading("DAFTAR PUSTAKA")
    clear_after(pustaka)
    cursor = pustaka
    for n, entry, _key in references:
        tab = OxmlElement("w:r")
        tab.append(OxmlElement("w:tab"))
        p = make_p([make_run(f"[{n}]", ref_rpr), tab] + inline_runs(entry, ref_rpr), ref_ppr)
        cursor.addnext(p)
        cursor = p

    cp = d.core_properties
    cp.author = "Kelvin Triansyah"
    cp.last_modified_by = "Kelvin Triansyah"
    cp.title = TITLE
    cp.subject = "Proposal Tugas Akhir S1 Sistem Informasi ITB STIKOM Bali"
    cp.comments = ""
    cp.keywords = ""
    cp.revision = 1
    cp.created = datetime.now(timezone.utc).replace(tzinfo=None)
    lp = cp._element.find("{http://schemas.openxmlformats.org/package/2006/metadata/core-properties}lastPrinted")
    if lp is not None:
        cp._element.remove(lp)

    settings = d.settings.element
    if settings.find(qn("w:updateFields")) is None:
        uf = OxmlElement("w:updateFields")
        uf.set(qn("w:val"), "true")
        settings.append(uf)

    d.save(str(target_out))
    print(f"saved {target_out} | max_chapter {max_chapter} | references {len(references)}")
    return target_out


BODY_CHAPTERS_ORDER = [
    "PENDAHULUAN",
    "TINJAUAN PUSTAKA",
    "METODE PENELITIAN",
    "JADWAL KERJA",
    "DAFTAR PUSTAKA",
    "LAMPIRAN",
]


def _make_blank_duplex_p():
    ppr = OxmlElement("w:pPr")
    ppr.append(OxmlElement("w:pageBreakBefore"))
    jc = OxmlElement("w:jc")
    jc.set(qn("w:val"), "center")
    ppr.append(jc)
    rpr = OxmlElement("w:rPr")
    rf = OxmlElement("w:rFonts")
    for attr in ("w:ascii", "w:hAnsi", "w:cs", "w:eastAsia"):
        rf.set(qn(attr), "Arial")
    rpr.append(rf)
    rpr.append(OxmlElement("w:i"))
    rpr.append(OxmlElement("w:iCs"))
    for sz_tag in ("w:sz", "w:szCs"):
        sz = OxmlElement(sz_tag)
        sz.set(qn("w:val"), "22")
        rpr.append(sz)
    return make_p([make_run("Halaman ini sengaja dikosongkan", rpr)], ppr)


def _run_word_com(docx_path: Path, *, update_tocs: bool = True) -> tuple[dict[str, int], dict[str, int]]:
    """Jalankan Word COM untuk memperbarui semua daftar dan mengembalikan (halaman cetak, halaman fisik) tiap Heading1."""
    ps_script = r"""
$Path = $env:PROPOSAL_DOCX_PATH
$UpdateTocs = [int]$env:PROPOSAL_UPDATE_TOCS
$word = $null
$doc = $null
try {
  $word = New-Object -ComObject Word.Application
  $word.Visible = $false
  $word.DisplayAlerts = 0
  $doc = $word.Documents.Open($Path)
  $doc.Repaginate()
  if ($UpdateTocs -eq 1) {
    foreach ($toc in $doc.TablesOfContents) { $toc.Update() }
    foreach ($tof in $doc.TablesOfFigures) { $tof.Update() }
    $doc.Fields.Update() | Out-Null
    $doc.Repaginate()
    foreach ($toc in $doc.TablesOfContents) { $toc.Update() }
    foreach ($tof in $doc.TablesOfFigures) { $tof.Update() }
    $doc.Save()
  }
  $pages = $doc.ComputeStatistics(2)
  Write-Output ("META|pages=$pages|tocs=$($doc.TablesOfContents.Count)|omaths=$($doc.OMaths.Count)")
  foreach ($p in $doc.Paragraphs) {
    if ($p.Style.NameLocal -eq "Heading 1") {
      $txt = [regex]::Replace($p.Range.Text, "\s+", " ").Trim()
      if ($txt -ne "") {
        $adj = $p.Range.Information(1)
        $abs = $p.Range.Information(3)
        Write-Output ("H1|$txt|$adj|$abs")
      }
    }
  }
} finally {
  if ($doc) { $doc.Close([ref]$false) | Out-Null }
  if ($word) { $word.Quit([ref]$false) | Out-Null }
}
"""
    env = dict(os.environ, PROPOSAL_DOCX_PATH=str(docx_path.resolve()), PROPOSAL_UPDATE_TOCS="1" if update_tocs else "0")
    proc = subprocess.run(
        ["powershell", "-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", ps_script],
        capture_output=True, text=True, encoding="utf-8", errors="replace", env=env,
    )
    if proc.returncode != 0:
        raise SystemExit(f"Word COM failed:\n{proc.stdout}\n{proc.stderr}")
    adj_map: dict[str, int] = {}
    abs_map: dict[str, int] = {}
    for line in proc.stdout.splitlines():
        line = line.strip()
        if line.startswith("META|"):
            print(f"word COM: {line[5:]}")
        elif line.startswith("H1|"):
            _, name, adj, absp = line.split("|", 3)
            adj_map[name] = int(adj)
            abs_map[name] = int(absp)
    return adj_map, abs_map


def _insert_duplex_blank_before(docx_path: Path, chapter_names: list[str]):
    """Sisipkan halaman kosong dupleks sebelum tiap bab yang mendarat pada halaman genap."""
    d = docx.Document(str(docx_path))
    body = d.element.body
    for cname in chapter_names:
        anchor = next((e for e in list(body.iterchildren()) if is_heading1(e) and text_of(e).strip() == cname), None)
        if anchor is None:
            continue
        prev = anchor.getprevious()
        if prev is not None and has_sect(prev):
            # pageBreakBefore menempatkan halaman kosong dupleks tepat pada halaman genap tanpa meluber, lalu sectPr memulai bab baru di halaman ganjil.
            prev.addprevious(_make_blank_duplex_p())
        else:
            # Heading1 (Daftar Pustaka / Lampiran) sudah memakai pageBreakBefore, sehingga cukup sisipkan satu paragraf dupleks sebelumnya.
            ppr = anchor.find(qn("w:pPr"))
            if ppr is None:
                ppr = OxmlElement("w:pPr")
                anchor.insert(0, ppr)
            if ppr.find(qn("w:pageBreakBefore")) is None:
                ppr.append(OxmlElement("w:pageBreakBefore"))
            anchor.addprevious(_make_blank_duplex_p())
    d.save(str(docx_path))


def finalize_word_duplex_and_tocs(docx_path: Path, *, max_chapter: int = 4):
    """Pastikan halaman daftar depan dan setiap bab isi mulai di halaman ganjil (dupleks) serta perbarui seluruh TOC via Word COM."""
    active_chapters = [ch for ch, _ in CHAPTERS[:max_chapter]] + ["DAFTAR PUSTAKA"]
    if max_chapter >= len(CHAPTERS):
        active_chapters.append("LAMPIRAN")
    pages, abs_pages = _run_word_com(docx_path, update_tocs=True)
    need_blank = []
    # Cek bagian pertama tepat setelah Daftar Isi (apabila Daftar Isi muat satu halaman v).
    after_di = next((h for h in ("DAFTAR TABEL", "DAFTAR GAMBAR", "DAFTAR RUMUS", "PENDAHULUAN") if h in abs_pages), None)
    if after_di and abs_pages[after_di] % 2 == 0:
        need_blank.append(after_di)
    # Panjang tiap bab isi menentukan apakah bab berikutnya jatuh pada halaman genap.
    starts = [pages.get(ch) for ch in active_chapters]
    if all(s is not None for s in starts):
        for i in range(len(active_chapters) - 1):
            chap_len = starts[i + 1] - starts[i]
            if chap_len % 2 == 1:
                need_blank.append(active_chapters[i + 1])
    if need_blank:
        print(f"duplex blank page inserted before: {', '.join(need_blank)}")
        _insert_duplex_blank_before(docx_path, need_blank)
        pages, abs_pages = _run_word_com(docx_path, update_tocs=True)
    summary = ", ".join(f"{ch}={pages.get(ch, '?')}" for ch in active_chapters)
    print(f"chapter pages: {summary}")


def cli():
    parser = argparse.ArgumentParser(description="Build docs/proposal/proposal-ta.docx and refresh Word TOCs.")
    parser.add_argument("--no-word", action="store_true", help="Lewati pembaruan Word COM (dupleks & TOC).")
    parser.add_argument("--max-chapter", type=int, default=4, choices=[1, 2, 3, 4],
                        help="Batas bab yang disertakan (1=Bab I, 2=Bab I-II, 3=Bab I-III, 4=lengkap + Lampiran).")
    parser.add_argument("--out", type=str, default=None, help="Path berkas .docx keluaran.")
    args = parser.parse_args()
    out_file = main(max_chapter=args.max_chapter, out_path=args.out)
    if not args.no_word and sys.platform == "win32":
        finalize_word_duplex_and_tocs(out_file, max_chapter=args.max_chapter)


if __name__ == "__main__":
    cli()
