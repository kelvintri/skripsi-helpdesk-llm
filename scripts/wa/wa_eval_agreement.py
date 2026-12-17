#!/usr/bin/env python3
"""Evaluate inter-rater agreement between Pakar 1 and Pakar 2, generate focused
consensus workbook for disagreed rows, and finalize ground_truth_200.csv.

Aligns with Proposal Bab II (Persamaan 2.1-2.3, Tabel 2.2) and Bab III
(Persamaan 3.1, Tabel 3.2, 3.3, 3.6):
- Kategori (nominal, 5 classes): Accuracy, Macro-F1, Cohen's Kappa, Confusion Matrix
- Dampak & Urgensi (ordinal, 3 levels): Accuracy, Macro-F1, Cohen's Kappa, QWK, Confusion Matrix
- Prioritas ITIL 4 (ordinal, 4 levels P4 < P3 < P2 < P1): Accuracy, Macro-F1, Cohen's Kappa, QWK, Confusion Matrix
"""

from __future__ import annotations

import argparse
import csv
import dataclasses
import json
import sys
from collections import Counter
from pathlib import Path
from typing import Optional

import openpyxl
from openpyxl.formatting.rule import CellIsRule
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.worksheet.datavalidation import DataValidation

from wa_build_sheets import (
    DEFAULT_WORK_DIR,
    ITIL_MATRIX_ROWS,
    RUBRIK_DAMPAK_URGENSI,
    RUBRIK_KATEGORI,
    compute_itil_priority,
)

KATEGORI_LABELS = ("software", "hardware", "jaringan", "akun", "printer")
ORDINAL_DU_LABELS = ("Rendah", "Sedang", "Tinggi")
ORDINAL_PRIO_LABELS = ("P4", "P3", "P2", "P1")


@dataclasses.dataclass(frozen=True)
class ExpertLabelRow:
    id_tiket: str
    pesan_laporan: str
    kategori: str
    dampak: str
    urgensi: str
    prioritas: str
    catatan: str


@dataclasses.dataclass(frozen=True)
class ConsensusRow:
    id_tiket: str
    kategori: str
    dampak: str
    urgensi: str
    prioritas: str
    alasan_konsensus: str


def excel_itil_formula_cols(row: int, dampak_col: str, urgensi_col: str) -> str:
    d = f"{dampak_col}{row}"
    u = f"{urgensi_col}{row}"
    return (
        f'=IF(OR({d}="",{u}=""),"",'
        f'IF(AND({d}="Tinggi",{u}="Tinggi"),"P1",'
        f'IF(OR(AND({d}="Tinggi",{u}="Sedang"),AND({d}="Sedang",{u}="Tinggi")),"P2",'
        f'IF(OR(AND({d}="Tinggi",{u}="Rendah"),AND({d}="Sedang",{u}="Sedang"),'
        f'AND({d}="Rendah",{u}="Tinggi")),"P3","P4"))))'
    )


def load_expert_workbook(path: Path) -> tuple[str, dict[str, ExpertLabelRow]]:
    """Load and validate a filled expert labeling workbook (Pelabelan sheet)."""
    if not path.exists():
        raise FileNotFoundError(f"Berkas pakar tidak ditemukan: {path}")

    wb = openpyxl.load_workbook(path, data_only=False)
    if "Pelabelan" not in wb.sheetnames:
        raise ValueError(f"Sheet 'Pelabelan' tidak ditemukan pada {path}")
    ws = wb["Pelabelan"]
    expert_label = str(ws["J1"].value or path.stem).strip()

    rows: dict[str, ExpertLabelRow] = {}
    errors: list[str] = []

    for r in range(2, ws.max_row + 1):
        raw_id = ws.cell(r, 1).value
        if raw_id is None or not str(raw_id).strip():
            continue
        tid = str(raw_id).strip()
        pesan = str(ws.cell(r, 2).value or "").strip()
        kat = str(ws.cell(r, 3).value or "").strip()
        dmp = str(ws.cell(r, 4).value or "").strip()
        urg = str(ws.cell(r, 5).value or "").strip()
        catatan = str(ws.cell(r, 7).value or "").strip()

        if tid in rows:
            errors.append(f"{tid}: id_tiket duplikat di baris {r}")
            continue
        if kat not in KATEGORI_LABELS:
            errors.append(f"{tid}: kategori tidak valid ({kat!r})")
        if dmp not in ORDINAL_DU_LABELS:
            errors.append(f"{tid}: dampak tidak valid ({dmp!r})")
        if urg not in ORDINAL_DU_LABELS:
            errors.append(f"{tid}: urgensi tidak valid ({urg!r})")
        if errors and errors[-1].startswith(f"{tid}:"):
            continue

        prio = compute_itil_priority(dmp, urg)
        rows[tid] = ExpertLabelRow(
            id_tiket=tid,
            pesan_laporan=pesan,
            kategori=kat,
            dampak=dmp,
            urgensi=urg,
            prioritas=prio,
            catatan=catatan,
        )

    if errors:
        preview = "\n  - ".join(errors[:15])
        suffix = f"\n  ... dan {len(errors) - 15} galat lainnya" if len(errors) > 15 else ""
        raise ValueError(f"Validasi gagal pada {path.name}:\n  - {preview}{suffix}")
    if not rows:
        raise ValueError(f"Tidak ada baris pelabelan yang terbaca pada {path.name}")
    return expert_label, rows


