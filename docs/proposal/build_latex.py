"""Generate docs/latex/bab/*.tex from docs/proposal/bab-*.md and compile docs/latex/main.tex.

Usage: python docs/proposal/build_latex.py
Markers: [[teks]] -> \\kosong{teks}, {{nilai}} -> \\isian{nilai}, [n] -> \\cite{Key} using the
`[Key]` annotations in each chapter's "Daftar pustaka" section. Output PDF: docs/latex/proposal-ta.pdf.
"""
import argparse
import re
import shutil
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from build_proposal_docx import (  # noqa: E402
    CHAPTERS,
    PROPOSAL,
    ROOT,
    GanttTable,
    is_likert_table,
    parse_chapter,
    parse_gantt_table,
    references_from,
)

LATEX = ROOT / "docs" / "latex"
BAB = LATEX / "bab"
TOKEN = re.compile(r"(\*\*.+?\*\*(?!\*)|\[\[.+?\]\]|\{\{.+?\}\}|\$[^$\n]+?\$|`[^`\n]+?`|\*[^*\s][^*]*?\*|\[\d+\])")
SPECIAL = {"\\": r"\textbackslash{}", "&": r"\&", "%": r"\%", "$": r"\$", "#": r"\#", "_": r"\_\allowbreak{}",
           "/": r"/\allowbreak{}", "{": r"\{", "}": r"\}", "~": r"\textasciitilde{}", "^": r"\^{}"}


def escape(text, qstate=None):
    out = "".join(SPECIAL.get(c, c) for c in text)
    if '"' not in out:
        return out
    if qstate is None:
        qstate = [False]
    res = []
    for ch in out:
        if ch == '"':
            res.append("''" if qstate[0] else "``")
            qstate[0] = not qstate[0]
        else:
            res.append(ch)
    return "".join(res)


def inline(text, keys, qstate=None):
    if qstate is None:
        qstate = [False]
    out = []
    for part in TOKEN.split(text):
        if not part:
            continue
        if part.startswith("**") and part.endswith("**"):
            out.append(r"\textbf{" + inline(part[2:-2], keys, qstate) + "}")
        elif part.startswith("[[") and part.endswith("]]"):
            out.append(r"\kosong{" + inline(part[2:-2], keys, qstate) + "}")
        elif part.startswith("{{") and part.endswith("}}"):
            out.append(r"\isian{" + escape(part[2:-2], qstate) + "}")
        elif part.startswith("$") and part.endswith("$") and len(part) > 2:
            out.append(part)
        elif part.startswith("`") and part.endswith("`") and len(part) > 2:
            out.append(r"\texttt{" + escape(part[1:-1], qstate) + "}")
        elif re.fullmatch(r"\[\d+\]", part):
            n = part[1:-1]
            if n not in keys:
                raise SystemExit(f"citation [{n}] has no `[Key]` in Daftar pustaka")
            out.append(r"\cite{" + keys[n] + "}")
        elif part.startswith("*") and part.endswith("*") and len(part) > 2:
            out.append(r"\emph{" + inline(part[1:-1], keys, qstate) + "}")
        else:
            out.append(escape(part, qstate))
    return "".join(out)


def strip_table_prefix(caption):
    return re.sub(r"^Tabel\s+\d+\.\d+\s+", "", caption.strip())


def strip_figure_prefix(caption):
    return re.sub(r"^Gambar\s+\d+\.\d+\s+", "", caption.strip())


def strip_formula_prefix(caption):
    return re.sub(r"^Rumus\s+\d+\.\d+\s+", "", caption.strip())


