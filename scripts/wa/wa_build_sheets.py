#!/usr/bin/env python3
"""Split reviewed anonymized WA reports into strictly disjoint dev/test sets
and generate independent Excel labeling workbooks for Pakar 1 and Pakar 2.

Aligns verbatim with Proposal Bab II (Tabel 2.2) and Bab III (Tabel 3.2, 3.3, 3.6):
- Five nominal categories: software, hardware, jaringan, akun, printer
- Ordinal impact & urgency: Rendah, Sedang, Tinggi
- Deterministic ITIL 4 priority P1..P4 calculated automatically via Excel formula
"""

from __future__ import annotations

import argparse
import csv
import dataclasses
import random
import re
import sys
from pathlib import Path
from typing import Optional

import openpyxl
from openpyxl.formatting.rule import CellIsRule
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.worksheet.datavalidation import DataValidation

DEFAULT_WORK_DIR = Path(r"D:\Project\skripsi\wa-data")

EMAIL_CHECK_RE = re.compile(r"\b[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}\b")
PHONE_CHECK_RE = re.compile(r"(?<!\d)(?:\+62|62|0)[\s\-]?8\d{1,2}[\s\-]?\d{3,4}[\s\-]?\d{3,5}(?!\d)")
IPV4_CHECK_RE = re.compile(r"\b(?:\d{1,3}\.){3}\d{1,3}\b")

RUBRIK_KATEGORI = [
    (
        "software",
        "Permintaan instalasi, pembaruan, lisensi, konfigurasi, maupun gangguan sistem operasi dan aplikasi kerja (AutoCAD, Microsoft Office, aplikasi internal).",
        '"Min, AutoCAD di laptop proyek gak bisa dibuka, keluar error terus."',
    ),
    (
        "hardware",
        "Kerusakan fisik perangkat komputasi, meliputi laptop, PC, monitor, keyboard, tetikus, baterai, pengisi daya, dan media penyimpanan.",
        '"Laptop divisi logistik tiba-tiba mati total, tombol daya gak nyala."',
    ),
    (
        "jaringan",
        "Gangguan koneksi internet, Wi-Fi kantor atau site, kabel LAN, VPN jarak jauh, serta akses ke file server bersama.",
        '"Wi-Fi ruang teknik lantai 2 putus nyambung, akses server data gagal."',
    ),
    (
        "akun",
        "Permintaan pembuatan akun, reset kata sandi, akun terkunci, hak akses folder bersama, serta kendala masuk email atau aplikasi kantor.",
        '"Sandi email kantor terkunci, gak bisa masuk sejak ganti laptop baru."',
    ),
    (
        "printer",
        "Gangguan pencetakan dan pemindaian dokumen kerja konstruksi, meliputi paper jam, toner atau tinta habis, driver, dan berbagi printer jaringan.",
        '"Printer A3 ruang administrasi paper jam, gambar tender belum tercetak."',
    ),
]

RUBRIK_DAMPAK_URGENSI = [
    (
        "Dampak Tinggi",
        "Gangguan melumpuhkan layanan inti perusahaan, menghentikan pekerjaan satu unit kerja, divisi, atau seluruh tim site proyek, maupun menghambat aktivitas kritikal pimpinan dan tender.",
        "Koneksi jaringan utama head office atau site proyek terputus sehingga seluruh staf gagal mengakses data proyek.",
    ),
    (
        "Dampak Sedang",
        "Gangguan menghambat beberapa pengguna dalam satu bagian, memengaruhi perangkat bersama seperti printer ruangan, atau menghambat satu fungsi kerja penting tanpa menghentikan seluruh unit.",
        "Printer bersama divisi teknik macet atau file server proyek lambat diakses beberapa staf.",
    ),
    (
        "Dampak Rendah",
        "Gangguan hanya memengaruhi satu pengguna individu dengan pekerjaan lain masih berjalan, atau berupa permintaan layanan rutin seperti instalasi aplikasi standar.",
        "Permintaan instalasi aplikasi pendukung pada satu laptop karyawan baru.",
    ),
    (
        "Urgensi Tinggi",
        "Penanganan dibutuhkan segera karena terdapat tenggat ketat pada hari yang sama (pengajuan tender, pelaporan proyek harian, atau rapat direksi) dan tidak tersedia workaround.",
        "Laptop rusak menjelang presentasi proyek atau akun email terkunci saat pengiriman dokumen lelang hari itu.",
    ),
    (
        "Urgensi Sedang",
        "Penanganan dibutuhkan dalam satu hingga dua hari kerja; gangguan memperlambat pekerjaan, tetapi pengguna masih memiliki workaround sementara atau tenggat tidak mendesak seketika.",
        "Aplikasi kerja mengalami galat parsial, tetapi berkas sementara masih dapat dikerjakan pada perangkat rekan kerja.",
    ),
    (
        "Urgensi Rendah",
        "Penanganan dapat dijadwalkan mengikuti antrean normal tanpa risiko terlewatnya tenggat kerja, termasuk permintaan instalasi perangkat lunak baru atau penyesuaian tidak mendesak.",
        "Permintaan pembaruan versi aplikasi atau penambahan akses folder arsip untuk minggu berikutnya.",
    ),
]