def validate_aligned_experts(
    p1: dict[str, ExpertLabelRow],
    p2: dict[str, ExpertLabelRow],
) -> list[str]:
    """Ensure both expert sheets cover identical ticket IDs and messages."""
    ids1 = set(p1.keys())
    ids2 = set(p2.keys())
    if ids1 != ids2:
        only1 = sorted(ids1 - ids2)[:5]
        only2 = sorted(ids2 - ids1)[:5]
        raise ValueError(
            f"Daftar id_tiket tidak cocok! Hanya di P1: {only1}; hanya di P2: {only2}"
        )
    ordered_ids = sorted(ids1)
    for tid in ordered_ids:
        if p1[tid].pesan_laporan != p2[tid].pesan_laporan:
            raise ValueError(f"Teks pesan_laporan berbeda pada {tid} antara Pakar 1 dan Pakar 2")
    return ordered_ids


def confusion_matrix(
    y1: list[str],
    y2: list[str],
    labels: tuple[str, ...],
) -> list[list[int]]:
    idx = {lab: i for i, lab in enumerate(labels)}
    k = len(labels)
    mat = [[0] * k for _ in range(k)]
    for a, b in zip(y1, y2):
        mat[idx[a]][idx[b]] += 1
    return mat


def compute_accuracy(y1: list[str], y2: list[str]) -> float:
    if not y1:
        return 0.0
    return sum(a == b for a, b in zip(y1, y2)) / len(y1)


def compute_macro_f1(
    y1: list[str],
    y2: list[str],
    labels: tuple[str, ...],
) -> tuple[float, dict[str, dict[str, float | int]]]:
    """Macro-F1 (Persamaan 2.2). Note: symmetric for two raters per class."""
    per_class: dict[str, dict[str, float | int]] = {}
    f1s: list[float] = []
    for c in labels:
        tp = sum(a == c and b == c for a, b in zip(y1, y2))
        fp = sum(a != c and b == c for a, b in zip(y1, y2))
        fn = sum(a == c and b != c for a, b in zip(y1, y2))
        prec = tp / (tp + fp) if (tp + fp) > 0 else 0.0
        rec = tp / (tp + fn) if (tp + fn) > 0 else 0.0
        f1 = (2.0 * tp) / (2 * tp + fp + fn) if (2 * tp + fp + fn) > 0 else 0.0
        per_class[c] = {
            "tp": tp,
            "p1_count": tp + fn,
            "p2_count": tp + fp,
            "precision": round(prec, 4),
            "recall": round(rec, 4),
            "f1": round(f1, 4),
        }
        f1s.append(f1)
    return (sum(f1s) / len(f1s) if f1s else 0.0), per_class


def compute_cohen_kappa(
    y1: list[str],
    y2: list[str],
    labels: tuple[str, ...],
) -> float:
    n = len(y1)
    if n == 0:
        return 0.0
    po = sum(a == b for a, b in zip(y1, y2)) / n
    pe = sum((y1.count(c) / n) * (y2.count(c) / n) for c in labels)
    if abs(1.0 - pe) < 1e-12:
        return 1.0
    return (po - pe) / (1.0 - pe)


def compute_qwk(
    y1: list[str],
    y2: list[str],
    ordered_labels: tuple[str, ...],
) -> float:
    """Quadratic Weighted Kappa (Persamaan 2.3 & 3.1)."""
    n = len(y1)
    k = len(ordered_labels)
    if n == 0 or k < 2:
        return 0.0
    mat = confusion_matrix(y1, y2, ordered_labels)
    h1 = [sum(mat[i][j] for j in range(k)) for i in range(k)]
    h2 = [sum(mat[i][j] for i in range(k)) for j in range(k)]
    num = 0.0
    den = 0.0
    denom_scale = float((k - 1) ** 2)
    for i in range(k):
        for j in range(k):
            w = ((i - j) ** 2) / denom_scale
            expected = (h1[i] * h2[j]) / n
            num += w * mat[i][j]
            den += w * expected
    if abs(den) < 1e-12:
        return 1.0
    return 1.0 - (num / den)


def landis_koch_band(kappa: float) -> str:
    if kappa < 0.0:
        return "Poor (< 0,00)"
    if kappa <= 0.20:
        return "Slight (0,00–0,20)"
    if kappa <= 0.40:
        return "Fair (0,21–0,40)"
    if kappa <= 0.60:
        return "Moderate (0,41–0,60)"
    if kappa <= 0.80:
        return "Substantial (0,61–0,80)"
    return "Almost Perfect (0,81–1,00)"


def fmt_id_num(val: float, digits: int = 4) -> str:
    return f"{val:.{digits}f}".replace(".", ",")