def _weighted_col_specs(headers, rows, usable):
    ncols = len(headers)
    if is_likert_table(headers):
        no_w, likert_w = 0.75, 0.65
        stmt_w = round(usable - no_w - 5 * likert_w, 2)
        widths = [no_w, stmt_w] + [likert_w] * 5
        return "|" + "|".join(
            rf">{{{r'\raggedright' if ci == 1 else r'\centering'}\arraybackslash}}p{{{w:.2f}cm}}"
            for ci, w in enumerate(widths)
        ) + "|"

    has_no = headers[0].strip().lower() == "no"
    # Proporsi kolom khusus mengikuti penyesuaian tata letak Word agar pembacaan tabel padat tetap lapang.
    h_low = [h.strip().lower() for h in headers]
    if ncols == 4 and has_no and h_low[1] == "peneliti dan tahun":
        ratios = [500, 1400, 2158, 3880]
        rsum = sum(ratios)
        widths = [round(usable * r / rsum, 2) for r in ratios]
        col_specs = [
            rf">{{{r'\centering' if ci == 0 else r'\raggedright'}\arraybackslash\hspace{{0pt}}}}p{{{w:.2f}cm}}"
            for ci, w in enumerate(widths)
        ]
        return "|" + "|".join(col_specs) + "|"
    if ncols == 6 and h_low[0] == "kode" and "modul" in h_low[1]:
        ratios = [752, 1598, 1953, 2059, 788, 788]
        rsum = sum(ratios)
        widths = [round(usable * r / rsum, 2) for r in ratios]
        col_specs = [
            rf">{{{r'\centering' if ci == 0 else r'\raggedright'}\arraybackslash\hspace{{0pt}}}}p{{{w:.2f}cm}}"
            for ci, w in enumerate(widths)
        ]
        return "|" + "|".join(col_specs) + "|"
    if ncols == 6 and has_no and h_low[1] == "peran pengguna":
        ratios = [482, 1535, 2189, 1932, 847, 953]
        rsum = sum(ratios)
        widths = [round(usable * r / rsum, 2) for r in ratios]
        col_specs = [
            rf">{{{r'\centering' if ci == 0 else r'\raggedright'}\arraybackslash\hspace{{0pt}}}}p{{{w:.2f}cm}}"
            for ci, w in enumerate(widths)
        ]
        return "|" + "|".join(col_specs) + "|"

    widths = [0.75] if has_no else []
    rem = usable - 0.75 if has_no else usable
    start = 1 if has_no else 0
    weights = [
        max(sum(len(r[ci]) for r in rows if ci < len(r)) / max(len(rows), 1), len(headers[ci]), 8) ** 0.55
        for ci in range(start, ncols)
    ]
    wsum = sum(weights) or 1.0
    col_w = [rem * w / wsum for w in weights]
    # Lantai 1,20 cm pada tabel non-No mencegah kode seperti BB-01 dan kolom isian kosong menjadi terlalu sempit.
    if not has_no and 1.20 * len(col_w) <= rem * 0.75:
        col_w = [max(1.20, w) for w in col_w]
        scale = rem / sum(col_w)
        col_w = [w * scale for w in col_w]
    widths.extend(round(w, 2) for w in col_w)
    col_specs = [
        rf">{{{r'\centering' if (ci == 0 and has_no) else r'\raggedright'}\arraybackslash\hspace{{0pt}}}}p{{{w:.2f}cm}}"
        for ci, w in enumerate(widths)
    ]
    return "|" + "|".join(col_specs) + "|"


