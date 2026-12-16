# Proyek TA: Sistem Informasi Helpdesk dengan Triase Tiket Berbasis LLM

Aturan tetap untuk setiap pekerjaan di repo ini. Tujuan repo: proposal dan sistem Tugas Akhir S1 Sistem Informasi ITB STIKOM Bali, penulis Kelvin Triansyah (230030451), tahun TA 2027.

## Konteks yang sudah disepakati

- Judul kerja (13 kata, batas pedoman 14 kata): *Sistem Informasi Helpdesk dengan Triase Tiket Berbasis Large Language Model di PT XYZ*.
- Proposal versi LLM berdiri sendiri. Jangan gabungkan dengan proposal v1 (SAW + ROC). Dari v1 hanya data perusahaan yang boleh dipakai: PT XYZ konstruksi, sekitar 1.500 karyawan, 2 staf IT di head office, site dilayani remote, laporan via lisan/telepon/WhatsApp, Service List Sep 2025 sampai Okt 2026 berisi 235 pekerjaan dengan sekitar 75% instalasi aplikasi, aplikasi internal memakai Telegram.
- Novelty: triase tiket tanpa data latih dari percakapan Telegram berbahasa Indonesia informal (kategori, dampak, urgensi), prioritas P1 sampai P4 dihitung sistem dari matriks dampak dan urgensi ITIL, plus pertanyaan klarifikasi. Evaluasi: hasil triase pesan pertama dibanding setelah klarifikasi, terhadap dua pakar (akurasi, macro-F1, kappa berbobot), kesepakatan antarpakar sebagai batas atas, black box, UAT, SUS.
- Teknologi: TanStack Start + TypeScript, PostgreSQL + Drizzle ORM, shadcn/ui, Telegram Bot API, Gemini API tingkat berbayar, Coolify di VPS. Metode pengembangan prototype.
- Di luar cakupan: chatbot penjawab berbasis RAG/knowledge base, aksi otomatis ke perangkat, WhatsApp.

## Template dan pedoman

- Format naskah mengikuti template teman yang sudah lulus: `docs/template/template-proposal-teman.docx`. Struktur proposal: sampul, persetujuan ujian proposal, kata pengantar, daftar isi/tabel/gambar, BAB I PENDAHULUAN (1.1 sampai 1.6), BAB II TINJAUAN PUSTAKA (2.1 State of the Art berupa tabel, lalu landasan teori), BAB III METODE PENELITIAN, BAB IV JADWAL KERJA, DAFTAR PUSTAKA, LAMPIRAN.
- Sumber tunggal isi bab ada di berkas Markdown `docs/proposal/bab-*.md`. Dari sumber tersebut tersedia dua keluaran otomatis yang WAJIB selalu dibangun dan diperbarui bersama agar isi, daftar isi, jarak subbab, tabel, dan gambar selalu seragam:
  - Versi Word: `docs/proposal/build_proposal_docx.py` membangun `docs/proposal/proposal-ta.docx` dari `docs/template/template-proposal-teman.docx` (diikuti pembaruan field Daftar Isi, Daftar Tabel, dan Daftar Gambar via Word COM).
  - Versi LaTeX/PDF: `docs/proposal/build_latex.py` membangkitkan `docs/latex/bab/bab1.tex` sampai `bab4.tex` lalu mengompilasi `docs/latex/main.tex` (kelas `docs/latex/stikomta.cls`) dengan XeLaTeX + Biber menjadi `docs/latex/proposal-ta.pdf`. Jangan sunting `docs/latex/bab/*.tex` langsung.
  - Seluruh diagram proposal (Bab II, III, dan seterusnya) dibuat menggunakan skill `/archify` (`tt-a1i/archify`), lalu hasilnya diekspor ke berkas gambar resolusi tinggi di `docs/latex/img/` agar tertanam seragam di PDF LaTeX dan Word.
- Pedoman TA ITB STIKOM Bali 2019 (Revisi I) yang wajib dipatuhi:
  - Judul maksimal 14 kata.
  - Bahasa Indonesia formal, kalimat efektif, tanpa kata ganti orang pertama/kedua/ketiga. Pakai "Penulis".
  - Kalimat tidak boleh diawali kata penghubung seperti "sehingga", "sedangkan", "untuk", "dan", "atau", "di".
  - Istilah asing yang bukan serapan dicetak miring. Nama produk/merek tidak miring.
  - Bilangan desimal memakai koma, ribuan memakai titik.
  - Subbab maksimal dua level (contoh 3.1.2). Di bawahnya pakai daftar bernomor.
  - Daftar pustaka IEEE, nomor urut sesuai urutan kutipan pertama, hanya pustaka yang dikutip.
  - Pustaka maksimal 10 tahun dari tahun TA, jadi untuk TA 2027 tahun terbit minimal 2017.
  - Kata pengantar ditutup dengan kota, bulan, tahun, lalu kata "Penulis".
- Pengecualian atas keputusan penulis: aturan pedoman "minimal 50% pustaka dari publikasi dosen/mahasiswa ITB STIKOM Bali" TIDAK diterapkan, karena template teman yang lulus juga tidak menerapkannya.

## Referensi

- Bank referensi: `docs/reference/README.md` dan `docs/reference/referensi.bib`. Jangan pakai ulang referensi proposal v1.
- Setiap referensi baru wajib dicek metadatanya ke Crossref (DOI) atau arXiv sebelum masuk. Jangan mengarang sitasi. Klaim isi hanya dari abstrak atau naskah yang benar-benar dibaca. Tandai entri yang abstraknya belum dibaca.
- Teks yang wajib diisi penulis ditulis sebagai `[[...]]` (`\kosong{...}` di LaTeX). Nilai contoh atau jumlah sementara yang sengaja dibuat palsu agar naskah tampak rapi ditulis sebagai `{{...}}` (`\isian{...}` di LaTeX) agar tampil bersih saat dicetak, tetapi mudah dicari dan dapat disorot kuning dengan mengaktifkan `\tandaiisiantrue` di `docs/latex/main.tex`.

## Handoff dan rencana implementasi aplikasi

- Baca `docs/HANDOFF.md` sebelum mulai mengerjakan aplikasi `web/` atau skrip pengumpulan data WhatsApp; seluruh keputusan arsitektur (struktur `web/`, Better Auth, *invitation link* Telegram, `gemini-2.5-flash`, fallback manual, status tiket, Docker Compose, dan urutan Fase 1–4) sudah terkunci di sana.