def fmt_id_pct(val: float, digits: int = 1) -> str:
    return f"{val * 100:.{digits}f}%".replace(".", ",")


def evaluate_agreement(
    p1: dict[str, ExpertLabelRow],
    p2: dict[str, ExpertLabelRow],
    p1_name: str,
    p2_name: str,
) -> dict:
    ids = validate_aligned_experts(p1, p2)
    n = len(ids)

    dims_spec = [
        ("kategori", "Kategori", KATEGORI_LABELS, False),
        ("dampak", "Dampak", ORDINAL_DU_LABELS, True),
        ("urgensi", "Urgensi", ORDINAL_DU_LABELS, True),
        ("prioritas", "Prioritas (ITIL 4)", ORDINAL_PRIO_LABELS, True),
    ]

    metrics: dict[str, dict] = {}
    for attr, title, labels, is_ordinal in dims_spec:
        y1 = [getattr(p1[i], attr) for i in ids]
        y2 = [getattr(p2[i], attr) for i in ids]
        agree_n = sum(a == b for a, b in zip(y1, y2))
        acc = compute_accuracy(y1, y2)
        mf1, per_class = compute_macro_f1(y1, y2, labels)
        kappa = compute_cohen_kappa(y1, y2, labels)
        qwk_val = compute_qwk(y1, y2, labels) if is_ordinal else None
        cm = confusion_matrix(y1, y2, labels)
        diff_ids = [tid for tid, a, b in zip(ids, y1, y2) if a != b]
        c1 = Counter(y1)
        c2 = Counter(y2)

        primary_k = qwk_val if qwk_val is not None else kappa
        metrics[attr] = {
            "label": title,
            "scale": "ordinal" if is_ordinal else "nominal",
            "labels": list(labels),
            "n": n,
            "agreed": agree_n,
            "disagreed": n - agree_n,
            "accuracy": round(acc, 4),
            "macro_f1": round(mf1, 4),
            "cohen_kappa": round(kappa, 4),
            "qwk": round(qwk_val, 4) if qwk_val is not None else None,
            "interpretation": landis_koch_band(primary_k),
            "dist_p1": {lab: c1.get(lab, 0) for lab in labels},
            "dist_p2": {lab: c2.get(lab, 0) for lab in labels},
            "per_class": per_class,
            "confusion_matrix": cm,
            "diff_ids": diff_ids,
        }

    disagreed_any = [
        tid
        for tid in ids
        if (p1[tid].kategori, p1[tid].dampak, p1[tid].urgensi)
        != (p2[tid].kategori, p2[tid].dampak, p2[tid].urgensi)
    ]
    agreed_exact = n - len(disagreed_any)

    return {
        "total_samples": n,
        "pakar_1": p1_name,
        "pakar_2": p2_name,
        "exact_all_agreed": agreed_exact,
        "exact_all_agreed_pct": round(agreed_exact / n, 4) if n else 0.0,
        "disagreed_any_count": len(disagreed_any),
        "disagreed_any_ids": disagreed_any,
        "metrics": metrics,
    }


def render_markdown_report(report: dict) -> str:
    n = report["total_samples"]
    lines: list[str] = [
        "# Laporan Kesepakatan Antarpakar (*Inter-Rater Agreement*)",
        "",
        f"- **Jumlah sampel uji luring:** {n} laporan WhatsApp teranonimkan",
        f"- **Penilai 1:** {report['pakar_1']}",
        f"- **Penilai 2:** {report['pakar_2']}",
        f"- **Sepakat penuh di seluruh dimensi (K/D/U/P):** {report['exact_all_agreed']}/{n} ({fmt_id_pct(report['exact_all_agreed_pct'])})",
        f"- **Memerlukan diskusi konsensus:** {report['disagreed_any_count']}/{n} baris",
        "",
        "## 1. Ringkasan Metrik Kesepakatan Antarpakar (Batas Atas / *Upper Bound*)",
        "",
        "| Dimensi | Skala | Akurasi | *Macro*-F1 | Cohen's $\\kappa$ | QWK | Beda | Kategori Landis & Koch |",
        "|---|---|---:|---:|---:|---:|---:|---|",
    ]

    for key in ("kategori", "dampak", "urgensi", "prioritas"):
        m = report["metrics"][key]
        qwk_cell = fmt_id_num(m["qwk"]) if m["qwk"] is not None else "—"
        lines.append(
            f"| **{m['label']}** | {m['scale'].capitalize()} | "
            f"{fmt_id_pct(m['accuracy'])} ({m['agreed']}/{m['n']}) | "
            f"{fmt_id_num(m['macro_f1'])} | {fmt_id_num(m['cohen_kappa'])} | "
            f"{qwk_cell} | {m['disagreed']} | {m['interpretation']} |"
        )

    lines.extend(["", "## 2. Distribusi Label dan Matriks Kebingungan (*Confusion Matrix*)", ""])
    lines.append("Baris menunjukkan label **Pakar 1**, kolom menunjukkan label **Pakar 2**.")
    lines.append("")

    for key in ("kategori", "dampak", "urgensi", "prioritas"):
        m = report["metrics"][key]
        labels = m["labels"]
        cm = m["confusion_matrix"]
        lines.append(f"### 2.{('kategori','dampak','urgensi','prioritas').index(key) + 1} {m['label']}")
        lines.append("")
        header = "| Pakar 1 \\\\ Pakar 2 | " + " | ".join(labels) + " | Total P1 |"
        sep = "|---|" + "|".join(["---:"] * (len(labels) + 1)) + "|"
        lines.append(header)
        lines.append(sep)
        for i, lab in enumerate(labels):
            row_sum = sum(cm[i])
            vals = " | ".join(str(v) for v in cm[i])
            lines.append(f"| **{lab}** | {vals} | **{row_sum}** |")
        col_totals = [sum(cm[i][j] for i in range(len(labels))) for j in range(len(labels))]
        lines.append("| **Total P2** | " + " | ".join(f"**{t}**" for t in col_totals) + f" | **{m['n']}** |")
        lines.append("")

    lines.extend([
        "## 3. Daftar Baris untuk Tahap Konsensus",
        "",
        f"Total **{report['disagreed_any_count']} baris** yang memiliki perbedaan pada minimal satu dimensi (Kategori, Dampak, atau Urgensi):",
        "",
        ", ".join(f"`{tid}`" for tid in report["disagreed_any_ids"]) or "Tidak ada perbedaan.",
        "",
    ])
    return "\n".join(lines)


