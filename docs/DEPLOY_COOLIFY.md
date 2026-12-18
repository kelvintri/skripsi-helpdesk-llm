# Panduan Deploy Produksi ke VPS via Coolify

Panduan ini disusun untuk menerapkan aplikasi `web/` (TanStack Start + Nitro + Drizzle PostgreSQL + Better Auth + Gemini + Telegram Webhook) ke VPS menggunakan Coolify agar siap dipakai pada masa uji coba operasional PT XYZ (Tahap 2 evaluasi klarifikasi, UAT, dan SUS).

## 1. Prasyarat

- VPS dengan Coolify aktif dan terhubung ke repositori GitHub `kelvintri/skripsi-helpdesk-llm`.
- Domain atau subdomain HTTPS yang diarahkan ke VPS (atau domain HTTPS otomatis Coolify). Telegram Bot API mewajibkan URL *webhook* HTTPS dengan sertifikat TLS valid.
- Kredensial produksi siap: `GEMINI_API_KEY` (*Paid Tier*), `TELEGRAM_BOT_TOKEN`, `TELEGRAM_BOT_USERNAME`, `TELEGRAM_WEBHOOK_SECRET`, dan `TELEGRAM_IT_GROUP_ID`.
- Pastikan `pnpm telegram:dev` di laptop pengembangan **tidak sedang berjalan**, karena skrip lokal memanggil `deleteWebhook` yang akan menonaktifkan *webhook* produksi.

## 2. Buat layanan PostgreSQL 16 di Coolify

1. Buka **Projects**, pilih atau buat proyek (misalnya `helpdesk-ptxyz`) pada environment `production`.
2. Klik **Add Resource** lalu pilih **PostgreSQL 16**.
3. Nyalakan layanan PostgreSQL sampai berstatus **Running**.
4. Salin **Postgres URL (internal)** yang tersedia di halaman konfigurasi database (format `postgres://user:pass@host-internal:5432/dbname`).

## 3. Buat layanan Application di Coolify

1. Dalam proyek dan environment yang sama, klik **Add Resource** lalu pilih **Public Repository** atau **Private Repository (GitHub App)** mengarah ke `kelvintri/skripsi-helpdesk-llm` branch `main`.
2. Isi konfigurasi berikut pada tab **Configuration -> General**:
   - **Build Pack:** `Dockerfile`
   - **Base Directory:** `/web`
   - **Dockerfile Location:** `/Dockerfile`
   - **Ports Exposes:** `3000`
   - **Domains:** `https://helpdesk.domainkamu.com` (ganti dengan domain HTTPS kamu)
3. Pada tab **Healthcheck**, atur:
   - **Enabled:** aktif
   - **Method:** `GET`
   - **Path:** `/api/health`
   - **Port:** `3000`
   - **Return Code:** `200`

## 4. Atur Environment Variables

Buka tab **Environment Variables** pada Application lalu tambahkan variabel berikut (aktifkan opsi tersedia saat *runtime*):

| Variabel | Contoh / Nilai | Keterangan |
|---|---|---|
| `DATABASE_URL` | `postgres://...` | Internal Postgres URL dari Langkah 2 |
| `BETTER_AUTH_URL` | `https://helpdesk.domainkamu.com` | Wajib HTTPS, tanpa garis miring di akhir |
| `BETTER_AUTH_SECRET` | string acak >= 32 karakter | Kunci sesi Better Auth produksi |
| `GEMINI_API_KEY` | `AIza...` | Kunci Gemini API *Paid Tier* |
| `GEMINI_MODEL` | `gemini-3.5-flash-lite` | Model produksi terpilih hasil evaluasi 3 model |
| `TELEGRAM_BOT_TOKEN` | `123456:AA...` | Token dari `@BotFather` |
| `TELEGRAM_BOT_USERNAME` | `helpdesk_ptxyz_bot` | Username bot tanpa `@` |
| `TELEGRAM_WEBHOOK_SECRET` | string acak 40 karakter (`A-Za-z0-9_-`) | Harus identik saat `register-webhook` |
| `TELEGRAM_IT_GROUP_ID` | `-5572982456` | ID grup Telegram notifikasi IT |
| `SEED_MANAGER_EMAIL` | `manager.it@ptxyz.local` | Email awal Kabag/Manager IT |
| `SEED_MANAGER_NAME` | `Kabag / Manager IT` | Nama tampilan Kabag/Manager IT |
| `SEED_MANAGER_PASSWORD` | sandi kuat produksi | Wajib diganti dari nilai bawaan |
| `SEED_IT1_EMAIL` | `it.support1@ptxyz.local` | Email awal Staf IT Support 1 |
| `SEED_IT1_NAME` | `Staf IT Support 1` | Nama tampilan Staf IT 1 |
| `SEED_IT1_PASSWORD` | sandi kuat produksi | Wajib diganti dari nilai bawaan |
| `SEED_IT2_EMAIL` | `it.support2@ptxyz.local` | Email awal Staf IT Support 2 |
| `SEED_IT2_NAME` | `Staf IT Support 2` | Nama tampilan Staf IT 2 |
| `SEED_IT2_PASSWORD` | sandi kuat produksi | Wajib diganti dari nilai bawaan |

## 5. Deploy dan inisialisasi pertama kali

1. Klik **Deploy**.
   - Tahap *builder* menjalankan `pnpm build && pnpm build:ops` untuk menghasilkan `.output/server/index.mjs` dan tiga berkas mandiri `ops/migrate.cjs`, `ops/seed.cjs`, serta `ops/register-webhook.cjs`.
   - Saat container menyala, `CMD` otomatis menjalankan `node ops/migrate.cjs` (idempoten) sebelum menyalakan server Nitro di port `3000`.
2. Tunggu sampai status container **Healthy** dan `https://helpdesk.domainkamu.com/api/health` mengembalikan `200` dengan `{"status":"ok","database":"connected"}`.
3. Buka tab **Terminal** pada container aplikasi di Coolify lalu jalankan **dua perintah ini sekali** untuk membuat 3 akun awal PT XYZ dan mendaftarkan *webhook* HTTPS ke Telegram:
   ```sh
   node ops/seed.cjs
   node ops/register-webhook.cjs
   ```
4. Pastikan keluaran menampilkan:
   - `[OK]` untuk ketiga akun (`manager_it` dan dua `it_support`).
   - `[webhook] Terdaftar aktif: https://helpdesk.domainkamu.com/api/telegram/webhook`.

## 6. Verifikasi pasca-deploy

1. Cek status *webhook* kapan saja dari terminal container:
   ```sh
   node ops/register-webhook.cjs --info
   ```
   Pastikan `url` sesuai domain HTTPS dan `last_error_message` kosong.
2. Buka `https://helpdesk.domainkamu.com/login` dan uji login sebagai Manager IT dan IT Support.
3. Buat *invitation link* di `/invitations`, buka dari Telegram HP, kirim laporan uji, pastikan nomor tiket mulai bersih dari `TKT-2026-0001` (atau `TKT-2027-0001`), notifikasi masuk ke grup IT, dan pembaruan status terkirim balik ke pelapor.
4. Setelah masa uji coba operasional selesai, buka `/reports` sebagai Manager IT dan unduh CSV berpasangan (`first_message` vs `post_clarification`) untuk analisis Tahap 2 Bab IV.
