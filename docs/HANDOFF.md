# Konteks Handoff Proyek

Dokumen ini menyimpan status terkini repositori, hasil evaluasi luring 200 sampel WA, keputusan arsitektur aplikasi, dan panduan deploy Coolify (terakhir diperbarui **18 Desember 2026**).

## 1. Status proposal saat ini

- Commit basis proposal adalah `792212e` (`Lengkapi Bab IV Jadwal Kerja, Lampiran A-C, serta sinkronisasi Word dan LaTeX`).
- Seluruh bab proposal (`docs/proposal/bab-1-pendahuluan.md` sampai `docs/proposal/bab-4-jadwal-kerja.md`) dan lampiran (`docs/proposal/lampiran.md`) lengkap dari sumber tunggal Markdown.
- Kedua keluaran sudah dibangun seragam dan lolos verifikasi:
  - `docs/proposal/proposal-ta.docx` (65 halaman, 42 referensi unik, Daftar Isi, Daftar Tabel 11 tabel, dan Daftar Gambar 1 gambar diperbarui via Word COM dengan field `TC`).
  - `docs/latex/proposal-ta.pdf` (68 halaman, dikompilasi XeLaTeX + Biber dengan `0 warnings`, `0 biber`, `0 overfull hbox`).
- Bagian yang masih menunggu data nyata penulis (sengaja tidak diisi otomatis):
  - `[[Nama Dosen Pembimbing Pendamping]]`, `[[Nama Kabag/Manager IT]]`, dan `[[bulan]] 2027` pada `docs/latex/main.tex`, `docs/latex/front/kata-pengantar.tex`, dan `docs/proposal/build_proposal_docx.py`.
  - Nilai contoh `{{Januari 2027}}`, `{{April 2027}}`, `{{3}}`, `{{2}}`, `{{200}}`, dan `{{12}}` pada Bab I, III, IV, dan Lampiran.
  - Tiga temuan LOW dari `humanizer/audit-001-2026-12-16.md` (`#17`–`#19`) belum diubah atas pilihan penulis.

## 2. Status dataset WhatsApp & hasil evaluasi luring (SELESAI)