def write_consensus_workbook(
    path: Path,
    p1: dict[str, ExpertLabelRow],
    p2: dict[str, ExpertLabelRow],
    disagreed_ids: list[str],
    p1_name: str,
    p2_name: str,
) -> None:
    """Create focused consensus workbook containing ONLY disagreed rows side-by-side."""
    wb = openpyxl.Workbook()

    thin = Side(style="thin", color="BFBFBF")
    med_navy = Side(style="medium", color="1F4E78")
    cell_border = Border(left=thin, right=thin, top=thin, bottom=thin)
    sep_left_border = Border(left=med_navy, right=thin, top=thin, bottom=thin)

    navy_fill = PatternFill("solid", fgColor="1F4E78")
    p1_hdr_fill = PatternFill("solid", fgColor="2F5597")
    p2_hdr_fill = PatternFill("solid", fgColor="385723")
    cons_hdr_fill = PatternFill("solid", fgColor="833C0C")
    sub_fill = PatternFill("solid", fgColor="D9E1F2")
    zebra_fill = PatternFill("solid", fgColor="F9FAFC")
    white_fill = PatternFill("solid", fgColor="FFFFFF")
    diff_fill = PatternFill("solid", fgColor="FCE4D6")
    todo_fill = PatternFill("solid", fgColor="FFF2CC")
    agreed_prefill = PatternFill("solid", fgColor="E2EFDA")
    note_fill = PatternFill("solid", fgColor="FFF9E6")

    title_font = Font(bold=True, size=13, color="1F4E78")
    section_font = Font(bold=True, size=11, color="1F4E78")
    header_font = Font(bold=True, size=10, color="FFFFFF")
    bold_font = Font(bold=True, size=10)
    body_font = Font(size=10)

    # --- Sheet 1: Konsensus ---
    ws = wb.active
    ws.title = "Konsensus"

    headers = [
        ("id_tiket", navy_fill),
        ("pesan_laporan", navy_fill),
        ("dimensi_beda", navy_fill),
        ("p1_kategori", p1_hdr_fill),
        ("p1_dampak", p1_hdr_fill),
        ("p1_urgensi", p1_hdr_fill),
        ("p1_prioritas", p1_hdr_fill),
        ("p1_catatan", p1_hdr_fill),
        ("p2_kategori", p2_hdr_fill),
        ("p2_dampak", p2_hdr_fill),
        ("p2_urgensi", p2_hdr_fill),
        ("p2_prioritas", p2_hdr_fill),
        ("p2_catatan", p2_hdr_fill),
        ("konsensus_kategori", cons_hdr_fill),
        ("konsensus_dampak", cons_hdr_fill),
        ("konsensus_urgensi", cons_hdr_fill),
        ("konsensus_prioritas", cons_hdr_fill),
        ("alasan_konsensus", cons_hdr_fill),
    ]
    for col_i, (label, fill) in enumerate(headers, start=1):
        c = ws.cell(row=1, column=col_i, value=label)
        c.fill = fill
        c.font = header_font
        c.border = sep_left_border if col_i in (4, 9, 14) else cell_border
        c.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
    ws.row_dimensions[1].height = 28

    for row_idx, tid in enumerate(disagreed_ids, start=2):
        r1 = p1[tid]
        r2 = p2[tid]
        k_diff = r1.kategori != r2.kategori
        d_diff = r1.dampak != r2.dampak
        u_diff = r1.urgensi != r2.urgensi
        p_diff = r1.prioritas != r2.prioritas

        diff_tags = []
        if k_diff:
            diff_tags.append("Kategori")
        if d_diff:
            diff_tags.append("Dampak")
        if u_diff:
            diff_tags.append("Urgensi")

        row_vals = [
            tid,
            r1.pesan_laporan,
            " + ".join(diff_tags),
            r1.kategori,
            r1.dampak,
            r1.urgensi,
            r1.prioritas,
            r1.catatan,
            r2.kategori,
            r2.dampak,
            r2.urgensi,
            r2.prioritas,
            r2.catatan,
            "" if k_diff else r1.kategori,
            "" if d_diff else r1.dampak,
            "" if u_diff else r1.urgensi,
            excel_itil_formula_cols(row_idx, "O", "P"),
            "",
        ]
        base_fill = zebra_fill if row_idx % 2 == 1 else white_fill
        for col_i, val in enumerate(row_vals, start=1):
            c = ws.cell(row=row_idx, column=col_i, value=val)
            c.border = sep_left_border if col_i in (4, 9, 14) else cell_border
            c.font = bold_font if col_i in (1, 3, 7, 12, 17) else body_font
            c.fill = base_fill
            c.alignment = Alignment(
                vertical="top",
                horizontal="left" if col_i in (2, 8, 13, 18) else "center",
                wrap_text=True,
            )

        # Highlight differing cells on P1 & P2 sides
        if k_diff:
            ws.cell(row_idx, 4).fill = diff_fill
            ws.cell(row_idx, 9).fill = diff_fill
            ws.cell(row_idx, 14).fill = todo_fill
        else:
            ws.cell(row_idx, 14).fill = agreed_prefill

        if d_diff:
            ws.cell(row_idx, 5).fill = diff_fill
            ws.cell(row_idx, 10).fill = diff_fill
            ws.cell(row_idx, 15).fill = todo_fill
        else:
            ws.cell(row_idx, 15).fill = agreed_prefill

        if u_diff:
            ws.cell(row_idx, 6).fill = diff_fill
            ws.cell(row_idx, 11).fill = diff_fill
            ws.cell(row_idx, 16).fill = todo_fill
        else:
            ws.cell(row_idx, 16).fill = agreed_prefill

        if p_diff:
            ws.cell(row_idx, 7).fill = diff_fill
            ws.cell(row_idx, 12).fill = diff_fill

    total_diff = len(disagreed_ids)
    last_row = max(2, total_diff + 1)

    if total_diff > 0:
        dv_kat = DataValidation(
            type="list",
            formula1='"software,hardware,jaringan,akun,printer"',
            allow_blank=True,
        )
        dv_kat.errorStyle = "stop"
        dv_kat.errorTitle = "Kategori tidak valid"
        dv_kat.error = "Pilih salah satu: software, hardware, jaringan, akun, atau printer."
        ws.add_data_validation(dv_kat)
        dv_kat.add(f"N2:N{last_row}")

        dv_lvl = DataValidation(
            type="list",
            formula1='"Rendah,Sedang,Tinggi"',
            allow_blank=True,
        )
        dv_lvl.errorStyle = "stop"
        dv_lvl.errorTitle = "Tingkat tidak valid"
        dv_lvl.error = "Pilih salah satu: Rendah, Sedang, atau Tinggi."
        ws.add_data_validation(dv_lvl)
        dv_lvl.add(f"O2:P{last_row}")

        prio_styles = [
            ("P1", "F8CBAD", "9C0006"),
            ("P2", "FCE4D6", "B45309"),
            ("P3", "FFF2CC", "7F6000"),
            ("P4", "E2EFDA", "274E13"),
        ]
        for label, bg_hex, fg_hex in prio_styles:
            ws.conditional_formatting.add(
                f"Q2:Q{last_row}",
                CellIsRule(
                    operator="equal",
                    formula=[f'"{label}"'],
                    fill=PatternFill("solid", fgColor=bg_hex),
                    font=Font(bold=True, color=fg_hex),
                ),
            )

    # Progress sidebar in T1:U6
    summary_rows = [
        ("Progres Konsensus", "Keterangan"),
        ("Total Baris Beda", total_diff),
        ("Konsensus Lengkap", f'=COUNTIFS(N2:N{last_row},"<>",O2:O{last_row},"<>",P2:P{last_row},"<>")'),
        ("Belum Lengkap", f"=U2-U3"),
        ("Penilai 1", p1_name),
        ("Penilai 2", p2_name),
    ]
    for s_idx, (k, v) in enumerate(summary_rows, start=1):
        ck = ws.cell(row=s_idx, column=20, value=k)
        cv = ws.cell(row=s_idx, column=21, value=v)
        ck.border = cell_border
        cv.border = cell_border
        if s_idx == 1:
            ck.fill = navy_fill
            cv.fill = navy_fill
            ck.font = header_font
            cv.font = header_font
        else:
            ck.fill = sub_fill
            ck.font = bold_font
            cv.font = bold_font if s_idx <= 4 else body_font
            cv.alignment = Alignment(horizontal="center" if s_idx <= 4 else "left")

    col_widths = {
        "A": 11,
        "B": 56,
        "C": 18,
        "D": 12,
        "E": 11,
        "F": 11,
        "G": 11,
        "H": 28,
        "I": 12,
        "J": 11,
        "K": 11,
        "L": 11,
        "M": 28,
        "N": 16,
        "O": 15,
        "P": 15,
        "Q": 17,
        "R": 32,
        "S": 3,
        "T": 20,
        "U": 24,
    }
    for col_letter, width in col_widths.items():
        ws.column_dimensions[col_letter].width = width
    ws.freeze_panes = "D2"
    ws.auto_filter.ref = f"A1:R{last_row}"

    # --- Sheet 2: Rubrik ---
    ws_rub = wb.create_sheet(title="Rubrik")
    ws_rub["A1"] = "PANDUAN KONSENSUS LABEL GROUND TRUTH (2 PAKAR IT SUPPORT)"
    ws_rub["A1"].font = title_font
    ws_rub.merge_cells("A1:D1")

    instructions = [
        "Petunjuk Penyelesaian Konsensus:",
        f"1. Tab 'Konsensus' hanya memuat {total_diff} baris yang berbeda antara Pakar 1 dan Pakar 2 (168 baris lainnya sudah 100% sepakat dan digabung otomatis saat finalisasi).",
        "2. Sel berwarna oranye lembut pada kolom P1 & P2 menandai dimensi yang berbeda. Sel berwarna kuning pada kolom Konsensus (N–P) wajib didiskusikan dan dipilih nilainya lewat dropdown.",
        "3. Sel berwarna hijau lembut pada kolom Konsensus (N–P) sudah terisi otomatis karena kedua pakar sepakat pada dimensi tersebut (tetap dapat diubah bila hasil diskusi menyepakati revisi).",
        "4. Nilai 'konsensus_prioritas' (kolom Q) terhitung OTOMATIS dari matriks ITIL 4 — jangan diubah manual. Isi alasan singkat di kolom R untuk jejak audit.",
    ]
    for offset, line in enumerate(instructions, start=3):
        ws_rub[f"A{offset}"] = line
        ws_rub[f"A{offset}"].font = bold_font if offset == 3 else body_font
        ws_rub[f"A{offset}"].fill = note_fill
        ws_rub.merge_cells(f"A{offset}:D{offset}")
        ws_rub[f"A{offset}"].alignment = Alignment(wrap_text=True, vertical="center")

    row_ptr = 9
    ws_rub[f"A{row_ptr}"] = "Tabel 3.2 Definisi Operasional Kategori Tiket"
    ws_rub[f"A{row_ptr}"].font = section_font
    row_ptr += 1
    for col_i, title in enumerate(("Kategori", "Definisi Operasional", "Contoh Laporan Informal"), start=1):
        c = ws_rub.cell(row=row_ptr, column=col_i, value=title)
        c.fill = navy_fill
        c.font = header_font
        c.border = cell_border
        c.alignment = Alignment(horizontal="center", vertical="center")
    row_ptr += 1
    for kat, definisi, contoh in RUBRIK_KATEGORI:
        for col_i, val in enumerate((kat, definisi, contoh), start=1):
            c = ws_rub.cell(row=row_ptr, column=col_i, value=val)
            c.font = bold_font if col_i == 1 else body_font
            c.border = cell_border
            c.alignment = Alignment(horizontal="center" if col_i == 1 else "left", vertical="top", wrap_text=True)
        row_ptr += 1

    row_ptr += 1
    ws_rub[f"A{row_ptr}"] = "Tabel 3.3 Rubrik Penilaian Dampak dan Urgensi (Konteks PT XYZ)"
    ws_rub[f"A{row_ptr}"].font = section_font
    row_ptr += 1
    for col_i, title in enumerate(("Dimensi dan Tingkat", "Kriteria Operasional PT XYZ", "Contoh Kasus Lapangan"), start=1):
        c = ws_rub.cell(row=row_ptr, column=col_i, value=title)
        c.fill = navy_fill
        c.font = header_font
        c.border = cell_border
        c.alignment = Alignment(horizontal="center", vertical="center")
    row_ptr += 1
    for dim, krit, contoh in RUBRIK_DAMPAK_URGENSI:
        for col_i, val in enumerate((dim, krit, contoh), start=1):
            c = ws_rub.cell(row=row_ptr, column=col_i, value=val)
            c.font = bold_font if col_i == 1 else body_font
            c.border = cell_border
            c.alignment = Alignment(vertical="top", wrap_text=True)
        row_ptr += 1

    row_ptr += 1
    ws_rub[f"A{row_ptr}"] = "Tabel 2.2 Matriks Prioritas ITIL 4"
    ws_rub[f"A{row_ptr}"].font = section_font
    row_ptr += 1
    for m_idx, m_row in enumerate(ITIL_MATRIX_ROWS):
        for col_i, val in enumerate(m_row, start=1):
            c = ws_rub.cell(row=row_ptr, column=col_i, value=val)
            c.border = cell_border
            c.alignment = Alignment(horizontal="center", vertical="center")
            if m_idx == 0:
                c.fill = navy_fill
                c.font = header_font
            elif col_i == 1:
                c.fill = sub_fill
                c.font = bold_font
            else:
                c.font = bold_font
        row_ptr += 1

    ws_rub.column_dimensions["A"].width = 22
    ws_rub.column_dimensions["B"].width = 58
    ws_rub.column_dimensions["C"].width = 48
    ws_rub.column_dimensions["D"].width = 20

    path.parent.mkdir(parents=True, exist_ok=True)
    wb.save(path)


