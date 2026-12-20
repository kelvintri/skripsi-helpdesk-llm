# LAMPIRAN

## Lampiran A. Rancangan Kasus Uji *Black Box Testing*

Rancangan kasus uji *black box testing* berikut menjabarkan delapan kelompok skenario pengujian fungsional pada Tabel 3.5 ke dalam butir pengujian terperinci untuk setiap modul dan hak akses pengguna sistem. Setiap kasus uji dijalankan pada lingkungan penerapan server VPS dan dinyatakan lulus apabila keluaran aktual sesuai dengan hasil yang diharapkan.

Table: Rancangan Kasus Uji *Black Box Testing*

| Kode | Modul dan Hak Akses | Skenario dan Masukan Uji | Hasil yang Diharapkan | Hasil Aktual | Status |
|---|---|---|---|---|---|
| BB-01 | Kanal Telegram Bot (Karyawan) | Karyawan mengaktifkan pelapor melalui tautan undangan (*invitation link*), lalu mengirim pesan gangguan informal dengan *header* *secret token* *webhook* valid. | Server memverifikasi *secret token* dan aktivasi pelapor, menerima pembaruan pesan, lalu membuka sesi percakapan tiket baru pada PostgreSQL. | | |
| BB-02 | Keamanan *Webhook* Telegram | Permintaan HTTP POST dikirim ke titik akhir *webhook* menggunakan *secret token* yang salah atau kosong. | Server menolak permintaan dengan status otorisasi gagal dan tidak membuat sesi percakapan baru. | | |
| BB-03 | Mesin Triase LLM (Laporan Lengkap) | Karyawan mengirim pesan gangguan yang sudah memuat gejala, cakupan pengguna terdampak, serta tenggat pekerjaan. | Gemini API mengembalikan tujuh bidang JSON valid, validasi *enum* sisi server lolos, dan alur langsung menuju ringkasan draf tiket tanpa klarifikasi. | | |
| BB-04 | Mesin Triase dan Alur Klarifikasi | Karyawan mengirim pesan singkat tanpa petunjuk dampak atau urgensi, lalu membalas pertanyaan bot hingga mencapai batas 2 putaran. | Bot mengajukan tepat satu pertanyaan singkat per putaran, menggabungkan riwayat percakapan, dan menghentikan klarifikasi otomatis setelah 2 putaran. | | |
| BB-05 | Matriks Prioritas Deterministik | Server menerima pasangan nilai dampak dan urgensi hasil ekstraksi LLM pada seluruh kombinasi skala Rendah, Sedang, dan Tinggi. | Fungsi aturan server memetakan level prioritas P1 sampai P4 tepat sesuai dengan matriks dampak dan urgensi ITIL 4 pada Tabel 2.2. | | |
| BB-06 | Konfirmasi dan Simpan Tiket (Karyawan) | Bot menampilkan ringkasan draf tiket beserta tombol *inline keyboard*, lalu pelapor menekan tombol konfirmasi. | Tiket tersimpan dengan nomor unik pada PostgreSQL beserta jejak triase awal dan akhir, nomor tiket dikirim ke pelapor, dan notifikasi prioritas masuk ke grup Telegram IT. | | |
| BB-07 | Pemantauan Status Tiket (Karyawan) | Petugas mengubah status tiket pada dasbor web, lalu karyawan memeriksa status tiket aktif melalui Telegram Bot. | Pelapor menerima notifikasi perubahan status otomatis pada Telegram dan perintah cek status menampilkan status penanganan terkini. | | |
| BB-08 | Antrean Dasbor Tiket (*IT Support*) | Staf *IT support* masuk ke dasbor web dan menerapkan penyaringan berdasarkan kategori, prioritas P1 sampai P4, serta status tiket. | Dasbor menampilkan daftar antrean tiket yang cocok sepenuhnya dengan kombinasi filter dan terurut menurut tingkat prioritas. | | |
| BB-09 | Koreksi Triase dan Status (*IT Support*) | Staf *IT support* membuka detail tiket, mengoreksi kategori, dampak, atau urgensi, menambahkan catatan penyelesaian, lalu menyimpan perubahan. | Prioritas dihitung ulang otomatis sesuai dengan matriks ITIL, riwayat koreksi tersimpan pada log audit, dan perubahan status dikirim ke pelapor melalui Telegram. | | |
| BB-10 | Laporan Layanan (Kabag/Manager IT) | Kabag/Manager IT masuk ke dasbor web, memilih rentang periode laporan, lalu membuka ringkasan statistik dan rekapitulasi tiket. | Dasbor menampilkan jumlah tiket, distribusi lima kategori, sebaran prioritas, dan waktu penanganan sesuai dengan periode terpilih. | | |
| BB-11 | Manajemen Pengguna (Kabag/Manager IT) | Kabag/Manager IT menambahkan akun pengguna baru, mengubah peran, mengelola tautan undangan, serta menonaktifkan akun uji pada dasbor web. | Data akun dan tautan undangan tersimpan; sesi aktif akun nonaktif dicabut otomatis oleh Better Auth dan akses masuk dasbor ditolak. | | |
| BB-12 | Otorisasi Peran dan Galat API | Akun *IT support* mengakses menu manajemen pengguna; selain itu, koneksi ke Gemini API disimulasikan mengalami galat atau batas waktu habis. | Akses menu manajemen pengguna ditolak; galat Gemini API dicatat pada log sistem, dialihkan ke mode triase manual (prioritas sementara P3), dan mengirim notifikasi [TRIASE MANUAL] ke grup IT. | | |