- Seluruh skrip pipeline lokal berada di `scripts/wa/` (commit `989946e`, unit test **7/7 lulus**).
- Seluruh berkas data teranonimkan dan laporan evaluasi berada **di luar repo git** pada `D:\Project\skripsi\wa-data\` (**jangan** masukkan ke repo git):
  - `final/dev_prompt.csv` (30 sampel kalibrasi *prompt*, nol irisan data uji).
  - `final/test_200.csv` & `final/ground_truth_200.csv` (200 sampel teranonimkan: 168 sepakat awal + 32 hasil konsensus; distribusi prioritas: P4 175, P3 16, P2 8, P1 1).
  - `final/laporan-kesepakatan-pakar.md` & `.json` (batas atas antarpakar).
  - `final/laporan-perbandingan-3-model.md` (tabel perbandingan lengkap 3 model + token + estimasi biaya untuk Bab IV).
  - `eval-test-200/`, `eval-test-200-gemini-3.5-flash/`, `eval-test-200-gemini-3.8-flash/` (prediksi CSV, mismatch CSV, laporan Markdown/JSON).
- **Ringkasan hasil evaluasi luring ($N = 200$, *prompt* beku terkalibrasi dari `dev_prompt.csv`, 0% *fallback* pada seluruh 600 panggilan):**

| Metrik ($N = 200$) | Batas Atas Antarpakar | `gemini-3.5-flash-lite` (Dipilih) | `gemini-3.5-flash` | `gemini-3.8-flash` |
|---|---:|---:|---:|---:|
| Kategori (Akurasi / *Macro*-F1 / $\kappa$) | 94,5% / 0,9433 / 0,9144 | **97,5% / 0,9633 / 0,9606** | 95,0% / 0,9424 / 0,9188 | 96,0% / 0,9494 / 0,9354 |
| Dampak (Akurasi / QWK) | 95,0% / 0,7929 | 90,0% / 0,3798 | 90,0% / 0,3496 | **91,0% / 0,4419** |
| Urgensi (Akurasi / QWK) | 93,0% / 0,8975 | 65,5% / 0,5126 | 61,0% / 0,2173 | **80,0% / 0,6410** |
| Prioritas ITIL 4 (Akurasi / QWK) | 95,5% / 0,9127 | **88,0% / 0,4046** | 87,0% / 0,2528 | **88,0%** / 0,2846 |
| Cocok Penuh 4/4 (K/D/U/P) | 84,0% (168/200) | 60,0% (120/200) | 53,0% (106/200) | **72,5% (145/200)** |
| Pemicuan Klarifikasi Giliran 1 | - | 98,0% (196/200) | 95,5% (191/200) | 99,5% (199/200) |
| Latensi mean / p95 / maks (ms) | - | **806 / 1.071 / 1.567** | 6.945 / 9.999 / 16.082 | 6.495 / 11.396 / 61.238 |
| Estimasi biaya / 1 panggilan (tarif 2027) | - | **\$0,0010 (1,0x)** | \$0,0163 (16,3x) | \$0,0077 (7,7x) |

- **Keputusan model produksi (terkunci):** **`gemini-3.5-flash-lite`** menggantikan `gemini-2.5-flash` (yang mengembalikan `404 NOT_FOUND` pada API *live*). Model ini unggul pada Kategori, Prioritas ITIL 4, deteksi `Urgensi Tinggi` (5/12 vs 1/12), latensi 8x lebih cepat (< 1,1 detik p95), serta biaya 7,7x sampai 16,3x lebih hemat (~<\$0,50/tahun untuk volume historis PT XYZ).

## 3. Keputusan rancangan aplikasi (terkunci)

1. **Lokasi kode dan package manager.** Subfolder `web/` memakai `pnpm`, terpisah dari `docs/` untuk konteks Docker Coolify yang bersih.
2. **Stack inti.** TanStack Start (`@tanstack/react-start` + Vite 8 + Nitro `node-server`) + TypeScript, PostgreSQL 16 + Drizzle ORM, Tailwind v4 + shadcn/ui (alias `@/lib/utils`), Better Auth (Drizzle adapter dengan `baseURL` & `trustedOrigins`), `@google/genai`, Telegram Bot API berbasis *webhook* HTTPS, dan deployment Coolify di VPS.
3. **Aktivasi pelapor karyawan Telegram.** Melalui *invitation link* `https://t.me/<bot>?start=<kode>` (`single_user` sekali pakai dan `location_shared` pakai-ulang per lokasi/unit).
4. **Autentikasi dan peran dasbor web.** Better Auth (`disableSignUp: true`) untuk `it_support` dan `manager_it`, dengan pencabutan sesi atomik dan penolakan login untuk akun `isActive = false`.
5. **Mesin triase Gemini.** Model bawaan **`gemini-3.5-flash-lite`** via `@google/genai`, *prompt* modular 7.404 karakter terkalibrasi dari `dev_prompt.csv`, validasi Zod 7 bidang (Tabel 3.4), prioritas ITIL 4 deterministik (Tabel 2.2), klarifikasi maks. 2 putaran, dan perekaman terpisah `triage_snapshots` (`first_message` vs `post_clarification`).
6. **Fallback galat Gemini API (`BB-12`).** Retry terbatas + log ke `system_error_logs` + opsi kirim manual (`triage_mode = 'manual_fallback'`, prioritas sementara `P3`, notifikasi `[TRIASE MANUAL]` ke grup IT).
7. **Format tiket dan interaksi Telegram.** Nomor tiket atomik `TKT-YYYY-0001`, 4 status (`open`, `in_progress`, `resolved`, `cancelled`), perintah `/start`, `/status`, `/batal`, serta 3 tombol *inline keyboard* (`Konfirmasi Kirim`, `Tambah Keterangan`, `Batalkan`).
8. **Skrip operasional produksi & evaluasi luring.**
   - `pnpm build:ops` membundel `ops/migrate.cjs`, `ops/seed.cjs`, dan `ops/register-webhook.cjs` (mandiri tanpa `tsx`/`drizzle-kit` di container produksi).
   - `web/Dockerfile` menjalankan `node ops/migrate.cjs` otomatis saat startup container sebelum `exec node .output/server/index.mjs`.
   - `pnpm eval:triage` menjalankan evaluasi luring produksi dengan checkpoint `--resume`, `--timeout-ms`, `--dry-run`, dan pagar anti-kebocoran.

## 4. Progres keseluruhan & langkah berikutnya

1. **[SELESAI]** Fase 1–4 `web/` + kalibrasi *prompt* `dev_prompt.csv` + CLI evaluasi luring + uji *live* lokal penuh (dasbor IT Support & Manager IT, bot Telegram, klarifikasi 1 putaran, notifikasi grup `Notifikasi Helpdesk IT`, 10/10 berkas atau **86/86 uji Vitest lulus** terhadap PostgreSQL 16 lokal).
2. **[SELESAI]** Evaluasi luring 200 sampel WA terhadap 3 model Gemini + analisis biaya token.
3. **[BERIKUTNYA] Deploy produksi ke VPS via Coolify.** Ikuti langkah demi langkah di `docs/DEPLOY_COOLIFY.md`, lalu jalankan uji coba operasional bersama karyawan & tim IT PT XYZ untuk mengumpulkan data:
   - Evaluasi Tahap 2 (perbandingan berpasangan `first_message` vs `post_clarification` dari ekspor CSV `/reports`).
   - Pengujian UAT (Tabel 3.7) dan kuesioner SUS (12 responden).
4. **[BERIKUTNYA] Finalisasi naskah Proposal / Bab IV–V Skripsi.** Isi placeholder `[[...]]` dan `{{...}}` saat menjelang ujian, lalu bangkitkan ulang `proposal-ta.docx` dan `proposal-ta.pdf` secara seragam.