def format_gantt_table_tex(caption, gantt: GanttTable, keys, unnumbered=False):
    total_weeks = sum(len(weeks) for _, weeks in gantt.months)
    total_cols = 2 + total_weeks
    # Cadangan 0,11 cm menjaga lebar total tabel (termasuk tabcolsep dan garis) tetap <= 13,90 cm di dalam textwidth 14 cm.
    overhead = 2 * total_cols * 0.053 + (total_cols + 1) * 0.014 + 0.11
    no_w = 0.60
    week_w = 0.48 if total_weeks <= 12 else 0.42
    keg_w = round(14.0 - overhead - no_w - total_weeks * week_w, 2)
    spec = (
        rf"|> {{\centering\arraybackslash}}p{{{no_w:.2f}cm}}"
        rf"|> {{\raggedright\arraybackslash}}p{{{keg_w:.2f}cm}}|"
        + "|".join([rf">{{\centering\arraybackslash}}p{{{week_w:.2f}cm}}"] * total_weeks)
        + "|"
    ).replace("|> ", "|>")

    cap_tex = inline(strip_table_prefix(caption), keys) if caption else ""
    cap_cmd = r"\caption*" if unnumbered else r"\caption"
    year_hdrs = " & ".join(
        rf"\multicolumn{{{span}}}{{c|}}{{\cellcolor{{gray!15}}\textbf{{{escape(yr)}}}}}"
        for yr, span in gantt.year_spans
    )
    row1 = rf"    \cellcolor{{gray!15}} & \cellcolor{{gray!15}} & {year_hdrs} \\ \cline{{3-{total_cols}}}"
    month_hdrs = " & ".join(
        rf"\multicolumn{{{len(weeks)}}}{{c|}}{{\cellcolor{{gray!15}}\textbf{{{escape(mname)}}}}}"
        for mname, weeks in gantt.months
    )
    row2 = rf"    \cellcolor{{gray!15}} & \cellcolor{{gray!15}} & {month_hdrs} \\ \cline{{3-{total_cols}}}"
    week_hdrs = " & ".join(rf"\cellcolor{{gray!15}}\textbf{{{escape(wk)}}}" for _, weeks in gantt.months for wk in weeks)
    # Teks multirow ditempatkan di baris ke-3 dengan span -3 agar tidak tertutup shading colortbl baris atasnya.
    row3 = (
        rf"    \cellcolor{{gray!15}}\multirow{{-3}}{{*}}{{\textbf{{No}}}} & "
        rf"\cellcolor{{gray!15}}\centering\arraybackslash\multirow{{-3}}{{*}}{{\textbf{{Kegiatan}}}} & "
        rf"{week_hdrs} \\ \hline"
    )

    out = [r"\begin{table}[htbp]", r"  \centering"]
    if cap_tex:
        out.append(rf"  {cap_cmd}{{{cap_tex}}}")
    out += [
        r"  {\setstretch{1.1}\fontsize{8}{10}\selectfont",
        r"  \setlength{\tabcolsep}{1.5pt}\renewcommand{\arraystretch}{1.3}",
        rf"  \begin{{tabular}}{{{spec}}}",
        r"    \hline",
        row1,
        row2,
        row3,
    ]
    for no_val, keg_val, active_flags in gantt.rows:
        wk_cells = " & ".join(r"\cellcolor{cyan!45}" if act else "" for act in active_flags)
        out.append(rf"    {inline(no_val, keys)} & {inline(keg_val, keys)} & {wk_cells} \\ \hline")
    out += [r"  \end{tabular}}", r"\end{table}", ""]
    return out


