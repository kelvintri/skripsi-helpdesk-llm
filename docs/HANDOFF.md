# Konteks Handoff Proyek (Lanjut di Laptop Kantor)

Dokumen ini menyimpan status terkini repositori dan seluruh keputusan rancangan aplikasi yang sudah disepakati (terakhir diperbarui **18 Desember 2026**) agar sesi berikutnya di laptop kantor dapat langsung melanjutkan uji operasional bot Telegram/Gemini, penyempurnaan *few-shot* dari `dev_prompt.csv`, konsensus dan uji luring 200 sampel WA, serta deploy Coolify tanpa mengulang konteks.

## 1. Status proposal saat ini

- Commit basis proposal adalah `792212e` (`Lengkapi Bab IV Jadwal Kerja, Lampiran A-C, serta sinkronisasi Word dan LaTeX`).
- Seluruh bab proposal (`docs/proposal/bab-1-pendahuluan.md` sampai `docs/proposal/bab-4-jadwal-kerja.md`) dan lampiran (`docs/proposal/lampiran.md`) sudah lengkap dari sumber tunggal Markdown.
- Kedua keluaran sudah dibangun seragam dan lolos verifikasi:
  - `docs/proposal/proposal-ta.docx` (65 halaman, 42 referensi unik, Daftar Isi, Daftar Tabel 11 tabel, dan Daftar Gambar 1 gambar diperbarui via Word COM dengan field `TC`).
  - `docs/latex/proposal-ta.pdf` (68 halaman, dikompilasi XeLaTeX + Biber dengan `0 warnings`, `0 biber`, `0 overfull hbox`).
- Bagian yang masih menunggu data nyata penulis (sengaja tidak diisi otomatis):
  - `[[Nama Dosen Pembimbing Pendamping]]`, `[[Nama Kabag/Manager IT]]`, dan `[[bulan]] 2027` pada `docs/latex/main.tex`, `docs/latex/front/kata-pengantar.tex`, dan `docs/proposal/build_proposal_docx.py`.
  - Nilai contoh `{{Januari 2027}}`, `{{April 2027}}`, `{{3}}`, `{{2}}`, `{{200}}`, dan `{{12}}` pada Bab I, III, IV, dan Lampiran.
  - Tiga temuan LOW dari `humanizer/audit-001-2026-12-16.md` (`#17`–`#19`) belum diubah atas pilihan penulis.

## 2. Status dataset WhatsApp & pelabelan pakar (selesai s.d. tahap konsensus)