ITIL_MATRIX_ROWS = [
    ("Dampak \\ Urgensi", "Urgensi Tinggi", "Urgensi Sedang", "Urgensi Rendah"),
    ("Dampak Tinggi", "P1 (Kritis)", "P2 (Tinggi)", "P3 (Sedang)"),
    ("Dampak Sedang", "P2 (Tinggi)", "P3 (Sedang)", "P4 (Rendah)"),
    ("Dampak Rendah", "P3 (Sedang)", "P4 (Rendah)", "P4 (Rendah)"),
]


@dataclasses.dataclass(frozen=True)
class ApprovedReport:
    cand_id: str
    source_anon_id: str
    bulan: str
    pesan_anonim: str


def compute_itil_priority(dampak: str, urgensi: str) -> str:
    """Deterministic ITIL 4 priority matrix (Tabel 2.2)."""
    table = {
        ("Tinggi", "Tinggi"): "P1",
        ("Tinggi", "Sedang"): "P2",
        ("Tinggi", "Rendah"): "P3",
        ("Sedang", "Tinggi"): "P2",
        ("Sedang", "Sedang"): "P3",
        ("Sedang", "Rendah"): "P4",
        ("Rendah", "Tinggi"): "P3",
        ("Rendah", "Sedang"): "P4",
        ("Rendah", "Rendah"): "P4",
    }
    key = (dampak.strip(), urgensi.strip())
    if key not in table:
        raise ValueError(f"Kombinasi dampak/urgensi tidak valid: {key!r}")
    return table[key]


def excel_itil_formula(row: int) -> str:
    return (
        f'=IF(OR(D{row}="",E{row}=""),"",'
        f'IF(AND(D{row}="Tinggi",E{row}="Tinggi"),"P1",'
        f'IF(OR(AND(D{row}="Tinggi",E{row}="Sedang"),AND(D{row}="Sedang",E{row}="Tinggi")),"P2",'
        f'IF(OR(AND(D{row}="Tinggi",E{row}="Rendah"),AND(D{row}="Sedang",E{row}="Sedang"),'
        f'AND(D{row}="Rendah",E{row}="Tinggi")),"P3","P4"))))'
    )


def load_approved_candidates(input_path: Path) -> list[ApprovedReport]:
    rows: list[dict[str, str]] = []
    if input_path.suffix.lower() == ".xlsx":
        wb = openpyxl.load_workbook(input_path, data_only=True)
        ws = wb.active
        headers = [str(c.value or "").strip() for c in ws[1]]
        for r in ws.iter_rows(min_row=2, values_only=True):
            if not any(r):
                continue
            item = {headers[i]: ("" if r[i] is None else str(r[i]).strip()) for i in range(len(headers))}
            rows.append(item)
    else:
        with input_path.open("r", encoding="utf-8-sig", newline="") as fp:
            reader = csv.DictReader(fp)
            for r in reader:
                rows.append({k.strip(): (v or "").strip() for k, v in r.items() if k})

    approved: list[ApprovedReport] = []
    for r in rows:
        flag = r.get("lolos_review", "YA").strip().upper()
        if flag not in {"YA", "Y", "YES", "1", "TRUE"}:
            continue
        text = r.get("pesan_anonim", "").strip()
        if not text:
            continue
        approved.append(
            ApprovedReport(
                cand_id=r.get("cand_id", ""),
                source_anon_id=r.get("source_anon_id", ""),
                bulan=r.get("bulan", ""),
                pesan_anonim=text,
            )
        )
    return approved


def check_residual_pii(reports: list[ApprovedReport]) -> list[str]:
    warnings: list[str] = []
    for rep in reports:
        if EMAIL_CHECK_RE.search(rep.pesan_anonim):
            warnings.append(f"{rep.cand_id}: masih ditemukan pola email")
        if PHONE_CHECK_RE.search(rep.pesan_anonim):
            warnings.append(f"{rep.cand_id}: masih ditemukan pola nomor telepon")
        if IPV4_CHECK_RE.search(rep.pesan_anonim):
            warnings.append(f"{rep.cand_id}: masih ditemukan pola alamat IPv4")
    return warnings


