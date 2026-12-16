# BAB IV JADWAL KERJA

Pelaksanaan penelitian sistem informasi *helpdesk* dengan triase tiket berbasis *Large Language Model* di PT XYZ disusun secara bertahap mengikuti metode *prototype* serta rancangan pengujian yang telah ditetapkan pada Bab III. Rincian tahapan kegiatan dan alokasi waktu pelaksanaan penelitian selama empat bulan disajikan pada Tabel 4.1.

Table: Tabel 4.1 Jadwal Kerja

| No | Kegiatan | Jan 1 | Jan 2 | Jan 3 | Jan 4 | Feb 1 | Feb 2 | Feb 3 | Feb 4 | Mar 1 | Mar 2 | Mar 3 | Mar 4 | Apr 1 | Apr 2 | Apr 3 | Apr 4 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | Pengumpulan Data dan Analisis Kebutuhan | X | X | | | | | | | | | | | | | | |
| 2 | Pembuatan *Prototype* | | | X | X | | | | | | | | | | | | |
| 3 | Evaluasi *Prototype* | | | | X | X | | | | | | | | | | | |
| 4 | Pengodean dan Penerapan Sistem | | | | | | X | X | X | X | X | X | | | | | |
| 5 | Pengujian Fungsional dan Uji Triase LLM | | | | | | | | | | | X | X | X | | | |
| 6 | Evaluasi Penerimaan dan Kegunaan (UAT dan SUS) | | | | | | | | | | | | | X | X | | |
| 7 | Penyusunan Laporan Tugas Akhir | | X | X | X | X | X | X | X | X | X | X | X | X | X | X | X |

Berdasarkan jadwal kerja pada Tabel 4.1, keseluruhan kegiatan penelitian direncanakan berlangsung selama empat bulan atau 16 minggu, mulai {{Januari 2027}} sampai dengan {{April 2027}}. Rincian pelaksanaan setiap tahapan kegiatan diuraikan sebagai berikut:

1. **Pengumpulan Data dan Analisis Kebutuhan** dilaksanakan selama dua minggu, yaitu pada minggu ke-1 sampai dengan minggu ke-2 bulan {{Januari 2027}}. Tahap ini mencakup observasi alur penerimaan laporan pada unit *IT support* PT XYZ, wawancara dengan Kabag/Manager IT, dua staf *IT support*, serta perwakilan karyawan *head office* dan *site* proyek, penelaahan arsip *Service List*, anonimisasi {{200}} laporan riwayat percakapan WhatsApp, dan perumusan spesifikasi kebutuhan fungsional serta nonfungsional.
2. **Pembuatan *Prototype*** dilaksanakan selama dua minggu, yaitu pada minggu ke-3 sampai dengan minggu ke-4 bulan {{Januari 2027}}. Kegiatan pada tahap ini meliputi perancangan alur percakapan Telegram Bot, penyusunan draf *prompt* triase beserta skema JSON keluaran terstruktur, perancangan *mockup* antarmuka dasbor web berbasis shadcn/ui, dan perancangan skema basis data relasional PostgreSQL.
3. **Evaluasi *Prototype*** dilaksanakan selama dua minggu, yaitu pada minggu ke-4 bulan {{Januari 2027}} sampai dengan minggu ke-1 bulan {{Februari 2027}}. Rancangan *prototype* dipresentasikan dan diujicobakan secara terbatas kepada dua staf *IT support*, Kabag/Manager IT, serta perwakilan karyawan *head office* dan *site* proyek guna menghimpun masukan revisi terhadap rubrik triase, redaksi pertanyaan klarifikasi, dan tata letak dasbor web.
4. **Pengodean dan Penerapan Sistem** dilaksanakan selama enam minggu, yaitu pada minggu ke-2 bulan {{Februari 2027}} sampai dengan minggu ke-3 bulan {{Maret 2027}}. Tahap ini mengimplementasikan empat modul terpadu menggunakan TanStack Start, TypeScript, PostgreSQL melalui Drizzle ORM, integrasi Telegram Bot API berbasis *webhook* HTTPS, modul triase Gemini API (*paid tier*) dengan keluaran terstruktur serta perhitungan deterministik prioritas ITIL P1 sampai P4, dan dasbor web shadcn/ui, dilanjutkan penerapan kontainer layanan ke VPS melalui Coolify.
5. **Pengujian Fungsional dan Uji Triase LLM** dilaksanakan selama tiga minggu, yaitu pada minggu ke-3 bulan {{Maret 2027}} sampai dengan minggu ke-1 bulan {{April 2027}}. Kegiatan ini mencakup pengujian *black box testing* pada delapan kelompok skenario hingga seluruh fungsi lulus, pelabelan independen dan penyusunan konsensus dua pakar *IT support* pada {{200}} laporan riwayat WhatsApp teranonimkan, evaluasi luring kesesuaian triase LLM menggunakan akurasi, *macro*-F1, dan kappa berbobot kuadratik, serta pengujian pengaruh pertanyaan klarifikasi pada tiket uji coba.
6. **Evaluasi Penerimaan dan Kegunaan (UAT dan SUS)** dilaksanakan selama dua minggu, yaitu pada minggu ke-1 sampai dengan minggu ke-2 bulan {{April 2027}}. Pada tahap ini dilakukan uji penerimaan pengguna melalui enam skenario operasional UAT dan pengisian kuesioner SUS oleh {{12}} responden yang mewakili karyawan, *IT support*, serta Kabag/Manager IT, diikuti penyempurnaan akhir sistem sesuai dengan catatan evaluasi.
7. **Penyusunan Laporan Tugas Akhir** dilaksanakan secara paralel selama 15 minggu, yaitu mulai minggu ke-2 bulan {{Januari 2027}} sampai dengan minggu ke-4 bulan {{April 2027}}. Tahap ini mendokumentasikan seluruh hasil analisis kebutuhan, perancangan, implementasi sistem, hasil pengujian *black box*, hasil uji kesesuaian triase LLM dan pengaruh klarifikasi, hasil evaluasi UAT serta SUS, hingga penyusunan naskah akhir laporan Tugas Akhir sesuai dengan pedoman penulisan ITB STIKOM Bali.