## Lampiran B. Lembar Skenario *User Acceptance Testing* (UAT)

Instrumen *User Acceptance Testing* (UAT) berikut digunakan untuk menilai penerimaan pengguna akhir PT XYZ terhadap fungsionalitas operasional sistem pada lingkungan uji coba. Responden menjalankan skenario sesuai dengan perannya, kemudian menandai status penerimaan pada kolom D (Diterima), DC (Diterima dengan Catatan), atau T (Ditolak) disertai catatan perbaikan bila ada.

Table: Identitas Responden UAT

| Bidang Identitas | Isian Responden |
|---|---|
| Nama atau Inisial Responden | |
| Peran Pengguna Sistem | Karyawan / *IT Support* / Kabag atau Manager IT |
| Lokasi atau Unit Kerja | *Head Office* / *Site* Proyek |
| Tanggal Pengujian | |

Table: Lembar Penilaian Skenario *User Acceptance Testing* (UAT)

| No | Peran Pengguna | Skenario Tugas Operasional | Indikator Penerimaan | Status (D / DC / T) | Catatan Evaluasi |
|---|---|---|---|---|---|
| 1 | Karyawan (*Head Office* dan *Site*) | Menyampaikan laporan gangguan berbahasa sehari-hari melalui Telegram Bot dan menjawab pertanyaan klarifikasi bila muncul. | Pelapor memahami pertanyaan bot dan menyelesaikan pelaporan tanpa formulir terpisah. | | |
| 2 | Karyawan (*Head Office* dan *Site*) | Memeriksa ringkasan draf tiket, menekan tombol konfirmasi *inline keyboard*, serta memantau notifikasi perubahan status pada Telegram. | Ringkasan sesuai dengan keluhan pelapor dan notifikasi perkembangan status diterima dengan jelas. | | |
| 3 | Staf *IT Support* (*Head Office*) | Menerima notifikasi tiket baru pada grup Telegram IT, membuka antrean tiket pada dasbor web, serta mengurutkan prioritas P1 sampai P4. | Informasi kategori, dampak, urgensi, dan prioritas membantu penentuan urutan kerja harian. | | |
| 4 | Staf *IT Support* (*Head Office*) | Meninjau alasan singkat triase LLM, mengoreksi label bila kurang sesuai, lalu memperbarui status tiket hingga selesai. | Koreksi triase dan pembaruan status berjalan lancar tanpa menghambat proses penanganan. | | |
| 5 | Kabag/Manager IT (Pimpinan Unit) | Membuka ringkasan dasbor serta laporan riwayat tiket berdasarkan periode, kategori, prioritas, dan waktu penanganan. | Laporan menyajikan data relevan sebagai dasar evaluasi beban kerja layanan *IT support*. | | |
| 6 | Kabag/Manager IT (Pimpinan Unit) | Menambahkan, memperbarui, serta mengatur hak akses akun pengguna dan tautan undangan pelapor Telegram pada dasbor web. | Pengelolaan akun dan tautan undangan berjalan sesuai dengan kewenangan tanpa ketergantungan pada pengembang. | | |

## Lampiran C. Instrumen Kuesioner *System Usability Scale* (SUS)

Kuesioner *System Usability Scale* (SUS) diisi oleh seluruh {{12}} responden segera setelah menyelesaikan skenario UAT. Responden memberikan tanda centang pada salah satu angka skala Likert lima tingkat untuk setiap pernyataan, yaitu 1 (Sangat Tidak Setuju), 2 (Tidak Setuju), 3 (Netral), 4 (Setuju), dan 5 (Sangat Setuju).

Table: Identitas Responden Kuesioner SUS

| Bidang Identitas | Isian Responden |
|---|---|
| Nama atau Inisial Responden | |
| Peran Pengguna Sistem | Karyawan / *IT Support* / Kabag atau Manager IT |
| Lokasi atau Unit Kerja | *Head Office* / *Site* Proyek |
| Tanggal Pengisian | |

Table: Kuesioner *System Usability Scale* (SUS)

| No | Pernyataan | 1 | 2 | 3 | 4 | 5 |
|---|---|---|---|---|---|---|
| 1 | Saya berpikir akan sering menggunakan sistem ini dalam pekerjaan sehari-hari. | | | | | |
| 2 | Saya merasa sistem ini terasa rumit secara tidak perlu. | | | | | |
| 3 | Saya merasa sistem ini mudah untuk digunakan. | | | | | |
| 4 | Saya merasa membutuhkan bantuan teknis dari orang lain untuk dapat menggunakan sistem ini. | | | | | |
| 5 | Saya merasa berbagai fungsi yang ada pada sistem ini terintegrasi dengan baik. | | | | | |
| 6 | Saya merasa terdapat terlalu banyak ketidakkonsistenan pada sistem ini. | | | | | |
| 7 | Saya membayangkan sebagian besar orang akan dapat mempelajari cara menggunakan sistem ini dengan sangat cepat. | | | | | |
| 8 | Saya merasa sistem ini terasa merepotkan atau canggung saat digunakan. | | | | | |
| 9 | Saya merasa sangat percaya diri saat menggunakan sistem ini. | | | | | |
| 10 | Saya perlu mempelajari banyak hal terlebih dahulu sebelum dapat menggunakan sistem ini. | | | | | |