def split_disjoint(
    reports: list[ApprovedReport],
    *,
    test_size: int,
    dev_size: int,
    seed: int,
    allow_partial: bool = False,
) -> tuple[list[ApprovedReport], list[ApprovedReport]]:
    if not reports:
        raise ValueError("Tidak ada baris lolos_review = YA.")
    shuffled = list(reports)
    rng = random.Random(seed)
    rng.shuffle(shuffled)

    if len(shuffled) < test_size:
        if not allow_partial:
            raise ValueError(
                f"Jumlah laporan lolos review ({len(shuffled)}) kurang dari target test_size ({test_size}). "
                "Kumpulkan lebih banyak chat atau jalankan dengan --allow-partial untuk uji coba."
            )
        actual_dev = min(dev_size, max(0, len(shuffled) // 5))
        dev_split = shuffled[:actual_dev]
        test_split = shuffled[actual_dev:]
    else:
        test_split = shuffled[:test_size]
        remaining = shuffled[test_size:]
        dev_split = remaining[:dev_size] if dev_size > 0 else remaining

    # Enforce strict disjointness invariant
    test_ids = {r.cand_id for r in test_split}
    dev_ids = {r.cand_id for r in dev_split}
    assert test_ids.isdisjoint(dev_ids), "Pelanggaran isolasi data: ada irisan antara dev dan test!"
    return dev_split, test_split


def write_master_csv(path: Path, prefix: str, reports: list[ApprovedReport]) -> list[tuple[str, ApprovedReport]]:
    path.parent.mkdir(parents=True, exist_ok=True)
    numbered: list[tuple[str, ApprovedReport]] = []
    with path.open("w", encoding="utf-8-sig", newline="") as fp:
        writer = csv.writer(fp)
        writer.writerow(["id_tiket", "cand_id_asal", "source_anon_id", "bulan", "pesan_laporan"])
        for idx, rep in enumerate(reports, start=1):
            tid = f"{prefix}-{idx:03d}"
            numbered.append((tid, rep))
            writer.writerow([tid, rep.cand_id, rep.source_anon_id, rep.bulan, rep.pesan_anonim])
    return numbered


def write_expert_workbook(
    path: Path,
    expert_label: str,
    numbered_test: list[tuple[str, ApprovedReport]],
) -> None:
    wb = openpyxl.Workbook()

    thin_side = Side(style="thin", color="BFBFBF")
    cell_border = Border(left=thin_side, right=thin_side, top=thin_side, bottom=thin_side)

    navy_fill = PatternFill("solid", fgColor="1F4E78")
    sub_fill = PatternFill("solid", fgColor="D9E1F2")
    zebra_fill = PatternFill("solid", fgColor="F9FAFC")
    white_fill = PatternFill("solid", fgColor="FFFFFF")
    note_fill = PatternFill("solid", fgColor="FFF9E6")

    title_font = Font(bold=True, size=13, color="1F4E78")
    section_font = Font(bold=True, size=11, color="1F4E78")
    header_font = Font(bold=True, size=10, color="FFFFFF")
    bold_font = Font(bold=True, size=10)
    body_font = Font(size=10)

    # --- Sheet 1: Rubrik ---
    ws_rub = wb.active
    ws_rub.title = "Rubrik"

    ws_rub["A1"] = f"LEMBAR PELABELAN INDEPENDEN TRIASE TIKET — {expert_label.upper()}"
    ws_rub["A1"].font = title_font
    ws_rub.merge_cells("A1:D1")

    instructions = [
        "Petunjuk Pengisian (Wajib Independen):",
        "1. Isi penilaian secara mandiri tanpa berdiskusi dengan pakar lain sebelum kedua lembar selesai dikumpulkan.",
        "2. Buka tab 'Pelabelan', baca setiap pesan laporan, lalu pilih Kategori, Dampak, dan Urgensi melalui menu dropdown.",
        "3. Nilai Prioritas (P1–P4) pada kolom F akan terhitung OTOMATIS oleh rumus Excel mengikuti Matriks ITIL 4 (Tabel 2.2) — jangan diubah manual.",
        "4. Bila pesan singkat dan tidak menyebut tenggat/cakupan eksplisit, nilai secara konservatif berdasarkan bukti teks yang tersedia.",
    ]
    for offset, line in enumerate(instructions, start=3):
        ws_rub[f"A{offset}"] = line
        ws_rub[f"A{offset}"].font = bold_font if offset == 3 else body_font
        ws_rub[f"A{offset}"].fill = note_fill
        ws_rub.merge_cells(f"A{offset}:D{offset}")
        ws_rub[f"A{offset}"].alignment = Alignment(wrap_text=True, vertical="center")

    # Table 3.2: Kategori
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
            c.alignment = Alignment(
                horizontal="center" if col_i == 1 else "left",
                vertical="top",
                wrap_text=True,
            )
        row_ptr += 1

    # Table 3.3: Dampak & Urgensi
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

    # Table 2.2: Matriks Prioritas
    row_ptr += 1
    ws_rub[f"A{row_ptr}"] = "Tabel 2.2 Matriks Prioritas ITIL 4 (Terhitung Otomatis di Tab Pelabelan)"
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

    # --- Sheet 2: Pelabelan ---
    ws = wb.create_sheet(title="Pelabelan")
    headers = [
        "id_tiket",
        "pesan_laporan",
        "kategori",
        "dampak",
        "urgensi",
        "prioritas_otomatis",
        "catatan_pakar",
    ]
    ws.append(headers)
    for col_i in range(1, len(headers) + 1):
        c = ws.cell(row=1, column=col_i)
        c.fill = navy_fill
        c.font = header_font
        c.border = cell_border
        c.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
    ws.row_dimensions[1].height = 24

    total = len(numbered_test)
    for row_idx, (tid, rep) in enumerate(numbered_test, start=2):
        ws.cell(row=row_idx, column=1, value=tid)
        ws.cell(row=row_idx, column=2, value=rep.pesan_anonim)
        ws.cell(row=row_idx, column=3, value="")
        ws.cell(row=row_idx, column=4, value="")
        ws.cell(row=row_idx, column=5, value="")
        ws.cell(row=row_idx, column=6, value=excel_itil_formula(row_idx))
        ws.cell(row=row_idx, column=7, value="")

        fill = zebra_fill if row_idx % 2 == 1 else white_fill
        for col_i in range(1, 8):
            c = ws.cell(row=row_idx, column=col_i)
            c.border = cell_border
            c.font = bold_font if col_i in (1, 6) else body_font
            c.fill = fill
            c.alignment = Alignment(
                vertical="top",
                horizontal="left" if col_i in (2, 7) else "center",
                wrap_text=True,
            )

    last_row = total + 1
    if total > 0:
        dv_kat = DataValidation(
            type="list",
            formula1='"software,hardware,jaringan,akun,printer"',
            allow_blank=True,
        )
        dv_kat.errorStyle = "stop"
        dv_kat.errorTitle = "Kategori tidak valid"
        dv_kat.error = "Pilih salah satu: software, hardware, jaringan, akun, atau printer."
        ws.add_data_validation(dv_kat)
        dv_kat.add(f"C2:C{last_row}")

        dv_lvl = DataValidation(
            type="list",
            formula1='"Rendah,Sedang,Tinggi"',
            allow_blank=True,
        )
        dv_lvl.errorStyle = "stop"
        dv_lvl.errorTitle = "Tingkat tidak valid"
        dv_lvl.error = "Pilih salah satu: Rendah, Sedang, atau Tinggi."
        ws.add_data_validation(dv_lvl)
        dv_lvl.add(f"D2:E{last_row}")

        # Conditional formatting for Priority column F
        prio_styles = [
            ("P1", "F8CBAD", "9C0006"),
            ("P2", "FCE4D6", "B45309"),
            ("P3", "FFF2CC", "7F6000"),
            ("P4", "E2EFDA", "274E13"),
        ]
        for label, bg_hex, fg_hex in prio_styles:
            ws.conditional_formatting.add(
                f"F2:F{last_row}",
                CellIsRule(
                    operator="equal",
                    formula=[f'"{label}"'],
                    fill=PatternFill("solid", fgColor=bg_hex),
                    font=Font(bold=True, color=fg_hex),
                ),
            )

    # Progress summary sidebar in I1:J6 (keeps A1:G{N+1} strictly rectangular)
    summary_rows = [
        ("Ringkasan Progres", expert_label),
        ("Total Laporan", total),
        ("Kategori Terisi", f'=COUNTIF(C2:C{max(2, last_row)},"<>")'),
        ("Dampak Terisi", f'=COUNTIF(D2:D{max(2, last_row)},"<>")'),
        ("Urgensi Terisi", f'=COUNTIF(E2:E{max(2, last_row)},"<>")'),
        ("Lengkap (3/3)", f'=COUNTIFS(C2:C{max(2, last_row)},"<>",D2:D{max(2, last_row)},"<>",E2:E{max(2, last_row)},"<>")'),
    ]
    for s_idx, (k, v) in enumerate(summary_rows, start=1):
        ck = ws.cell(row=s_idx, column=9, value=k)
        cv = ws.cell(row=s_idx, column=10, value=v)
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
            cv.font = bold_font
            cv.alignment = Alignment(horizontal="center")

    col_widths = {
        "A": 12,
        "B": 72,
        "C": 14,
        "D": 13,
        "E": 13,
        "F": 19,
        "G": 28,
        "H": 3,
        "I": 20,
        "J": 16,
    }
    for col_letter, width in col_widths.items():
        ws.column_dimensions[col_letter].width = width
    ws.freeze_panes = "A2"
    ws.auto_filter.ref = f"A1:G{max(2, last_row)}"

    path.parent.mkdir(parents=True, exist_ok=True)
    wb.save(path)


def build_arg_parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(
        description="Pisah ketat data dev/test WA dan buat lembar pelabelan Excel independen 2 pakar."
    )
    p.add_argument(
        "--input",
        type=Path,
        default=DEFAULT_WORK_DIR / "candidates_review.xlsx",
        help="File candidates_review.xlsx atau .csv yang sudah selesai direview.",
    )
    p.add_argument(
        "--out-dir",
        type=Path,
        default=DEFAULT_WORK_DIR / "final",
        help="Folder keluaran master CSV dan Excel pakar (di luar git).",
    )
    p.add_argument("--test-size", type=int, default=200)
    p.add_argument("--dev-size", type=int, default=30)
    p.add_argument("--seed", type=int, default=2027)
    p.add_argument(
        "--allow-partial",
        action="store_true",
        help="Izinkan membuat lembar uji coba meskipun jumlah lolos review masih < --test-size.",
    )
    p.add_argument(
        "--force-pii",
        action="store_true",
        help="Tetap lanjut meskipun masih ada peringatan pola email/HP/IP.",
    )
    return p


def main(argv: Optional[list[str]] = None) -> int:
    args = build_arg_parser().parse_args(argv)
    if not args.input.exists():
        print(f"[GALAT] File masukan tidak ditemukan: {args.input}", file=sys.stderr)
        return 1

    approved = load_approved_candidates(args.input)
    pii_warnings = check_residual_pii(approved)
    if pii_warnings:
        print("[PERINGATAN PII] Ditemukan potensi PII tersisa:")
        for w in pii_warnings[:20]:
            print(f"  - {w}")
        if not args.force_pii:
            print(
                "Perbaiki dulu di candidates_review.xlsx atau tambahkan ke custom_redact.json "
                "(gunakan --force-pii hanya jika yakin itu bukan PII).",
                file=sys.stderr,
            )
            return 1

    try:
        dev_split, test_split = split_disjoint(
            approved,
            test_size=args.test_size,
            dev_size=args.dev_size,
            seed=args.seed,
            allow_partial=args.allow_partial,
        )
    except ValueError as exc:
        print(f"[GALAT] {exc}", file=sys.stderr)
        return 1

    dev_csv = args.out_dir / "dev_prompt.csv"
    test_csv = args.out_dir / f"test_{len(test_split)}.csv"
    pakar1_xlsx = args.out_dir / "lembar-pakar-1.xlsx"
    pakar2_xlsx = args.out_dir / "lembar-pakar-2.xlsx"

    write_master_csv(dev_csv, "DEV", dev_split)
    numbered_test = write_master_csv(test_csv, "WA", test_split)
    write_expert_workbook(pakar1_xlsx, "Pakar 1 (IT Support)", numbered_test)
    write_expert_workbook(pakar2_xlsx, "Pakar 2 (IT Support)", numbered_test)

    print("\n=== Pembuatan Dataset & Lembar Pelabelan Pakar Selesai ===")
    print(f"  Total lolos review  : {len(approved)}")
    print(f"  Split dev/few-shot  : {len(dev_split)} -> {dev_csv}")
    print(f"  Split test luring   : {len(test_split)} -> {test_csv}")
    print(f"  Verifikasi disjoint : OK (0 irisan)")
    print(f"  Lembar Pakar 1      : {pakar1_xlsx}")
    print(f"  Lembar Pakar 2      : {pakar2_xlsx}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
