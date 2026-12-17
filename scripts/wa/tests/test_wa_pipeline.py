"""Unit tests for local WhatsApp export guard, parser/anonymizer, and Excel builder."""

from __future__ import annotations

import json
import sys
import tempfile
import unittest
import zipfile
from pathlib import Path

import openpyxl

SCRIPTS_DIR = Path(__file__).resolve().parents[1]
if str(SCRIPTS_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPTS_DIR))

import wa_adb_export as adb_mod
import wa_build_sheets as sheet_mod
import wa_eval_agreement as eval_mod
import wa_parse_anonymize as parse_mod


class TestAdbHardGuard(unittest.TestCase):
    def test_destructive_labels_blocked(self) -> None:
        dangerous = [
            "Clear chat",
            "Delete chat",
            "Block",
            "Report",
            "Exit group",
            "Bersihkan chat",
            "Hapus chat",
            "Blokir",
        ]
        for lbl in dangerous:
            node = adb_mod.UiNode(
                text=lbl,
                content_desc="",
                resource_id="",
                package="com.whatsapp",
                class_name="android.widget.TextView",
                clickable=True,
                enabled=True,
                bounds=(0, 0, 100, 100),
            )
            self.assertTrue(node.is_destructive(), f"Harus memblokir {lbl!r}")
            with self.assertRaises(adb_mod.SafetyAbortError):
                adb_mod.assert_safe_node(node, "test")

    def test_safe_export_labels_allowed(self) -> None:
        safe = [
            "More options",
            "More",
            "Export chat",
            "Without media",
            "Copy to",
            "Files",
            "Save",
            "OK",
        ]
        for lbl in safe:
            node = adb_mod.UiNode(
                text=lbl,
                content_desc="",
                resource_id="",
                package="com.whatsapp",
                class_name="android.widget.TextView",
                clickable=True,
                enabled=True,
                bounds=(0, 0, 100, 100),
            )
            self.assertFalse(node.is_destructive(), f"Tidak boleh memblokir {lbl!r}")
            adb_mod.assert_safe_node(node, "test")