def format_table_tex(caption, headers, rows, keys, unnumbered=False):
    gantt = parse_gantt_table(headers, rows)
    if gantt is not None:
        return format_gantt_table_tex(caption, gantt, keys, unnumbered=unnumbered)

    cap_tex = inline(strip_table_prefix(caption), keys) if caption else ""
    cap_cmd = r"\caption*" if unnumbered else r"\caption"
    ncols = len(headers)
    usable = 14.0 - 2 * ncols * 0.141 - 0.12

    def row_tex(r):
        return " & ".join(inline(r[ci] if ci < len(r) else "", keys) for ci in range(ncols))

    if len(rows) > 4:
        # Tabel multibaris memakai longtable agar header berulang di tiap halaman.
        spec = _weighted_col_specs(headers, rows, usable)
        hdr_cells = " & ".join(rf"\centering\arraybackslash\textbf{{{inline(h, keys)}}}" for h in headers)
        cont_lbl = r"\bfseries (Lanjutan)" if unnumbered else r"\bfseries Tabel \thetable{} (Lanjutan)"
        out = [
            r"{\setstretch{1.15}\fontsize{9}{11}\selectfont",
            r"\setlength{\tabcolsep}{4pt}\renewcommand{\arraystretch}{1.25}",
            rf"\begin{{longtable}}{{{spec}}}",
        ]
        if cap_tex:
            out.append(rf"{cap_cmd}{{{cap_tex}}}\\")
        out += [
            r"\hline",
            rf"\rowcolor{{gray!15}} {hdr_cells} \\",
            r"\hline",
            r"\endfirsthead",
            rf"\multicolumn{{{ncols}}}{{c}}{{{cont_lbl}}}\\[4pt]",
            r"\hline",
            rf"\rowcolor{{gray!15}} {hdr_cells} \\",
            r"\hline",
            r"\endhead",
            r"\hline",
            r"\endfoot",
        ]
        for row in rows:
            out.append(rf"{row_tex(row)} \\ \hline")
        out += [r"\end{longtable}}", ""]
        return out

    has_no = headers[0].strip().lower() == "no"
    is_compact_matrix = (not has_no) and all(len(c) <= 28 for r in rows for c in r)
    if is_compact_matrix:
        # Tabel matriks ringkas memakai tabularx terpusat di dalam float table.
        col_specs = [r">{\bfseries\raggedright\arraybackslash}X"] + [r">{\centering\arraybackslash}X"] * (ncols - 1)
        spec = "|" + "|".join(col_specs) + "|"
        hdr_cells = " & ".join(rf"\multicolumn{{1}}{{|c|}}{{\textbf{{{inline(h, keys)}}}}}" for h in headers)
        out = [r"\begin{table}[htbp]", r"  \centering"]
        if cap_tex:
            out.append(rf"  {cap_cmd}{{{cap_tex}}}")
        out += [
            r"  {\setstretch{1.2}\fontsize{10}{12}\selectfont",
            r"  \renewcommand{\arraystretch}{1.3}",
            rf"  \begin{{tabularx}}{{\textwidth}}{{{spec}}}",
            r"    \hline",
            rf"    \rowcolor{{gray!15}} {hdr_cells} \\",
            r"    \hline",
        ]
        for row in rows:
            out.append(rf"    {row_tex(row)} \\ \hline")
        out += [r"  \end{tabularx}}", r"\end{table}", ""]
        return out

    # Tabel deskriptif ringkas (<= 4 baris dengan isi kalimat) memakai lebar kolom berbobot.
    spec = _weighted_col_specs(headers, rows, usable)
    hdr_cells = " & ".join(rf"\centering\arraybackslash\textbf{{{inline(h, keys)}}}" for h in headers)
    out = [r"\begin{table}[htbp]", r"  \centering"]
    if cap_tex:
        out.append(rf"  {cap_cmd}{{{cap_tex}}}")
    out += [
        r"  {\setstretch{1.15}\fontsize{9}{11}\selectfont",
        r"  \setlength{\tabcolsep}{4pt}\renewcommand{\arraystretch}{1.25}",
        rf"  \begin{{tabular}}{{{spec}}}",
        r"    \hline",
        rf"    \rowcolor{{gray!15}} {hdr_cells} \\",
        r"    \hline",
    ]
    for row in rows:
        out.append(rf"    {row_tex(row)} \\ \hline")
    out += [r"  \end{tabular}}", r"\end{table}", ""]
    return out


