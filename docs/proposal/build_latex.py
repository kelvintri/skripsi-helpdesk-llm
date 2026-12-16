"""Generate docs/latex/bab/*.tex from docs/proposal/bab-*.md and compile docs/latex/main.tex.

Usage: python docs/proposal/build_latex.py
Markers: [[teks]] -> \\kosong{teks}, {{nilai}} -> \\isian{nilai}, [n] -> \\cite{Key} using the
`[Key]` annotations in each chapter's "Daftar pustaka" section. Output PDF: docs/latex/proposal-ta.pdf.
"""
import re
import shutil
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from build_proposal_docx import CHAPTERS, PROPOSAL, ROOT, parse_chapter, references_from  # noqa: E402

LATEX = ROOT / "docs" / "latex"
BAB = LATEX / "bab"
TOKEN = re.compile(r"(\*\*.+?\*\*|\[\[.+?\]\]|\{\{.+?\}\}|\$[^$\n]+?\$|`[^`\n]+?`|\*[^*\s][^*]*?\*|\[\d+\])")
SPECIAL = {"\\": r"\textbackslash{}", "&": r"\&", "%": r"\%", "$": r"\$", "#": r"\#", "_": r"\_\allowbreak{}",
           "{": r"\{", "}": r"\}", "~": r"\textasciitilde{}", "^": r"\^{}"}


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


def _weighted_col_specs(headers, rows, usable):
    ncols = len(headers)
    has_no = headers[0].strip().lower() == "no"
    widths = []
    if has_no:
        widths.append(0.75)
        rem = usable - 0.75
        start = 1
    else:
        rem = usable
        start = 0
    weights = []
    for ci in range(start, ncols):
        avg = sum(len(r[ci]) for r in rows if ci < len(r)) / max(len(rows), 1)
        weights.append(max(avg, len(headers[ci])) ** 0.55)
    wsum = sum(weights) or 1.0
    for w in weights:
        widths.append(round(rem * w / wsum, 2))
    col_specs = []
    for ci, w in enumerate(widths):
        align = r"\centering" if (ci == 0 and has_no) else r"\raggedright"
        col_specs.append(rf">{{{align}\arraybackslash}}p{{{w:.2f}cm}}")
    return "|" + "|".join(col_specs) + "|"


def format_table_tex(caption, headers, rows, keys):
    cap_tex = inline(strip_table_prefix(caption), keys) if caption else ""
    ncols = len(headers)
    usable = 14.0 - 2 * ncols * 0.141 - 0.12
    if len(rows) > 4:
        # Multi-row table (e.g., State of the Art): longtable with repeating headers across pages.
        spec = _weighted_col_specs(headers, rows, usable)
        hdr_cells = " & ".join(rf"\centering\arraybackslash\textbf{{{inline(h, keys)}}}" for h in headers)
        out = [
            r"{\setstretch{1.15}\fontsize{9}{11}\selectfont",
            r"\setlength{\tabcolsep}{4pt}\renewcommand{\arraystretch}{1.25}",
            rf"\begin{{longtable}}{{{spec}}}",
        ]
        if cap_tex:
            out.append(rf"\caption{{{cap_tex}}}\\")
        out += [
            r"\hline",
            rf"\rowcolor{{gray!15}} {hdr_cells} \\",
            r"\hline",
            r"\endfirsthead",
            rf"\multicolumn{{{ncols}}}{{c}}{{\bfseries Tabel \thetable{{}} (Lanjutan)}}\\[4pt]",
            r"\hline",
            rf"\rowcolor{{gray!15}} {hdr_cells} \\",
            r"\hline",
            r"\endhead",
            r"\hline",
            r"\endfoot",
        ]
        for row in rows:
            cells = " & ".join(inline(c, keys) for c in row)
            out.append(rf"{cells} \\ \hline")
        out += [r"\end{longtable}}", ""]
        return out

    has_no = headers[0].strip().lower() == "no"
    is_compact_matrix = (not has_no) and all(len(c) <= 28 for r in rows for c in r)
    if is_compact_matrix:
        # Compact matrix table (e.g., ITIL priority matrix): centered tabularx inside table float.
        col_specs = [r">{\bfseries\raggedright\arraybackslash}X"] + [r">{\centering\arraybackslash}X"] * (ncols - 1)
        spec = "|" + "|".join(col_specs) + "|"
        hdr_cells = " & ".join(rf"\multicolumn{{1}}{{|c|}}{{\textbf{{{inline(h, keys)}}}}}" for h in headers)
        out = [r"\begin{table}[htbp]", r"  \centering"]
        if cap_tex:
            out.append(rf"  \caption{{{cap_tex}}}")
        out += [
            r"  {\setstretch{1.2}\fontsize{10}{12}\selectfont",
            r"  \renewcommand{\arraystretch}{1.3}",
            rf"  \begin{{tabularx}}{{\textwidth}}{{{spec}}}",
            r"    \hline",
            rf"    \rowcolor{{gray!15}} {hdr_cells} \\",
            r"    \hline",
        ]
        for row in rows:
            cells = " & ".join(inline(c, keys) for c in row)
            out.append(rf"    {cells} \\ \hline")
        out += [r"  \end{tabularx}}", r"\end{table}", ""]
        return out

    # Compact descriptive table (<= 4 rows with prose cells): weighted columns inside table float.
    spec = _weighted_col_specs(headers, rows, usable)
    hdr_cells = " & ".join(rf"\centering\arraybackslash\textbf{{{inline(h, keys)}}}" for h in headers)
    out = [r"\begin{table}[htbp]", r"  \centering"]
    if cap_tex:
        out.append(rf"  \caption{{{cap_tex}}}")
    out += [
        r"  {\setstretch{1.15}\fontsize{9}{11}\selectfont",
        r"  \setlength{\tabcolsep}{4pt}\renewcommand{\arraystretch}{1.25}",
        rf"  \begin{{tabular}}{{{spec}}}",
        r"    \hline",
        rf"    \rowcolor{{gray!15}} {hdr_cells} \\",
        r"    \hline",
    ]
    for row in rows:
        cells = " & ".join(inline(c, keys) for c in row)
        out.append(rf"    {cells} \\ \hline")
    out += [r"  \end{tabular}}", r"\end{table}", ""]
    return out