class TestWaParserAndAnonymizer(unittest.TestCase):
    def test_parse_12h_nnbsp_greeting_skip_and_media_handling(self) -> None:
        sample = "\n".join(
            [
                "3/10/26, 8:55\u202fAM - Messages and calls are end-to-end encrypted.",
                # Episode 1: Pure greeting -> IT replies -> employee gives multi-bubble report with PII
                "3/10/26, 9:00\u202fAM - Budi Santoso: Pagi mas Kelvin",
                "3/10/26, 9:01\u202fAM - Kelvin: Pagi mas, ada yang bisa dibantu?",
                "3/10/26, 9:02\u202fAM - Budi Santoso: Ini AutoCAD di laptop saya error terus gak bisa buka gambar",
                "3/10/26, 9:03\u202fAM - Budi Santoso: <Media omitted>",
                "3/10/26, 9:03\u202fAM - Budi Santoso: AnyDesk saya 123 456 789 pw nya Proyek2026! hubungi 0812-3456-7890",
                "3/10/26, 9:10\u202fAM - Kelvin: Baik saya remote ya",
                # Episode 2 (next morning): Pure thank-you closing -> must be skipped
                "3/11/26, 8:15\u202fAM - Budi Santoso: Makasih ya mas kemarin sudah aman",
                # Episode 3 (next day): Outbound IT -> must be skipped
                "3/12/26, 10:00\u202fAM - Kelvin: Mas laptop cadangan sudah siap diambil",
                "3/12/26, 10:05\u202fAM - Budi Santoso: Siap mas saya ke HO",
                # Episode 4 (3 days later): Media-only -> must be skipped
                "3/15/26, 2:00\u202fPM - Budi Santoso: <Media omitted>",
                # Episode 5 (5 days later): Direct substantive report with IP, UNC, email, and non-secret "password email"
                "3/20/26, 1:15\u202fPM - Budi Santoso: Min, password email budi@ptcontoh.co.id terkunci dan gak bisa akses \\\\192.168.10.5\\proyek dari 192.168.10.42. Kata Pak Agus urgent buat tender hari ini.",
            ]
        )

        with tempfile.TemporaryDirectory() as tmp:
            tmp_path = Path(tmp)
            raw_dir = tmp_path / "raw"
            raw_dir.mkdir()
            work_dir = tmp_path / "work"
            work_dir.mkdir()

            # Write as .zip to test in-memory zip extraction too
            zip_path = raw_dir / "WhatsApp Chat with Budi Santoso.zip"
            with zipfile.ZipFile(zip_path, "w") as zf:
                zf.writestr("WhatsApp Chat with Budi Santoso.txt", sample)

            (work_dir / "custom_redact.json").write_text(
                json.dumps(
                    {
                        "company_names": ["PT Contoh Jaya"],
                        "site_project_names": ["Site Nusa Dua"],
                        "it_staff_names": ["Kelvin"],
                        "person_names": [],
                        "internal_domains": ["ptcontoh.co.id"],
                        "extra_replacements": {},
                    }
                ),
                encoding="utf-8",
            )

            candidates, stats = parse_mod.run_pipeline(
                raw_dir=raw_dir,
                work_dir=work_dir,
                explicit_self=["Kelvin"],
                date_format=None,
                episode_gap_hours=12.0,
                next_day_gap_hours=4.0,
                burst_gap_minutes=15.0,
                min_chars=8,
            )

            self.assertEqual(len(candidates), 2)
            self.assertEqual(stats["skip_closing_or_thanks"], 1)
            self.assertEqual(stats["skip_outbound_it"], 1)
            self.assertEqual(stats["skip_media_only"], 1)

            first = candidates[0].pesan_anonim
            self.assertIn("AutoCAD", first)
            self.assertIn("[lampiran]", first)
            self.assertIn("[ID_REMOTE]", first)
            self.assertIn("[KATA_SANDI]", first)
            self.assertIn("[NO_TELP]", first)
            self.assertNotIn("123 456 789", first)
            self.assertNotIn("Proyek2026!", first)
            self.assertNotIn("0812-3456-7890", first)

            second = candidates[1].pesan_anonim
            self.assertIn("password email", second.lower())
            self.assertIn("[EMAIL]", second)
            self.assertIn("[ALAMAT_SERVER]", second)
            self.assertIn("[IP_INTERNAL]", second)
            self.assertNotIn("192.168.10.42", second)
            self.assertIn("CEK_NAMA(Pak Agus)", candidates[1].pii_audit_flag)

    def test_pin_nickname_vs_technical_pin(self) -> None:
        custom_dict = {
            "company_names": [],
            "site_project_names": [],
            "it_staff_names": ["kelvin", "kelv", "kevin", "kev", "vin", "pin"],
            "person_names": [],
            "internal_domains": [],
            "extra_replacements": {},
        }
        # Nickname "Pin" before CamelCase software name must NOT corrupt "AutoCAD" into [KATA_SANDI]
        anon1, _ = parse_mod.anonymize_text(
            "Pinnn AutoCAD saya gak bisa dibuka, tolong cek ya vinnn",
            custom_dict=custom_dict,
            auto_person_terms=[],
            auto_it_terms=[],
        )
        self.assertIn("AutoCAD", anon1)
        self.assertNotIn("[KATA_SANDI]", anon1)
        self.assertEqual(anon1.count("[STAF_IT]"), 2)

        # Technical "lupa pin laptop" must NOT replace "pin" with [STAF_IT]
        anon2, _ = parse_mod.anonymize_text(
            "Kev, saya lupa pin laptop kantor",
            custom_dict=custom_dict,
            auto_person_terms=[],
            auto_it_terms=[],
        )
        self.assertIn("lupa pin laptop", anon2.lower())
        self.assertTrue(anon2.startswith("[STAF_IT],"))

        # Actual numeric PIN must be redacted as [KATA_SANDI]
        anon3, _ = parse_mod.anonymize_text(
            "Kelv pin nya 654321",
            custom_dict=custom_dict,
            auto_person_terms=[],
            auto_it_terms=[],
        )
        self.assertIn("[STAF_IT]", anon3)
        self.assertIn("[KATA_SANDI]", anon3)
        self.assertNotIn("654321", anon3)

        # Currency nominal redacted as [NOMINAL]
        anon4, _ = parse_mod.anonymize_text(
            "Excel error waktu cetak RAB Rp. 150.000.000",
            custom_dict=custom_dict,
            auto_person_terms=[],
            auto_it_terms=[],
        )
        self.assertIn("[NOMINAL]", anon4)
        self.assertNotIn("150.000.000", anon4)


