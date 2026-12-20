# BAB IV JADWAL KERJA

Pelaksanaan penelitian sistem informasi *helpdesk* dengan triase tiket berbasis *Large Language Model* di PT XYZ disusun secara bertahap mengikuti metode *prototype* serta rancangan pengujian yang telah ditetapkan pada Bab III. Rincian tahapan kegiatan dan alokasi waktu pelaksanaan penelitian selama tiga bulan disajikan pada Tabel 4.1.

Table: Tabel 4.1 Jadwal Kerja

| No | Kegiatan | Des 1 | Des 2 | Des 3 | Des 4 | Jan 1 | Jan 2 | Jan 3 | Jan 4 | Feb 1 | Feb 2 | Feb 3 | Feb 4 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | Pengumpulan Data dan Analisis Kebutuhan | X | X | | | | | | | | | | |
| 2 | Pembuatan *Prototype* | | X | X | | | | | | | | | |
| 3 | Evaluasi *Prototype* | | | X | X | | | | | | | | |
| 4 | Pengodean dan Penerapan Sistem | | | | X | X | X | X | | | | | |
| 5 | Pengujian Fungsional dan Uji Triase LLM | | | | | | | X | X | X | | | |
| 6 | Evaluasi Penerimaan dan Kegunaan (UAT dan SUS) | | | | | | | | | X | X | | |
| 7 | Penyusunan Laporan Tugas Akhir | | X | X | X | X | X | X | X | X | X | X | X |

Berdasarkan jadwal kerja pada Tabel 4.1, keseluruhan kegiatan penelitian direncanakan berlangsung selama tiga bulan atau 12 minggu, mulai Desember 2026 sampai dengan Februari 2027. Rincian pelaksanaan setiap tahapan kegiatan diuraikan sebagai berikut:

1. **Pengumpulan Data dan Analisis Kebutuhan** berlangsung selama dua minggu, yaitu pada minggu ke-1 sampai dengan minggu ke-2 Desember 2026. Tahap ini mencakup observasi alur penerimaan laporan pada unit *IT support* PT XYZ, wawancara dengan Kabag/Manager IT, dua staf *IT support*, serta perwakilan karyawan *head office* dan *site* proyek, penelaahan arsip *Service List*, anonimisasi serta pemisahan ketat (*disjoint*) 30 sampel pengembangan *prompt* dan 200 laporan uji riwayat percakapan WhatsApp, dan perumusan spesifikasi kebutuhan fungsional serta nonfungsional.
2. **Pembuatan *Prototype*** berlangsung selama dua minggu, yaitu pada minggu ke-2 sampai dengan minggu ke-3 Desember 2026. Kegiatan pada tahap ini meliputi perancangan alur aktivasi tautan undangan (*invitation link*) dan percakapan Telegram Bot, penyusunan draf *prompt* triase beserta skema JSON keluaran terstruktur menggunakan 30 sampel pengembangan, perancangan *mockup* antarmuka dasbor web berbasis shadcn/ui, dan perancangan skema basis data relasional PostgreSQL.
3. **Evaluasi *Prototype*** berlangsung selama dua minggu, yaitu pada minggu ke-3 sampai dengan minggu ke-4 Desember 2026. Rancangan *prototype* dipresentasikan dan diujicobakan secara terbatas kepada dua staf *IT support*, Kabag/Manager IT, serta perwakilan karyawan *head office* dan *site* proyek guna menghimpun masukan revisi terhadap rubrik triase, redaksi pertanyaan klarifikasi, dan tata letak dasbor web.
4. **Pengodean dan Penerapan Sistem** berlangsung selama empat minggu, yaitu pada minggu ke-4 Desember 2026 sampai dengan minggu ke-3 Januari 2027. Tahap ini mengimplementasikan empat modul terpadu menggunakan TanStack Start, TypeScript, PostgreSQL melalui Drizzle ORM, autentikasi Better Auth tanpa registrasi publik, integrasi Telegram Bot API berbasis *webhook* HTTPS dengan aktivasi tautan undangan (*invitation link*), modul triase model gemini-3.5-flash-lite pada Gemini API (*paid tier*) dengan keluaran terstruktur, mekanisme cadangan triase manual (*manual fallback*), perhitungan deterministik prioritas ITIL P1 sampai P4, dan dasbor web shadcn/ui, dilanjutkan penerapan kontainer layanan ke VPS melalui Coolify.
5. **Pengujian Fungsional dan Uji Triase LLM** berlangsung selama tiga minggu, yaitu pada minggu ke-3 Januari 2027 sampai dengan minggu ke-1 Februari 2027. Kegiatan ini mencakup pengujian *black box testing* pada delapan kelompok skenario hingga seluruh fungsi lulus, pelabelan independen dan penyusunan konsensus dua pakar *IT support* pada 200 laporan riwayat WhatsApp teranonimkan, evaluasi luring kesesuaian triase LLM menggunakan akurasi, *macro*-F1, dan kappa berbobot kuadratik, serta pengujian pengaruh pertanyaan klarifikasi pada tiket uji coba.
6. **Evaluasi Penerimaan dan Kegunaan (UAT dan SUS)** berlangsung selama dua minggu, yaitu pada minggu ke-1 sampai dengan minggu ke-2 Februari 2027. Pada tahap ini dijalankan uji penerimaan pengguna melalui enam skenario operasional UAT dan pengisian kuesioner SUS oleh {{12}} responden yang mewakili karyawan, *IT support*, serta Kabag/Manager IT, diikuti penyempurnaan akhir sistem sesuai dengan catatan evaluasi.
7. **Penyusunan Laporan Tugas Akhir** berjalan secara paralel selama 11 minggu, yaitu mulai minggu ke-2 Desember 2026 sampai dengan minggu ke-4 Februari 2027. Tahap ini mendokumentasikan seluruh hasil analisis kebutuhan, perancangan, implementasi sistem, hasil pengujian *black box*, hasil uji kesesuaian triase LLM dan pengaruh klarifikasi, hasil evaluasi UAT serta SUS, hingga penulisan naskah akhir laporan Tugas Akhir sesuai dengan pedoman penulisan ITB STIKOM Bali.