def chapter_tex(title, md):
    keys = {n: key for n, _entry, key in references_from(md) if key}
    lines, depth = [rf"\chapter{{{title}}}", ""], -1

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
            lines += [rf"\section{{{inline(block[1], keys)}}}", ""]
        elif kind == "h3":
            lines += [rf"\subsection{{{inline(block[1], keys)}}}", ""]
        elif kind == "p":
            lines += [inline(block[1], keys), ""]
        elif kind == "sist":
            lines += [rf"\sistematika{{{escape(block[1])}}}{{{inline(block[2], keys)}}}", ""]
        elif kind == "table":
            lines += format_table_tex(block[1], block[2], block[3], keys)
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
            lines += [r"\begin{equation}", f"  {block[1]}", r"\end{equation}", ""]
    close_to(-1)
    return "\n".join(lines) + "\n"


def run_step(cmd, label):
    run = subprocess.run(cmd, cwd=LATEX, capture_output=True, text=True, encoding="utf-8", errors="replace")
    if run.returncode != 0:
        detail = (run.stdout + "\n" + run.stderr).strip()[-4000:]
        raise SystemExit(f"{label} failed (exit {run.returncode}):\n{detail}")
    return run


def main():
    BAB.mkdir(parents=True, exist_ok=True)
    build = LATEX / "build"
    build.mkdir(parents=True, exist_ok=True)
    for i, (title, pattern) in enumerate(CHAPTERS, start=1):
        files = sorted(PROPOSAL.glob(pattern))
        heading = title.upper()
        if files:
            tex = chapter_tex(heading, files[0].read_text(encoding="utf-8"))
        else:
            tex = rf"\chapter{{{heading}}}" + "\n\n" + rf"\kosong{{Bab ini belum disusun. Tulis di docs/proposal/{escape(pattern)}.}}" + "\n"
        (BAB / f"bab{i}.tex").write_text(tex, encoding="utf-8")
    xe = ["xelatex", "-interaction=nonstopmode", "-halt-on-error", "-output-directory=build",
          "-jobname=proposal-ta", "main.tex"]
    run_step(xe, "xelatex pass 1")
    run_step(["biber", "build/proposal-ta"], "biber")
    run_step(xe, "xelatex pass 2")
    run_step(xe, "xelatex pass 3")
    shutil.copy(build / "proposal-ta.pdf", LATEX / "proposal-ta.pdf")
    text = (build / "proposal-ta.log").read_text(encoding="utf-8", errors="replace")
    blg = (build / "proposal-ta.blg").read_text(encoding="utf-8", errors="replace") if (build / "proposal-ta.blg").exists() else ""
    warnings = [w for w in re.findall(r"^(?:LaTeX(?:\s+\w+)?|Class \w+|Package \w+) Warning:.*$", text, re.M) if "Overfull" not in w]
    bib_warns = re.findall(r"^.*(?:WARN|ERROR) - .*$", blg, re.M)
    overfull = len(re.findall(r"^Overfull \\hbox", text, re.M))
    print(f"ok: {LATEX / 'proposal-ta.pdf'} | warnings {len(warnings)} | biber {len(bib_warns)} | overfull hbox {overfull}")
    for w in warnings[:15]:
        print("  ", w)
    for w in bib_warns[:15]:
        print("  [biber]", w)


if __name__ == "__main__":
    main()