class TestSheetBuilder(unittest.TestCase):
    def test_itil_matrix_and_disjoint_excel(self) -> None:
        self.assertEqual(sheet_mod.compute_itil_priority("Tinggi", "Tinggi"), "P1")
        self.assertEqual(sheet_mod.compute_itil_priority("Tinggi", "Sedang"), "P2")
        self.assertEqual(sheet_mod.compute_itil_priority("Sedang", "Tinggi"), "P2")
        self.assertEqual(sheet_mod.compute_itil_priority("Tinggi", "Rendah"), "P3")
        self.assertEqual(sheet_mod.compute_itil_priority("Sedang", "Sedang"), "P3")
        self.assertEqual(sheet_mod.compute_itil_priority("Rendah", "Tinggi"), "P3")
        self.assertEqual(sheet_mod.compute_itil_priority("Sedang", "Rendah"), "P4")
        self.assertEqual(sheet_mod.compute_itil_priority("Rendah", "Sedang"), "P4")
        self.assertEqual(sheet_mod.compute_itil_priority("Rendah", "Rendah"), "P4")

        approved = [
            sheet_mod.ApprovedReport(
                cand_id=f"CAND-{i:03d}",
                source_anon_id=f"CHAT-{(i % 5) + 1:03d}",
                bulan="2026-06",
                pesan_anonim=f"AutoCAD error saat buka file proyek ke-{i}",
            )
            for i in range(1, 31)
        ]

        dev_split, test_split = sheet_mod.split_disjoint(
            approved, test_size=20, dev_size=10, seed=2027
        )
        self.assertEqual(len(test_split), 20)
        self.assertEqual(len(dev_split), 10)
        self.assertTrue({r.cand_id for r in dev_split}.isdisjoint({r.cand_id for r in test_split}))

        with tempfile.TemporaryDirectory() as tmp:
            out_dir = Path(tmp)
            numbered = sheet_mod.write_master_csv(out_dir / "test_20.csv", "WA", test_split)
            xlsx = out_dir / "lembar-pakar-1.xlsx"
            sheet_mod.write_expert_workbook(xlsx, "Pakar 1", numbered)

            wb = openpyxl.load_workbook(xlsx)
            self.assertEqual(wb.sheetnames, ["Rubrik", "Pelabelan"])
            ws = wb["Pelabelan"]
            self.assertEqual(ws["A2"].value, "WA-001")
            self.assertEqual(ws["F2"].value, sheet_mod.excel_itil_formula(2))
            self.assertEqual(ws["J2"].value, 20)


