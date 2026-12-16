# Konteks Handoff Proyek (Lanjut di Laptop Kantor)

Dokumen ini menyimpan status terkini repositori dan seluruh keputusan rancangan aplikasi yang sudah disepakati pada 16 Desember 2026 agar sesi berikutnya di laptop kantor dapat langsung melanjutkan eksekusi tanpa mengulang diskusi arsitektur.

## 1. Status proposal saat ini

- Commit terbaru sebelum handoff ini adalah `792212e` (`Lengkapi Bab IV Jadwal Kerja, Lampiran A-C, serta sinkronisasi Word dan LaTeX`).
- Seluruh bab proposal (`docs/proposal/bab-1-pendahuluan.md` sampai `docs/proposal/bab-4-jadwal-kerja.md`) dan lampiran (`docs/proposal/lampiran.md`) sudah lengkap dari sumber tunggal Markdown.
- Kedua keluaran sudah dibangun seragam dan lolos verifikasi:
  - `docs/proposal/proposal-ta.docx` (65 halaman, 42 referensi unik, Daftar Isi, Daftar Tabel 11 tabel, dan Daftar Gambar 1 gambar diperbarui via Word COM dengan field `TC`).
  - `docs/latex/proposal-ta.pdf` (68 halaman, dikompilasi XeLaTeX + Biber dengan `0 warnings`, `0 biber`, `0 overfull hbox`).
- Bagian yang masih menunggu data nyata penulis (sengaja tidak diisi otomatis):
  - `[[Nama Dosen Pembimbing Pendamping]]`, `[[Nama Kabag/Manager IT]]`, dan `[[bulan]] 2027` pada `docs/latex/main.tex`, `docs/latex/front/kata-pengantar.tex`, dan `docs/proposal/build_proposal_docx.py`.
  - Nilai contoh `{{Januari 2027}}`, `{{April 2027}}`, `{{3}}`, `{{2}}`, `{{200}}`, dan `{{12}}` pada Bab I, III, IV, dan Lampiran.
  - Tiga temuan LOW dari `humanizer/audit-001-2026-12-16.md` (`#17`–`#19`) belum diubah atas pilihan penulis.

## 2. Keputusan rancangan aplikasi (terkunci)

Seluruh keputusan berikut sudah disepakati lewat sesi `/grill-me` dan siap langsung dikodekan:

1. **Lokasi kode dan package manager.** Aplikasi berada di subfolder `web/` di dalam repo ini menggunakan `pnpm`, terpisah rapi dari `docs/` agar konteks Docker Coolify bersih.
2. **Stack inti.** TanStack Start + TypeScript, PostgreSQL + Drizzle ORM, shadcn/ui, Better Auth (Drizzle adapter), `@google/genai`, Telegram Bot API berbasis *webhook* HTTPS, dan deployment Coolify di VPS.
3. **Aktivasi pelapor karyawan Telegram.** Melalui *invitation link* `https://t.me/<bot>?start=<kode>` yang dibuat dari dasbor web dalam satu tabel `invitations` dengan dua mode:
   - Kode sekali pakai per karyawan (`max_uses = 1`, nama dan lokasi/unit dapat diisi dulu di dasbor sehingga klik link langsung aktif).
   - Kode pakai-ulang per lokasi/unit (*Head Office* atau nama *Site* proyek; karyawan klik link lalu bot meminta Nama sekali sebelum aktif).
   - Catatan keselarasan proposal: mekanisme *invitation link* ini belum tertulis eksplisit di `docs/proposal/bab-3-metode-penelitian.md`, tetapi selaras dengan pengelolaan akses pengguna oleh Kabag/Manager IT dan melindungi kuota paid tier Gemini API dari pihak luar.