def load_consensus_workbook(path: Path) -> dict[str, ConsensusRow]:
    if not path.exists():
        raise FileNotFoundError(f"Berkas konsensus tidak ditemukan: {path}")
    wb = openpyxl.load_workbook(path, data_only=False)
    if "Konsensus" not in wb.sheetnames:
        raise ValueError(f"Sheet 'Konsensus' tidak ditemukan pada {path}")
    ws = wb["Konsensus"]

    rows: dict[str, ConsensusRow] = {}
    errors: list[str] = []
    for r in range(2, ws.max_row + 1):
        raw_id = ws.cell(r, 1).value
        if raw_id is None or not str(raw_id).strip():
            continue
        tid = str(raw_id).strip()
        kat = str(ws.cell(r, 14).value or "").strip()
        dmp = str(ws.cell(r, 15).value or "").strip()
        urg = str(ws.cell(r, 16).value or "").strip()
        alasan = str(ws.cell(r, 18).value or "").strip()

        if kat not in KATEGORI_LABELS:
            errors.append(f"{tid}: konsensus_kategori belum valid/kosong ({kat!r})")
        if dmp not in ORDINAL_DU_LABELS:
            errors.append(f"{tid}: konsensus_dampak belum valid/kosong ({dmp!r})")
        if urg not in ORDINAL_DU_LABELS:
            errors.append(f"{tid}: konsensus_urgensi belum valid/kosong ({urg!r})")
        if errors and errors[-1].startswith(f"{tid}:"):
            continue

        rows[tid] = ConsensusRow(
            id_tiket=tid,
            kategori=kat,
            dampak=dmp,
            urgensi=urg,
            prioritas=compute_itil_priority(dmp, urg),
            alasan_konsensus=alasan,
        )

    if errors:
        preview = "\n  - ".join(errors[:15])
        suffix = f"\n  ... dan {len(errors) - 15} galat lainnya" if len(errors) > 15 else ""
        raise ValueError(f"Lembar konsensus belum lengkap/valid:\n  - {preview}{suffix}")
    return rows