- Seluruh skrip pipeline lokal berada di repo pada `scripts/wa/` (commit `989946e`, pengujian unit `python -m unittest discover -s scripts/wa/tests -v` **7/7 lulus**):
  - `wa_adb_export.py` (ekspor semi-otomatis ADB/`uiautomator2` dengan *hard guard* XML).
  - `wa_parse_anonymize.py` (pemotongan episode dan anonimisasi lokal).
  - `wa_build_sheets.py` (split ketat *disjoint* `dev`/`test` seed `2027` + generator Excel pakar).
  - `wa_eval_agreement.py` (perhitungan Akurasi, *Macro*-F1, Cohen's $\kappa$, QWK, *confusion matrix*, generator lembar konsensus, dan finalisasi `--finalize` ke `ground_truth_200.csv`).
- Seluruh berkas data teranonimkan berada **di luar repo git** pada `D:\Project\skripsi\wa-data\final\` (disalin dari laptop kantor via Google Drive — **jangan** masukkan ke repo git):
  - `dev_prompt.csv` (30 sampel khusus perancangan *prompt/few-shot*, `DEV-001`..`DEV-030`, 0 irisan dengan data uji).
  - `test_200.csv` (200 sampel uji luring teranonimkan, `WA-001`..`WA-200`, 0 kebocoran PII).
  - `lembar-pakar-1-isi-selaras.xlsx` & `lembar-pakar-2-terisi.xlsx` (penilaian independen final kedua pakar, 200/200 lengkap).
  - `laporan-kesepakatan-pakar.md` & `laporan-kesepakatan-pakar.json` (metrik & *confusion matrix* siap kutip ke Bab IV).
  - `lembar-konsensus.xlsx` (sheet khusus **32 baris berbeda** berdampingan P1 vs P2 untuk diskusi konsensus).
  - `uji-triase-dev-30.xlsx` (catatan pra-analisis 30 sampel *dev*).
- **Hasil kesepakatan antarpakar (*upper bound* Bab IV, $N = 200$):**
  - **Kategori (5 kelas nominal):** Akurasi **94,5%** (189/200), *Macro*-F1 **0,9433**, Cohen's $\kappa$ = **0,9144** (beda 11 baris).
  - **Dampak (3 tingkat ordinal):** Akurasi **95,0%** (190/200), *Macro*-F1 **0,8011**, QWK = **0,7929** (beda 10 baris).
  - **Urgensi (3 tingkat ordinal):** Akurasi **93,0%** (186/200), *Macro*-F1 **0,9489**, QWK = **0,8975** (beda 14 baris).
  - **Prioritas ITIL 4 (4 tingkat ordinal):** Akurasi **95,5%** (191/200), *Macro*-F1 **0,8135**, QWK = **0,9127** (beda 9 baris).
  - **Sepakat penuh 4/4 dimensi:** **168/200 (84,0%)**; **32/200** baris menunggu pengisian konsensus.
- **Tindak lanjut paralel dataset:** Setelah 32 baris pada `lembar-konsensus.xlsx` selesai disepakati bersama Pakar 2, jalankan `python scripts/wa/wa_eval_agreement.py --finalize` untuk membentuk `ground_truth_200.csv`. Uji luring Gemini 200 sampel dijalankan setelah *prompt* & skema Fase 2 selesai agar memakai *prompt* yang identik dengan aplikasi operasional.

## 3. Keputusan rancangan aplikasi (terkunci)

Seluruh keputusan berikut sudah disepakati lewat sesi `/grill-me`:

1. **Lokasi kode dan package manager.** Aplikasi berada di subfolder `web/` di dalam repo ini menggunakan `pnpm`, terpisah rapi dari `docs/` agar konteks Docker Coolify bersih.
2. **Stack inti.** TanStack Start (`@tanstack/react-start` + Vite 8 + Nitro `node-server`) + TypeScript, PostgreSQL 16 + Drizzle ORM, Tailwind v4 + shadcn/ui (alias `@/lib/utils`), Better Auth (Drizzle adapter), `@google/genai`, Telegram Bot API berbasis *webhook* HTTPS, dan deployment Coolify di VPS.
3. **Aktivasi pelapor karyawan Telegram.** Melalui *invitation link* `https://t.me/<bot>?start=<kode>` yang dibuat dari dasbor web dalam satu tabel `invitations` dengan dua mode:
   - Kode sekali pakai per karyawan (`mode = 'single_user'`, `max_uses = 1`, nama dan lokasi/unit dapat diisi dulu di dasbor sehingga klik link langsung aktif).
   - Kode pakai-ulang per lokasi/unit (`mode = 'location_shared'`, *Head Office* atau nama *Site* proyek; karyawan klik link lalu bot meminta Nama sekali sebelum aktif).
   - Catatan keselarasan proposal: mekanisme *invitation link* ini belum tertulis eksplisit di `docs/proposal/bab-3-metode-penelitian.md`, tetapi selaras dengan pengelolaan akses pengguna oleh Kabag/Manager IT dan melindungi kuota *paid tier* Gemini API dari pihak luar.
4. **Autentikasi dan peran dasbor web.** Better Auth dengan Drizzle adapter (`emailAndPassword: { enabled: true, disableSignUp: true }`) untuk dua peran web (`it_support` dan `manager_it`). Penonaktifan akun (`isActive = false`) oleh Kabag/Manager IT langsung mencabut sesi aktif dan ditolak pada `databaseHooks.session.create.before` (sesuai `BB-11` dan `BB-12`).
5. **Mesin triase Gemini.** Model default `gemini-2.5-flash` lewat SDK resmi `@google/genai` dan variabel lingkungan `GEMINI_MODEL`. Keluaran terstruktur JSON 7 bidang (Tabel 3.4) divalidasi ulang dengan Zod di sisi server (`llmTriageOutputSchema`), prioritas `P1` sampai `P4` dihitung deterministik oleh matriks ITIL 4 di server (`computeItilPriority`), batas klarifikasi maksimal 2 putaran (`evaluateServerTriagePolicy`), dan hasil triase pesan pertama serta pascaklarifikasi disimpan terpisah pada `triage_snapshots` untuk analisis perbandingan berpasangan.
6. **Fallback galat Gemini API (`BB-12`).** Setelah retry terbatas habis atau *timeout*, galat dicatat pada `system_error_logs`, bot menampilkan tombol konfirmasi "Kirim sebagai Laporan Manual", tiket tersimpan dengan `triage_mode = 'manual_fallback'` dan prioritas sementara `P3`, lalu grup Telegram IT menerima notifikasi `[TRIASE MANUAL]` agar staf IT melengkapi label di dasbor.
7. **Format nomor tiket, status tiket, dan interaksi Telegram.** Nomor tiket tahunan atomik `TKT-YYYY-0001` (via tabel `ticket_sequences`), empat status tiket (`open` / Terbuka, `in_progress` / Diproses, `resolved` / Selesai, `cancelled` / Dibatalkan), tiga perintah bot (`/start`, `/status`, `/batal`), dan tiga tombol *inline keyboard* pada ringkasan draf (`Konfirmasi Kirim`, `Tambah Keterangan`, `Batalkan`).
8. **Data awal (`pnpm db:seed`).** Seed idempoten 3 akun awal PT XYZ (1 `manager_it` + 2 `it_support`) tanpa tiket *dummy* secara *default*; mendukung flag `-- --demo` bila butuh 5 tiket contoh P1–P4 saat pengembangan UI.
9. **Setup pengembangan lokal.** PostgreSQL 16 lewat `web/docker-compose.yml` (atau PostgreSQL 16 lokal) dan skrip dev `pnpm telegram:dev` (Fase 2) yang meneruskan `getUpdates` Telegram ke `POST /api/telegram/webhook` lokal beserta *header* `X-Telegram-Bot-Api-Secret-Token` sehingga jalur *webhook* asli teruji tanpa tunnel.
10. **Laporan dan evaluasi.** Fokus aplikasi operasional dulu ditambah ekspor CSV di halaman Laporan Kabag/Manager IT (mencakup data tiket dan pasangan triase pesan pertama vs pascaklarifikasi). Skrip uji luring 200 pesan WhatsApp dibuat setelah *prompt* Fase 2 stabil.

## 4. Progres & urutan eksekusi aplikasi

1. **[SELESAI — commit `a3e4385`] Fase 1 (Fondasi, DB, dan domain).**
   - Scaffold `web/` (TanStack Start + Nitro + Tailwind v4 + shadcn/ui + `docker-compose.yml` + `.env.example` + `vitest.config.ts`).
   - Skema Drizzle lengkap 12 tabel di `web/src/db/schema.ts` + migrasi SQL awal `web/drizzle/0000_military_captain_marvel.sql`.
   - Konfigurasi Better Auth (`web/src/lib/auth.ts`, `auth-client.ts`, route `/api/auth/$`) + `web/src/db/seed.ts` + `web/src/db/ticket-sequence.ts`.
   - Domain & aturan deterministik (`web/src/domain/triage.ts`, `ticket.ts`) + 21/21 unit test Vitest lulus.
2. **[SELESAI — commit `04b9dd7`] Fase 2 (Mesin triase Gemini dan Telegram webhook).**
   - Modul triase `@google/genai` (`web/src/server/triage/prompt.ts`, `gemini-client.ts`, `triage-service.ts`) dengan *prompt* modular Bab III Subbab 3.5.3, skema JSON 7 bidang Tabel 3.4, *timeout*, retry terbatas, dan fallback manual `P3`.
   - Integrasi Telegram Bot (`web/src/server/telegram/telegram-api.ts`, `telegram-messages.ts`, `invitation-service.ts`, `webhook-handler.ts`), endpoint `POST /api/telegram/webhook` dengan verifikasi `X-Telegram-Bot-Api-Secret-Token`, notifikasi grup IT (`[TIKET BARU]` / `[TRIASE MANUAL]`), notifikasi perubahan status ke pelapor, dan skrip dev `pnpm telegram:dev` (`web/scripts/telegram-dev.ts`).
3. **[SELESAI — commit `f0aa9c1`] Fase 3 (Dasbor web *IT Support* dan Kabag/Manager IT).**
   - Autentikasi `/login` Better Auth, layout responsif `AppShell` dengan guard sesi & peran (`/_app`), antrean tiket `/tickets` berfilter prioritas/kategori/status/mode triase + pencarian, detail tiket `/tickets/$ticketId` dengan perbandingan snapshot pesan pertama vs pascaklarifikasi, transkrip chat, koreksi triase deterministik ITIL 4 + audit log, serta pembaruan status + notifikasi Telegram.
   - Manajemen undangan Telegram `/invitations` (`single_user` & `location_shared` + daftar pelapor), manajemen pengguna web `/users` khusus `manager_it` (pencabutan sesi atomik saat deaktivasi + proteksi `403` bagi `it_support`), dan laporan layanan `/reports` + ekspor CSV UTF-8 BOM berpasangan `/api/reports/export`.
4. **[SELESAI — commit `31c3c36`] Fase 4 (Kesiapan deploy Coolify & verifikasi *black box* `BB-01`–`BB-12`).**
   - `web/Dockerfile` (multi-stage `node:24-alpine` + `pnpm@11.22.0` + non-root `USER node` + `HEALTHCHECK`), `web/.dockerignore`, dan endpoint `GET /api/health` (cek koneksi PostgreSQL).
   - Suite uji *black box* 1-to-1 `BB-01` sampai `BB-12` (`web/src/test/blackbox.test.ts`), total **8/8 file uji, 75/75 test Vitest lulus** terhadap PostgreSQL lokal, `pnpm typecheck` 0 galat, `pnpm build` lulus, dan verifikasi visual langsung di browser produksi `http://localhost:3000` (0 console error, 0 HTTP 4xx/5xx, RBAC 403 terverifikasi, sidebar sticky `h-screen` dan kolom tabel `/tickets` bersih di `1280x800`).

## 5. Panduan cepat lanjut di Laptop Kantor

1. **Sinkronisasi repositori dan dependensi:**
   - Jalankan `git pull origin main`, lalu `cd web && pnpm install` (catatan: `web/pnpm-workspace.yaml` sudah mengatur `minimumReleaseAge: 0` dan `allowBuilds.protobufjs: false` agar kompatibel dengan pnpm 11).
   - Pastikan `web/.env` sudah terisi `DATABASE_URL` PostgreSQL kantor, `BETTER_AUTH_SECRET`, serta kredensial nyata `GEMINI_API_KEY`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_BOT_USERNAME`, `TELEGRAM_WEBHOOK_SECRET`, dan `TELEGRAM_IT_GROUP_ID`.
   - Verifikasi lokal cepat: `pnpm db:migrate`, `pnpm db:seed` (atau `pnpm db:seed -- --demo` untuk data contoh), lalu `pnpm typecheck && pnpm test` (target: 8/8 file, 75/75 lulus).
2. **Uji langsung bot Telegram dan Gemini API:**
   - Jalankan `pnpm dev` pada terminal 1 dan `pnpm telegram:dev` pada terminal 2.
   - Masuk dasbor (`http://localhost:3000/login`), buat *invitation link* di `/invitations`, buka tautan di Telegram HP, uji alur laporan lengkap, laporan ambigu (klarifikasi maks. 2 putaran), konfirmasi draf, notifikasi grup IT, koreksi triase, serta pembaruan status.
3. **Kalibrasi *prompt* pada `dev_prompt.csv` dan uji luring 200 sampel WA (khusus laptop kantor):**
   - Catatan penting: saat Fase 2 dibangun di PC rumah, berkas `dev_prompt.csv` tidak ada di PC rumah sehingga 5 contoh *few-shot* di `web/src/server/triage/prompt.ts` disusun dari rubrik Tabel 3.2 dan 3.3 Bab III. Di laptop kantor, silakan selaraskan atau kalibrasi *few-shot* memakai 30 sampel `dev_prompt.csv` (tetap **nol** kebocoran dari `test_200.csv`).
   - Selesaikan diskusi konsensus **32 baris berbeda** pada `lembar-konsensus.xlsx` bersama Pakar 2, lalu jalankan `python scripts/wa/wa_eval_agreement.py --finalize` untuk membentuk `ground_truth_200.csv`.
   - Bangun skrip CLI evaluasi luring (misalnya `web/scripts/eval-triage.ts`) yang mengimpor langsung `runGeminiTriage` dari `web/src/server/triage/triage-service.ts` agar uji luring 200 sampel memakai *prompt*, skema JSON 7 bidang, dan matriks ITIL 4 yang 100% identik dengan aplikasi produksi.
4. **Deploy produksi ke VPS via Coolify:**
   - Setel Base Directory `/web`, Build Pack `Dockerfile`, port `3000`, health check `/api/health`, isi seluruh env produksi (`BETTER_AUTH_URL` HTTPS, `DATABASE_URL`, `GEMINI_API_KEY`, kredensial Telegram), jalankan `pnpm db:migrate` + `pnpm db:seed`, lalu daftarkan webhook HTTPS Telegram (`setWebhook` dengan `secret_token` sama dengan `TELEGRAM_WEBHOOK_SECRET`).