def _render_blocks_tex(md, *, chapter_title=None, numbered=True):
    keys = {n: key for n, _entry, key in references_from(md) if key}
    lines = [rf"\chapter{{{chapter_title}}}", ""] if chapter_title is not None else []
    depth, seen_h2 = -1, False

    def close_to(level):
        nonlocal depth
        while depth > level:
            lines.append("  " * depth + r"\end{enumerate}")
            depth -= 1

    for block in parse_chapter(md):
        kind = block[0]
        if kind == "li":
            level, text = block[1], block[2]
            close_to(level)
            while depth < level:
                depth += 1
                lines.append("  " * depth + r"\begin{enumerate}")
            lines.append("  " * (depth + 1) + r"\item " + inline(text, keys))
            continue
        close_to(-1)
        if kind == "break":
            lines.append("")
        elif kind == "h2":
            if not numbered:
                if seen_h2:
                    lines += [r"\clearpage", ""]
                seen_h2 = True
                lines += [rf"\section*{{{inline(block[1], keys)}}}", ""]
            else:
                lines += [rf"\section{{{inline(block[1], keys)}}}", ""]
        elif kind == "h3":
            cmd = r"\subsection" if numbered else r"\subsection*"
            lines += [rf"{cmd}{{{inline(block[1], keys)}}}", ""]
        elif kind == "p":
            lines += [inline(block[1], keys), ""]
        elif kind == "sist":
            lines += [rf"\sistematika{{{escape(block[1])}}}{{{inline(block[2], keys)}}}", ""]
        elif kind == "table":
            lines += format_table_tex(block[1], block[2], block[3], keys, unnumbered=not numbered)
        elif kind == "img":
            cap_tex = inline(strip_figure_prefix(block[1]), keys) if block[1] else ""
            path_tex = block[2].replace("\\", "/")
            lines += [
                r"\begin{figure}[htbp]",
                r"  \centering",
                rf"  \includegraphics[width=0.95\textwidth]{{{path_tex}}}",
            ]
            if cap_tex:
                lines.append(rf"  \caption{{{cap_tex}}}")
            lines += [r"\end{figure}", ""]
        elif kind == "eq":
            if lines and lines[-1] == "":
                lines.pop()
            eq_cap, eq_math = block[1], block[2]
            eq_lines = [r"\begin{equation}", f"  {eq_math}"]
            if eq_cap:
                eq_lines.append(rf"  \daftarrumus{{{inline(strip_formula_prefix(eq_cap), keys)}}}")
            eq_lines += [r"\end{equation}", ""]
            lines += eq_lines
    close_to(-1)
    return "\n".join(lines) + "\n"


def chapter_tex(title, md):
    return _render_blocks_tex(md, chapter_title=title, numbered=True)


def lampiran_tex(md):
    return _render_blocks_tex(md, chapter_title=None, numbered=False)


def run_step(cmd, label):
    run = subprocess.run(cmd, cwd=LATEX, capture_output=True, text=True, encoding="utf-8", errors="replace")
    if run.returncode != 0:
        detail = (run.stdout + "\n" + run.stderr).strip()[-4000:]
        raise SystemExit(f"{label} failed (exit {run.returncode}):\n{detail}")
    return run