4. **Autentikasi dan peran dasbor web.** Better Auth dengan Drizzle adapter (email + password, tanpa registrasi publik) untuk dua peran web (`it_support` dan `manager_it`). Penonaktifan akun oleh Kabag/Manager IT langsung mencabut sesi aktif dan menolak login ulang (sesuai `BB-11` dan `BB-12`).
5. **Mesin triase Gemini.** Model default `gemini-2.5-flash` lewat SDK resmi `@google/genai` dan variabel lingkungan `GEMINI_MODEL`. Keluaran terstruktur JSON 7 bidang (Tabel 3.4) divalidasi ulang dengan Zod di sisi server, prioritas `P1` sampai `P4` dihitung deterministik oleh matriks ITIL 4 di server, batas klarifikasi maksimal 2 putaran, dan hasil triase pesan pertama serta pascaklarifikasi disimpan terpisah di basis data untuk analisis perbandingan.
6. **Fallback galat Gemini API (`BB-12`).** Setelah retry terbatas habis atau *timeout*, galat dicatat pada log sistem, bot menampilkan tombol konfirmasi "Kirim sebagai Laporan Manual", tiket tersimpan dengan `triage_mode = 'manual_fallback'` dan prioritas sementara `P3`, lalu grup Telegram IT menerima notifikasi `[TRIASE MANUAL]` agar staf IT melengkapi label di dasbor.
7. **Status tiket dan interaksi Telegram.** Empat status tiket (`open` / Terbuka, `in_progress` / Diproses, `resolved` / Selesai, `cancelled` / Dibatalkan), tiga perintah bot (`/start`, `/status`, `/batal`), dan tiga tombol *inline keyboard* pada ringkasan draf (`Konfirmasi Kirim`, `Tambah Keterangan`, `Batalkan`).
8. **Setup pengembangan lokal.** PostgreSQL lokal lewat `web/docker-compose.yml` dan skrip dev `pnpm telegram:dev` yang meneruskan `getUpdates` Telegram ke `POST /api/telegram/webhook` lokal beserta *header* `X-Telegram-Bot-Api-Secret-Token` sehingga jalur *webhook* asli teruji tanpa tunnel.
9. **Laporan dan evaluasi.** Fokus aplikasi operasional dulu ditambah ekspor CSV di halaman Laporan Kabag/Manager IT (mencakup data tiket dan pasangan triase pesan pertama vs pascaklarifikasi). Skrip uji luring 200 pesan WhatsApp dibuat terpisah nanti saat dataset sudah siap.

## 3. Urutan eksekusi aplikasi (siap dijalankan)

1. **Fase 1 (Fondasi, DB, dan domain).** Scaffold `web/` (TanStack Start + shadcn/ui + `docker-compose.yml`), skema Drizzle lengkap (`users`/Better Auth, `invitations`, `telegram_reporters`, `triage_sessions`, `tickets`, `triage_snapshots`, `ticket_corrections`, `system_error_logs`), tipe domain + skema Zod 7 bidang + matriks ITIL 4 deterministik beserta unit test.
2. **Fase 2 (Mesin triase Gemini dan Telegram webhook).** Modul triase `@google/genai` + retry + fallback manual, *state machine* percakapan klarifikasi maksimal 2 putaran, endpoint `POST /api/telegram/webhook` dengan verifikasi `secret_token`, notifikasi grup IT, notifikasi perubahan status, dan skrip `pnpm telegram:dev`.
3. **Fase 3 (Dasbor web *IT Support* dan Kabag/Manager IT).** Login Better Auth + guard peran, antrean tiket berfilter prioritas/kategori/status, halaman detail tiket + riwayat klarifikasi + formulir koreksi triase dengan hitung ulang ITIL dan log audit, manajemen undangan Telegram, manajemen akun pengguna, serta halaman laporan + ekspor CSV.
4. **Fase 4 (Kesiapan deploy Coolify dan uji *black box*).** `web/Dockerfile`, *health check* endpoint, dan verifikasi seluruh skenario `BB-01` sampai `BB-12` pada lingkungan lokal.

## 4. Rencana pengumpulan 200 data WhatsApp (opsional paralel di laptop kantor)

- Kondisi nyata di PT XYZ adalah HP penulis **Android** dan laporan masuk tersebar di **chat per individu** (bercampur dengan chat pribadi).
- Jangan memakai agen browser AI pada `web.whatsapp.com` karena berisiko mengirim PII mentah ke layanan AI sebelum anonimisasi serta melanggar ketentuan WhatsApp.
- Rencana alat bantu 100% lokal offline (simpan hasil ekspor mentah di luar folder repo git):
  1. `wa_adb_export.py` memakai ADB `uiautomator dump` berbasis teks XML persis (`Opsi lainnya`/`More options` -> `Lainnya`/`More` -> `Ekspor chat`/`Export chat` -> `Tanpa media`/`Without media`) dengan *hard guard* menolak `Bersihkan`/`Clear`/`Hapus`/`Delete`/`Blokir`, mendukung mode semi-auto (buka chat karyawan di HP lalu tekan `Enter`) dan mode batch (`contacts.txt`).
  2. `wa_parse_anonymize.py` untuk menggabungkan rentetan pesan awal pelapor, menyaring salam kosong, menganonimkan nama/HP/email/IP/sandi secara lokal, dan mengeluarkan CSV siap pelabelan independen 2 pakar.
- Info yang perlu dikonfirmasi di laptop kantor sebelum menulis `wa_adb_export.py`: apakah WhatsApp biasa atau WhatsApp Business, bahasa Indonesia atau Inggris, dan target simpan *Share Sheet* yang dipilih saat menekan `Ekspor chat -> Tanpa media`.