class TestAgreementAndConsensus(unittest.TestCase):
    def test_metrics_symmetry_and_qwk_penalty(self) -> None:
        # Exact agreement -> 1.0
        y = ["Rendah", "Sedang", "Tinggi", "Rendah", "Sedang"]
        self.assertAlmostEqual(eval_mod.compute_qwk(y, y, eval_mod.ORDINAL_DU_LABELS), 1.0)
        self.assertAlmostEqual(eval_mod.compute_cohen_kappa(y, y, eval_mod.ORDINAL_DU_LABELS), 1.0)

        # Far disagreement (Rendah vs Tinggi) penalized more heavily than adjacent (Rendah vs Sedang)
        y_ref = ["Rendah", "Rendah", "Sedang", "Sedang", "Tinggi", "Tinggi"]
        y_adj = ["Sedang", "Rendah", "Sedang", "Sedang", "Tinggi", "Tinggi"]
        y_far = ["Tinggi", "Rendah", "Sedang", "Sedang", "Tinggi", "Tinggi"]
        qwk_adj = eval_mod.compute_qwk(y_ref, y_adj, eval_mod.ORDINAL_DU_LABELS)
        qwk_far = eval_mod.compute_qwk(y_ref, y_far, eval_mod.ORDINAL_DU_LABELS)
        self.assertGreater(qwk_adj, qwk_far)

        # Macro-F1 and QWK must be symmetric between rater 1 and rater 2
        f1_12, _ = eval_mod.compute_macro_f1(y_ref, y_adj, eval_mod.ORDINAL_DU_LABELS)
        f1_21, _ = eval_mod.compute_macro_f1(y_adj, y_ref, eval_mod.ORDINAL_DU_LABELS)
        self.assertAlmostEqual(f1_12, f1_21)
        self.assertAlmostEqual(qwk_adj, eval_mod.compute_qwk(y_adj, y_ref, eval_mod.ORDINAL_DU_LABELS))

    def test_consensus_generation_and_finalize_roundtrip(self) -> None:
        reports = [
            sheet_mod.ApprovedReport("C-1", "CHAT-1", "2026-06", "AutoCAD error minta lisensi"),
            sheet_mod.ApprovedReport("C-2", "CHAT-2", "2026-06", "Laptop lemot dari tadi"),
            sheet_mod.ApprovedReport("C-3", "CHAT-3", "2026-06", "Wi-Fi ruang teknik mati semua"),
        ]
        numbered = [(f"WA-00{i}", r) for i, r in enumerate(reports, start=1)]

        with tempfile.TemporaryDirectory() as tmp:
            out_dir = Path(tmp)
            p1_path = out_dir / "p1.xlsx"
            p2_path = out_dir / "p2.xlsx"
            sheet_mod.write_expert_workbook(p1_path, "Pakar 1", numbered)
            sheet_mod.write_expert_workbook(p2_path, "Pakar 2", numbered)

            # Fill P1 and P2: WA-001 agrees, WA-002 differs in Kategori, WA-003 differs in Dampak
            p1_data = [
                ("software", "Rendah", "Sedang", "Lisensi"),
                ("hardware", "Rendah", "Sedang", "Indikasi SSD/RAM"),
                ("jaringan", "Tinggi", "Tinggi", "Satu ruang teknik"),
            ]
            p2_data = [
                ("software", "Rendah", "Sedang", "Lisensi"),
                ("software", "Rendah", "Sedang", "OS lambat"),
                ("jaringan", "Sedang", "Tinggi", "Sebagian staf"),
            ]
            for path, data in ((p1_path, p1_data), (p2_path, p2_data)):
                wb = openpyxl.load_workbook(path)
                ws = wb["Pelabelan"]
                for idx, (k, d, u, note) in enumerate(data, start=2):
                    ws.cell(idx, 3, k)
                    ws.cell(idx, 4, d)
                    ws.cell(idx, 5, u)
                    ws.cell(idx, 7, note)
                wb.save(path)

            # Run analyze CLI
            rc = eval_mod.main(["--pakar1", str(p1_path), "--pakar2", str(p2_path), "--out-dir", str(out_dir)])
            self.assertEqual(rc, 0)
            cons_xlsx = out_dir / "lembar-konsensus.xlsx"
            self.assertTrue(cons_xlsx.exists())
            self.assertTrue((out_dir / "laporan-kesepakatan-pakar.md").exists())
            self.assertTrue((out_dir / "laporan-kesepakatan-pakar.json").exists())

            # Inspect generated consensus sheet: only 2 disagreed rows (WA-002, WA-003)
            wb_c = openpyxl.load_workbook(cons_xlsx)
            ws_c = wb_c["Konsensus"]
            self.assertEqual(ws_c.cell(2, 1).value, "WA-002")
            self.assertEqual(ws_c.cell(3, 1).value, "WA-003")
            self.assertIsNone(ws_c.cell(4, 1).value)
            # Agreed dimensions prefilled, disagreed left blank (openpyxl loads empty cells as None)
            self.assertIsNone(ws_c.cell(2, 14).value)  # Kategori differs
            self.assertEqual(ws_c.cell(2, 15).value, "Rendah")  # Dampak agrees
            self.assertEqual(ws_c.cell(3, 14).value, "jaringan")  # Kategori agrees
            self.assertIsNone(ws_c.cell(3, 15).value)  # Dampak differs

            # Finalize must fail before blank cells are filled
            rc_fail = eval_mod.main(
                ["--finalize", "--pakar1", str(p1_path), "--pakar2", str(p2_path), "--out-dir", str(out_dir)]
            )
            self.assertEqual(rc_fail, 1)

            # Fill the 2 missing consensus decisions and finalize
            ws_c.cell(2, 14, "software")
            ws_c.cell(2, 18, "Sepakat indikasi OS/aplikasi")
            ws_c.cell(3, 15, "Tinggi")
            ws_c.cell(3, 18, "Seluruh ruang teknik terdampak")
            wb_c.save(cons_xlsx)

            rc_ok = eval_mod.main(
                ["--finalize", "--pakar1", str(p1_path), "--pakar2", str(p2_path), "--out-dir", str(out_dir)]
            )
            self.assertEqual(rc_ok, 0)
            gt_csv = out_dir / "ground_truth_3.csv"
            self.assertTrue(gt_csv.exists())
            text = gt_csv.read_text(encoding="utf-8-sig")
            self.assertIn("WA-001", text)
            self.assertIn("sepakat_awal", text)
            self.assertIn("konsensus", text)
            self.assertIn("WA-003,Wi-Fi ruang teknik mati semua,jaringan,Tinggi,Tinggi,P1,konsensus", text)


if __name__ == "__main__":
    unittest.main()