def main():
    parser = argparse.ArgumentParser(description="Generate docs/latex/bab/*.tex and optionally compile proposal-ta.pdf.")
    parser.add_argument("--tex-only", action="store_true", help="Hanya bangkitkan berkas .tex tanpa menjalankan xelatex/biber.")
    parser.add_argument("--max-chapter", type=int, default=4, choices=[1, 2, 3, 4],
                        help="Batas bab yang dikompilasi (1=Bab I, 2=Bab I-II, 3=Bab I-III, 4=lengkap + Lampiran).")
    parser.add_argument("--out", type=str, default=None, help="Path berkas .pdf keluaran.")
    args = parser.parse_args()

    BAB.mkdir(parents=True, exist_ok=True)
    chap_meta = []
    for i, (title, pattern) in enumerate(CHAPTERS, start=1):
        files = sorted(PROPOSAL.glob(pattern))
        heading = title.upper()
        has_t = has_f = has_eq = False
        if files:
            md_text = files[0].read_text(encoding="utf-8")
            for b in parse_chapter(md_text):
                if b[0] == "table" and b[1].startswith("Tabel "):
                    has_t = True
                elif b[0] == "img" and b[1].startswith("Gambar "):
                    has_f = True
                elif b[0] == "eq" and b[1]:
                    has_eq = True
            tex = chapter_tex(heading, md_text)
        else:
            tex = rf"\chapter{{{heading}}}" + "\n\n" + rf"\kosong{{Bab ini belum disusun. Tulis di docs/proposal/{escape(pattern)}.}}" + "\n"
        (BAB / f"bab{i}.tex").write_text(tex, encoding="utf-8", newline="\n")
        chap_meta.append((has_t, has_f, has_eq))

    lampiran_md = PROPOSAL / "lampiran.md"
    if lampiran_md.is_file():
        ltex = lampiran_tex(lampiran_md.read_text(encoding="utf-8"))
    else:
        ltex = r"\kosong{Lampiran belum disusun. Tulis di docs/proposal/lampiran.md.}" + "\n"
    (BAB / "lampiran.tex").write_text(ltex, encoding="utf-8", newline="\n")

    if args.tex_only:
        print(f"ok: generated bab1..bab4 and lampiran tex in {BAB}")
        return

    build = LATEX / "build"
    build.mkdir(parents=True, exist_ok=True)
    if args.max_chapter == len(CHAPTERS):
        tex_entry = "main.tex"
        jobname = "proposal-ta"
        out_pdf = Path(args.out) if args.out else (LATEX / "proposal-ta.pdf")
    else:
        jobname = f"proposal-ta-bab{'-'.join(str(i) for i in range(1, args.max_chapter + 1))}"
        out_pdf = Path(args.out) if args.out else (PROPOSAL / "bimbingan" / f"{jobname}.pdf")
        inc = chap_meta[:args.max_chapter]
        has_t = any(x[0] for x in inc)
        has_f = any(x[1] for x in inc)
        has_eq = any(x[2] for x in inc)
        base_main = (LATEX / "main.tex").read_text(encoding="utf-8")
        preamble = base_main.split(r"\begin{document}", 1)[0]
        body_lines = [
            r"\begin{document}", "",
            r"\buatsampul",
            r"\pagenumbering{roman}",
            r"\buatpersetujuan",
            r"\input{front/kata-pengantar}",
            r"\buatdaftarisi",
        ]
        if has_t:
            body_lines.append(r"\buatdaftartabel")
        if has_f:
            body_lines.append(r"\buatdaftargambar")
        if has_eq:
            body_lines.append(r"\buatdaftarrumus")
        body_lines += ["", r"\mulaiisi"]
        for i in range(1, args.max_chapter + 1):
            body_lines.append(rf"\input{{bab/bab{i}}}")
        body_lines += ["", r"\buatdaftarpustaka", "", r"\cleardoublepage", r"\end{document}", ""]
        wrapper = build / f"{jobname}.tex"
        wrapper.write_text(preamble + "\n".join(body_lines), encoding="utf-8", newline="\n")
        tex_entry = f"build/{jobname}.tex"

    out_pdf.parent.mkdir(parents=True, exist_ok=True)
    xe = ["xelatex", "-interaction=nonstopmode", "-halt-on-error", "-output-directory=build",
          f"-jobname={jobname}", tex_entry]
    run_step(xe, "xelatex pass 1")
    run_step(["biber", f"build/{jobname}"], "biber")
    run_step(xe, "xelatex pass 2")
    run_step(xe, "xelatex pass 3")
    shutil.copy(build / f"{jobname}.pdf", out_pdf)
    text = (build / f"{jobname}.log").read_text(encoding="utf-8", errors="replace")
    blg = (build / f"{jobname}.blg").read_text(encoding="utf-8", errors="replace") if (build / f"{jobname}.blg").exists() else ""
    warnings = [w for w in re.findall(r"^(?:LaTeX(?:\s+\w+)?|Class \w+|Package \w+) Warning:.*$", text, re.M) if "Overfull" not in w]
    bib_warns = re.findall(r"^.*(?:WARN|ERROR) - .*$", blg, re.M)
    overfull = len(re.findall(r"^Overfull \\hbox", text, re.M))
    print(f"ok: {out_pdf} | warnings {len(warnings)} | biber {len(bib_warns)} | overfull hbox {overfull}")
    for w in warnings[:15]:
        print("  ", w)
    for w in bib_warns[:15]:
        print("  [biber]", w)


if __name__ == "__main__":
    main()