def finalize_ground_truth(
    p1: dict[str, ExpertLabelRow],
    p2: dict[str, ExpertLabelRow],
    consensus: dict[str, ConsensusRow],
    out_csv: Path,
) -> dict:
    """Merge agreed expert rows + resolved consensus rows into ground_truth_200.csv."""
    ids = validate_aligned_experts(p1, p2)
    disagreed_ids = [
        tid
        for tid in ids
        if (p1[tid].kategori, p1[tid].dampak, p1[tid].urgensi)
        != (p2[tid].kategori, p2[tid].dampak, p2[tid].urgensi)
    ]
    missing = [tid for tid in disagreed_ids if tid not in consensus]
    if missing:
        raise ValueError(f"Baris konsensus berikut belum ada di lembar konsensus: {missing[:10]}")

    out_csv.parent.mkdir(parents=True, exist_ok=True)
    kat_dist: Counter[str] = Counter()
    dmp_dist: Counter[str] = Counter()
    urg_dist: Counter[str] = Counter()
    prio_dist: Counter[str] = Counter()
    source_dist: Counter[str] = Counter()

    with out_csv.open("w", encoding="utf-8-sig", newline="") as fp:
        writer = csv.writer(fp)
        writer.writerow([
            "id_tiket",
            "pesan_laporan",
            "kategori_gt",
            "dampak_gt",
            "urgensi_gt",
            "prioritas_gt",
            "sumber_label",
            "alasan_konsensus",
            "p1_kategori",
            "p1_dampak",
            "p1_urgensi",
            "p1_prioritas",
            "p2_kategori",
            "p2_dampak",
            "p2_urgensi",
            "p2_prioritas",
        ])
        for tid in ids:
            r1 = p1[tid]
            r2 = p2[tid]
            if tid in consensus:
                c = consensus[tid]
                kat, dmp, urg, prio = c.kategori, c.dampak, c.urgensi, c.prioritas
                src = "konsensus"
                alasan = c.alasan_konsensus
            else:
                kat, dmp, urg, prio = r1.kategori, r1.dampak, r1.urgensi, r1.prioritas
                src = "sepakat_awal"
                alasan = ""

            kat_dist[kat] += 1
            dmp_dist[dmp] += 1
            urg_dist[urg] += 1
            prio_dist[prio] += 1
            source_dist[src] += 1

            writer.writerow([
                tid,
                r1.pesan_laporan,
                kat,
                dmp,
                urg,
                prio,
                src,
                alasan,
                r1.kategori,
                r1.dampak,
                r1.urgensi,
                r1.prioritas,
                r2.kategori,
                r2.dampak,
                r2.urgensi,
                r2.prioritas,
            ])

    return {
        "total": len(ids),
        "sumber_label": dict(source_dist),
        "kategori": {k: kat_dist.get(k, 0) for k in KATEGORI_LABELS},
        "dampak": {d: dmp_dist.get(d, 0) for d in ORDINAL_DU_LABELS},
        "urgensi": {u: urg_dist.get(u, 0) for u in ORDINAL_DU_LABELS},
        "prioritas": {p: prio_dist.get(p, 0) for p in ORDINAL_PRIO_LABELS},
    }


