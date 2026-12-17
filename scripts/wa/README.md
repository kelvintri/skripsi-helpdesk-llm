# Pipeline Lokal Pengumpulan & Anonimisasi Data WhatsApp

Alat bantu 100% lokal (*offline*) untuk mengumpulkan riwayat laporan gangguan TI dari WhatsApp Android, membersihkannya menjadi laporan tunggal teranonimkan, memisahkan data *dev/few-shot* dan data uji (*test*) secara ketat tanpa irisan (*disjoint*), serta membuat lembar pelabelan independen Excel bagi 2 pakar *IT support*.

> **Keamanan & Privasi:** Seluruh berkas mentah, kamus sensitif (`custom_redact.json`), dan hasil review disimpan di luar repositori git (`D:\Project\skripsi\wa-data\`). Jangan menyalin data mentah ke dalam folder repositori.

## Urutan Eksekusi

### 1. Ekspor semi-otomatis chat karyawan via ADB (`wa_adb_export.py`)

Sudah dikalibrasi khusus untuk HP vivo menggunakan engine cepat **`uiautomator2`** (~2–4 detik per chat, 100% lokal via USB, tetap dengan *hard guard* XML di setiap langkah):
- Otomatis ketuk `More options` → `More` → `Export chat` → `Without media` → geser *Share Sheet* horizontal → ketuk **`Save to File Manager`** (simpan ke `/sdcard/Download/Saved shares`) → tunggu selesai → **otomatis tekan `Back`** ke daftar chat.

```powershell
python scripts/wa/wa_adb_export.py
```

Cukup buka satu chat karyawan di HP lalu tekan `Enter` di terminal; dalam ~2–4 detik HP otomatis kembali ke daftar chat dan siap membuka chat berikutnya. Tekan `p` kapan saja untuk menarik ke laptop, atau `q` saat selesai untuk sinkronisasi otomatis ke `D:\Project\skripsi\wa-data\raw\`.

Opsi tambahan:
- Nonaktifkan *auto-Back*: `python scripts/wa/wa_adb_export.py --no-back`
- Berhenti di *Share Sheet* jika ingin memilih target manual: `python scripts/wa/wa_adb_export.py --stop-at-share`
- Tarik berkas saja tanpa ekspor baru: `python scripts/wa/wa_adb_export.py --pull`

### 2. Parsing, pemotongan insiden, dan anonimisasi lokal (`wa_parse_anonymize.py`)

```powershell
python scripts/wa/wa_parse_anonymize.py --since 2025-09
```

- Pertama kali dijalankan, skrip otomatis membuat templat `D:\Project\skripsi\wa-data\custom_redact.json`. Isi `company_names`, `site_project_names`, `it_staff_names`, dan `person_names` tambahan, lalu jalankan ulang perintah di atas.
- Buka `D:\Project\skripsi\wa-data\candidates_review.xlsx`:
  - Periksa baris berwarna kuning (`pii_audit_flag`) untuk memastikan tidak ada sisa nama/angka sensitif.
  - Ubah kolom `lolos_review` menjadi `TIDAK` pada chat non-TI/pribadi.
  - Simpan berkas Excel tersebut.

### 3. Split ketat `dev/test` dan pembuatan lembar Excel 2 pakar (`wa_build_sheets.py`)

Target final (200 uji luring + 20–30 *dev/few-shot*):

```powershell
python scripts/wa/wa_build_sheets.py --test-size 200 --dev-size 30 --seed 2027
```

Untuk uji coba awal saat jumlah laporan masih di bawah 200:

```powershell
python scripts/wa/wa_build_sheets.py --allow-partial
```

Keluaran di `D:\Project\skripsi\wa-data\final\`:
- `dev_prompt.csv` — khusus penyusunan *prompt* dan contoh *few-shot* (terpisah total dari data uji).
- `test_200.csv` — master 200 laporan uji luring teranonimkan.
- `lembar-pakar-1.xlsx` & `lembar-pakar-2.xlsx` — lembar Excel independen dengan tab `Rubrik` (Tabel 3.2, 3.3, 2.2), dropdown validasi ketat, dan rumus prioritas P1–P4 otomatis sesuai matriks ITIL 4.

### 4. Evaluasi kesepakatan antarpakar & pembuatan lembar konsensus (`wa_eval_agreement.py`)

Setelah kedua pakar selesai mengisi lembar masing-masing:

```powershell
python scripts/wa/wa_eval_agreement.py `
  --pakar1 D:\Project\skripsi\wa-data\final\lembar-pakar-1-isi-selaras.xlsx `
  --pakar2 D:\Project\skripsi\wa-data\final\lembar-pakar-2-terisi.xlsx
```

Keluaran di `D:\Project\skripsi\wa-data\final\`:
- `laporan-kesepakatan-pakar.md` & `.json` — ringkasan Akurasi, *Macro*-F1, Cohen's $\kappa$, QWK (*Quadratic Weighted Kappa*), dan *confusion matrix* untuk Bab IV.
- `lembar-konsensus.xlsx` — tab `Konsensus` khusus baris yang berbeda antara Pakar 1 dan Pakar 2 (berdampingan + sorotan kuning pada dimensi yang berbeda + rumus prioritas ITIL 4 otomatis).

### 5. Finalisasi *ground truth* (`--finalize`)

Setelah seluruh baris pada `lembar-konsensus.xlsx` selesai didiskusikan dan diisi:

```powershell
python scripts/wa/wa_eval_agreement.py --finalize `
  --pakar1 D:\Project\skripsi\wa-data\final\lembar-pakar-1-isi-selaras.xlsx `
  --pakar2 D:\Project\skripsi\wa-data\final\lembar-pakar-2-terisi.xlsx
```

Keluaran: `D:\Project\skripsi\wa-data\final\ground_truth_200.csv` (menggabungkan baris sepakat awal dan hasil konsensus secara otomatis dalam urutan `WA-001`..`WA-200`).