def build_arg_parser() -> argparse.ArgumentParser:
    final_dir = DEFAULT_WORK_DIR / "final"
    p = argparse.ArgumentParser(
        description="Hitung kesepakatan antarpakar, buat lembar konsensus 32 baris, dan gabungkan ground truth."
    )
    p.add_argument(
        "--pakar1",
        type=Path,
        default=final_dir / "lembar-pakar-1-isi-selaras.xlsx",
        help="Path berkas Excel terisi Pakar 1.",
    )
    p.add_argument(
        "--pakar2",
        type=Path,
        default=final_dir / "lembar-pakar-2-terisi.xlsx",
        help="Path berkas Excel terisi Pakar 2.",
    )
    p.add_argument(
        "--out-dir",
        type=Path,
        default=final_dir,
        help="Folder keluaran laporan & lembar konsensus (di luar git).",
    )
    p.add_argument(
        "--finalize",
        action="store_true",
        help="Gabungkan baris sepakat + lembar konsensus terisi menjadi ground_truth_200.csv.",
    )
    p.add_argument(
        "--consensus",
        type=Path,
        default=None,
        help="Path lembar-konsensus.xlsx terisi (default: <out-dir>/lembar-konsensus.xlsx).",
    )
    return p


def main(argv: Optional[list[str]] = None) -> int:
    args = build_arg_parser().parse_args(argv)
    try:
        p1_name, p1_rows = load_expert_workbook(args.pakar1)
        p2_name, p2_rows = load_expert_workbook(args.pakar2)
        report = evaluate_agreement(p1_rows, p2_rows, p1_name, p2_name)
    except (FileNotFoundError, ValueError) as exc:
        print(f"[GALAT] {exc}", file=sys.stderr)
        return 1

    args.out_dir.mkdir(parents=True, exist_ok=True)
    consensus_path = args.consensus or (args.out_dir / "lembar-konsensus.xlsx")

    if args.finalize:
        try:
            cons_rows = load_consensus_workbook(consensus_path)
            out_csv = args.out_dir / f"ground_truth_{report['total_samples']}.csv"
            summary = finalize_ground_truth(p1_rows, p2_rows, cons_rows, out_csv)
        except (FileNotFoundError, ValueError) as exc:
            print(f"[GALAT] {exc}", file=sys.stderr)
            return 1

        print("\n=== Finalisasi Ground Truth Selesai ===")
        print(f"  Berkas keluaran : {out_csv}")
        print(f"  Total sampel    : {summary['total']}")
        print(f"  Sumber label    : {summary['sumber_label']}")
        print(f"  Kategori        : {summary['kategori']}")
        print(f"  Dampak          : {summary['dampak']}")
        print(f"  Urgensi         : {summary['urgensi']}")
        print(f"  Prioritas ITIL  : {summary['prioritas']}")
        return 0

    json_path = args.out_dir / "laporan-kesepakatan-pakar.json"
    md_path = args.out_dir / "laporan-kesepakatan-pakar.md"

    json_path.write_text(json.dumps(report, indent=2, ensure_ascii=False), encoding="utf-8")
    md_path.write_text(render_markdown_report(report), encoding="utf-8")
    write_consensus_workbook(
        consensus_path,
        p1_rows,
        p2_rows,
        report["disagreed_any_ids"],
        p1_name,
        p2_name,
    )

    print("\n=== Evaluasi Kesepakatan Antarpakar Selesai ===")
    print(f"  Total sampel        : {report['total_samples']}")
    print(f"  Sepakat penuh (4/4) : {report['exact_all_agreed']}/{report['total_samples']} ({fmt_id_pct(report['exact_all_agreed_pct'])})")
    print(f"  Baris konsensus     : {report['disagreed_any_count']}")
    for key in ("kategori", "dampak", "urgensi", "prioritas"):
        m = report["metrics"][key]
        qwk_txt = f", QWK={m['qwk']:.4f}" if m["qwk"] is not None else ""
        print(
            f"  - {m['label']:<18}: acc={m['accuracy']*100:5.1f}%, "
            f"macro-F1={m['macro_f1']:.4f}, kappa={m['cohen_kappa']:.4f}{qwk_txt} (beda={m['disagreed']})"
        )
    print(f"  Laporan Markdown    : {md_path}")
    print(f"  Laporan JSON        : {json_path}")
    print(f"  Lembar Konsensus    : {consensus_path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
