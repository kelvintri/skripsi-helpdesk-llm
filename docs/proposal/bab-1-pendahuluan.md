# BAB I PENDAHULUAN

> Draf proposal versi LLM, terpisah dari proposal v1 (SAW). Data perusahaan diambil dari proposal v1. Teks bertanda `[[...]]` wajib diisi penulis. Angka bertanda `{{...}}` adalah nilai contoh (dummy) agar naskah rapi, dan wajib diganti data nyata sebelum diserahkan. Semua rujukan diambil dari [docs/reference](../reference/README.md). Metadatanya sudah dicek ke Crossref atau arXiv, tetapi isi naskah tetap harus dibaca penulis sebelum dikutip.

**Judul kerja (13 kata):** Sistem Informasi Helpdesk dengan Triase Tiket Berbasis Large Language Model di PT XYZ

## 1.1 Latar Belakang

Komputer, jaringan, dan aplikasi menjadi bagian yang tidak terpisahkan dari operasional perusahaan sehingga gangguan pada komponen tersebut berdampak langsung pada pekerjaan karyawan. Perusahaan memerlukan unit *helpdesk* atau *IT support* yang menerima laporan masalah, menanganinya, dan memastikan pekerjaan pengguna kembali berjalan [1]. *Helpdesk* umumnya dikelola dengan sistem tiket agar setiap laporan gangguan tercatat dan progres penanganannya dapat dipantau [2]. Kerangka ITIL menentukan prioritas penanganan dari dampak, yaitu seberapa luas gangguan memengaruhi pengguna atau proses bisnis, dan urgensi, yaitu seberapa cepat gangguan harus ditangani [3].

PT XYZ bergerak di bidang konstruksi dan memiliki sekitar 1.500 karyawan yang tersebar di kantor pusat (*head office*) dan berbagai lokasi proyek (*site*). Layanan *IT support* dijalankan oleh dua staf di *head office* yang melayani seluruh pengguna, termasuk *site* proyek secara *remote*. Berdasarkan pengalaman penulis sebagai *IT support* di perusahaan tersebut selama enam tahun, laporan masalah masih disampaikan secara lisan, melalui telepon, atau melalui pesan WhatsApp tanpa formulir atau sistem tiket. Pencatatan yang ada baru berupa daftar servis perangkat (*Service List*) yang memuat jenis pekerjaan, status, dan tanggal selesai. Pada periode September 2025 sampai dengan Oktober 2026, daftar tersebut mencatat 235 pekerjaan, dan sekitar 75% di antaranya berupa instalasi aplikasi.

Kondisi tersebut menimbulkan tiga masalah. Pertama, laporan tidak tercatat sebagai tiket sehingga riwayat penanganan sulit dipantau dan dievaluasi. Kedua, karyawan, terutama di *site* proyek, menyampaikan laporan dalam pesan singkat berbahasa informal yang sering tidak memuat informasi dampak dan urgensi, misalnya jumlah pengguna yang terganggu atau tenggat pekerjaan. Petugas harus menanyakan informasi tersebut satu per satu sebelum dapat menentukan urutan penanganan, dengan rata-rata {{3}} kali tanya jawab untuk setiap laporan. Ketiga, urutan penanganan bergantung pada penilaian subjektif petugas dan belum terdokumentasi.

Sejumlah penelitian telah mengembangkan sistem *helpdesk*. Rancang bangun *helpdesk* berbasis web pada perusahaan konstruksi [1] dan instansi pemerintah [4] berfokus pada pencatatan dan pemantauan laporan melalui formulir. Penelitian lain mengklasifikasikan tiket secara otomatis dengan *Random Forest* menggunakan lebih dari 1.000 tiket historis [5], *Multinomial Naive Bayes* [6], dan BiLSTM [7]. Pendekatan tersebut membutuhkan riwayat tiket berlabel, sedangkan PT XYZ belum memiliki data tersebut. Chatbot Telegram berbasis pemrosesan bahasa alami telah dimanfaatkan untuk layanan informasi yang terintegrasi dengan sistem informasi [8], tetapi belum untuk triase tiket. Penelitian terdekat membangun *helpdesk* web dengan LLM yang menyusun draf tiket dari percakapan, lalu mengevaluasinya dengan 30 skenario insiden buatan [9]. Penelitian lain mengevaluasi GPT-4o untuk mengategorikan 90 tiket dukungan nyata di sebuah pusat medis akademik [10]. Kedua penelitian tersebut belum mengukur triase dampak dan urgensi pada laporan berbahasa Indonesia informal maupun pengaruh pertanyaan klarifikasi.

*Large Language Model* (LLM) mampu mengerjakan tugas baru hanya dari instruksi dan sedikit contoh, tanpa pelatihan ulang menggunakan data berlabel [11], [12]. Pada tugas anotasi teks, akurasi *zero-shot* ChatGPT dilaporkan melampaui pekerja *crowdsourcing* sekitar 25 poin persentase [13]. Kemampuan ini memungkinkan LLM membaca laporan berbahasa informal, menentukan kategori, dampak, dan urgensi, serta mengajukan pertanyaan klarifikasi apabila informasi belum lengkap. Namun, LLM dapat menghasilkan keluaran yang tampak meyakinkan tetapi tidak sesuai dengan fakta [14], dan LLM lebih tepat diposisikan sebagai asisten daripada penilai mandiri [15]. Oleh karena itu, hasil triase perlu diukur terhadap penilaian pakar dan tetap dapat dikoreksi petugas.

Berdasarkan hal tersebut, penelitian ini membangun sistem informasi *helpdesk* di PT XYZ yang menerima laporan melalui percakapan Telegram Bot. LLM menentukan kategori, dampak, dan urgensi dari percakapan, kemudian sistem menentukan level prioritas menggunakan matriks dampak dan urgensi [3]. Apabila informasi dampak atau urgensi belum lengkap, sistem mengajukan pertanyaan klarifikasi kepada pelapor. Telegram dipilih karena aplikasi internal perusahaan telah menggunakan Telegram. Staf *IT support* memantau dan menangani tiket melalui dasbor web. Sistem dikembangkan dengan metode *prototype* agar kebutuhan pengguna dapat diakomodasi secara bertahap [16]. Pengujian mencakup *black box testing*, uji kesesuaian hasil triase terhadap penilaian pakar sebelum dan sesudah klarifikasi, serta *User Acceptance Testing* (UAT) dan *System Usability Scale* (SUS).

## 1.2 Rumusan Masalah

Berdasarkan latar belakang di atas, rumusan masalah penelitian ini adalah sebagai berikut:

1. Bagaimana merancang dan membangun sistem informasi *helpdesk* yang menerima laporan melalui percakapan Telegram Bot dan melakukan triase tiket menggunakan LLM di PT XYZ?
2. Seberapa sesuai hasil triase LLM, yaitu kategori, dampak, urgensi, dan level prioritas, dengan penilaian pakar *IT support*, dan seberapa besar pengaruh pertanyaan klarifikasi terhadap kesesuaian tersebut?
3. Bagaimana tingkat penerimaan dan kemudahan penggunaan sistem menurut pengguna?

## 1.3 Tujuan Penelitian

Tujuan yang hendak dicapai dalam penelitian ini adalah sebagai berikut:

1. Merancang dan membangun sistem informasi *helpdesk* yang menerima laporan melalui percakapan Telegram Bot dan melakukan triase tiket menggunakan LLM di PT XYZ.
2. Mengukur kesesuaian hasil triase LLM terhadap penilaian pakar menggunakan akurasi, *macro*-F1, dan kappa berbobot, serta membandingkan kesesuaian hasil triase dari pesan pertama dengan hasil triase setelah klarifikasi.
3. Mengukur penerimaan dan kemudahan penggunaan sistem melalui UAT dan SUS.

## 1.4 Manfaat Penelitian

Manfaat yang diharapkan dari penelitian ini adalah sebagai berikut:

1. Bagi karyawan, laporan cukup disampaikan dengan bahasa sehari-hari melalui Telegram tanpa mengisi formulir, dan perkembangan penanganan diberitahukan melalui aplikasi yang sama.
2. Bagi *IT support*, setiap laporan tiba dalam bentuk tiket yang sudah memuat kategori, dampak, urgensi, dan level prioritas sehingga petugas tidak perlu menanyakan informasi dasar satu per satu.
3. Bagi Kabag/Manager IT, tersedia data riwayat laporan (jumlah, kategori, prioritas, dan waktu penanganan) sebagai dasar evaluasi layanan *IT support*.
4. Bagi pengembangan keilmuan, penelitian ini memberikan hasil pengukuran triase tiket berbasis LLM tanpa data latih pada laporan berbahasa Indonesia informal, termasuk pengaruh pertanyaan klarifikasi terhadap ketepatan triase.

## 1.5 Ruang Lingkup Penelitian

Batasan ruang lingkup penelitian ini ditetapkan sebagai berikut:

1. Penelitian dilakukan pada layanan *IT support* PT XYZ di *head office*, dengan pelapor dari *head office* dan *site* proyek.
2. Pengguna sistem terdiri atas tiga hak akses:
   a. Karyawan, sebagai pelapor yang mengaktifkan akun pelapor melalui tautan undangan (*invitation link*), membuat tiket, dan memantau status penanganan melalui Telegram Bot.
   b. *IT Support*, yang menerima notifikasi di grup Telegram IT, menangani tiket melalui dasbor web, mengoreksi hasil triase bila perlu, dan mengubah status tiket.
   c. Kabag/Manager IT, yang memantau dasbor dan laporan tiket serta mengelola akun pengguna.
3. Kategori laporan dibatasi pada *software*, *hardware*, jaringan, akun, dan *printer*.
4. LLM menentukan kategori, dampak, dan urgensi dari percakapan. Level prioritas P1 sampai P4 ditentukan sistem dari matriks dampak dan urgensi yang dirinci pada Bab III, bukan langsung oleh LLM.
5. Sistem mengajukan paling banyak 2 pertanyaan klarifikasi per laporan, lalu menampilkan ringkasan tiket untuk dikonfirmasi pelapor sebelum tiket disimpan.
6. Model bahasa yang digunakan adalah gemini-3.5-flash-lite melalui Gemini API pada tingkat layanan berbayar (*paid tier*). Data percakapan tidak digunakan untuk melatih model, dan data riwayat yang dipakai sebagai data uji dianonimkan terlebih dahulu.
7. Hal yang tidak termasuk ruang lingkup penelitian ini adalah penjawaban atau penyelesaian masalah secara otomatis berbasis *knowledge base*, tindakan langsung pada perangkat seperti instalasi aplikasi jarak jauh, integrasi WhatsApp, aplikasi *mobile native*, dan manajemen aset TI.
8. Sistem menggunakan bahasa Indonesia dan dibangun dengan TanStack Start dan TypeScript, basis data PostgreSQL melalui Drizzle ORM, autentikasi Better Auth, komponen antarmuka shadcn/ui, Telegram Bot API, dan Gemini API, serta diterapkan menggunakan Coolify pada VPS.
9. Pengujian yang digunakan adalah:
   a. *Black box testing* untuk menguji fungsi sistem.
   b. Uji kesesuaian triase terhadap penilaian dua *IT support* (pakar) pada 200 laporan riwayat WhatsApp yang telah dianonimkan, terpisah secara ketat (*disjoint*) dari 30 sampel pengembangan *prompt*.
   c. Uji pengaruh klarifikasi pada tiket masa uji coba, dengan membandingkan hasil triase dari pesan pertama dan hasil triase setelah klarifikasi terhadap penilaian pakar.
   d. UAT dan SUS dengan {{12}} responden.

## 1.6 Sistematika Penulisan

Sistematika penulisan disusun untuk mempermudah penyusunan proposal tugas akhir ini. Adapun sistematika penulisan proposal tugas akhir ini adalah sebagai berikut:

**BAB I PENDAHULUAN.** Bab ini berisi latar belakang, rumusan masalah, tujuan penelitian, manfaat penelitian, ruang lingkup penelitian, dan sistematika penulisan.

**BAB II TINJAUAN PUSTAKA.** Bab ini memuat *state of the art* dan landasan teori mengenai *helpdesk* dan manajemen tiket, prioritas berdasarkan dampak dan urgensi, LLM, *prompt engineering* dan keluaran terstruktur, Gemini API, Telegram Bot API, teknologi pengembangan sistem, metode *prototype*, serta metode pengujian dan ukuran statistik yang digunakan.

**BAB III METODE PENELITIAN.** Bab ini berisi lokasi dan waktu, alat dan bahan, metode pengumpulan data, metode pengembangan sistem, rancangan triase dan pertanyaan klarifikasi, serta rancangan pengujian dan evaluasi.

**BAB IV JADWAL KERJA.** Bab ini berisi jadwal pelaksanaan penelitian.

**DAFTAR PUSTAKA.** Bagian ini berisi seluruh referensi yang dikutip dalam penyusunan proposal tugas akhir.

## Daftar pustaka Bab I

Urutan nomor mengikuti urutan kutipan. Kunci dalam kurung siku merujuk ke [docs/reference](../reference/README.md) dan `referensi.bib`.

[1] B. Junadi, "Rancangan Sistem Informasi IT Helpdesk berbasis Web Pada PT. Nusa Raya Cipta Tbk.," *Jutisi : Jurnal Ilmiah Teknik Informatika dan Sistem Informasi*, vol. 13, no. 2, p. 1434, Agu. 2024, doi: 10.35889/jutisi.v13i2.2225. `[Jutisi2024]`

[2] I. I. Rizky and B. Y. Geni, "LINTASHELP: Pengembangan Sistem Pemantauan Helpdesk untuk Manajemen Trouble Ticket di PT Aplikanusa Lintasarta," *JATI (Jurnal Mahasiswa Teknik Informatika)*, vol. 9, no. 6, pp. 9739-9744, Nov. 2025, doi: 10.36040/jati.v9i6.15718. `[JATI2025]`

[3] AXELOS, *ITIL Foundation: ITIL 4 Edition*. London, U.K.: TSO, 2019. `[AXELOS2019]`

[4] J. S. Undjung, I. M. Hariawan, G. L. Riany, N. Putriani, and S. Jayanti, "Perancangan Sistem Informasi Helpdesk Berbasis Website Pada DISKOMINFOSANTIK Provinsi Kalimantan Tengah," *Jurnal Sistem Informasi, Manajemen dan Teknologi Informasi*, vol. 2, no. 1, pp. 51-66, Jan. 2024, doi: 10.33020/jsimtek.v2i1.529. `[JSIMTEK2024]`

[5] N. Crosley and I. Wasito, "Improving IT Support Efficiency Using AI-Driven Ticket Random Forest Classification Technique," *sinkron*, vol. 8, no. 4, pp. 2283-2293, Okt. 2023, doi: 10.33395/sinkron.v8i4.12925. `[Sinkron2023]`

[6] G. C. A. Wibowo, D. M. Simanjuntak, and H. J. Christanto, "Web-Based IT Helpdesk System with Naive Bayes Automatic Ticket Classification Using Laravel," *NUANSA INFORMATIKA*, vol. 20, no. 2, pp. 102-109, Jul. 2026, doi: 10.25134/ilkom.v20i2.626. `[Ilkom2026]`

[7] P. A. Arismandika, K. Y. E. Aryanto, and I. M. G. Sunarya, "Helpdesk Ticket Classification for Technician Assignment Routes Using BiLSTM," *Jurnal Ilmiah Merpati (Menara Penelitian Akademika Teknologi Informasi)*, vol. 11, no. 1, p. 50, Apr. 2023, doi: 10.24843/jim.2023.v11.i01.p05. `[JIM2023]`

[8] R. N. T. Shanty, C. A. Swastyastu, and A. Wikanningrum, "Pengembangan Telegram Chatbot Berbasis Natural Language Processing Terintegrasi dengan Sistem Informasi Inventory Koperasi Universitas Dr. Soetomo," *SISFOTENIKA*, vol. 16, no. 2, pp. 39-53, Jul. 2026, doi: 10.30700/sisfotenika.v16i2.645. `[Sisfotenika2026]`

[9] P. H. Susilo, H. Suhamnas, and A. S. Budi, "AI-Integrated Helpdesk Ticketing with Contextual Chatbot and Automated Ticket Generation," *Compiler*, vol. 15, no. 2, p. 97, Des. 2026, doi: 10.28989/compiler.v15i2.4281. `[Susilo2026]`

[10] A. Carroll, D. Brown, D. Silvio, J. Maszatics, and D. A. Hanauer, "Evaluating large language models for automated REDCap support ticket triage and response," *JAMIA Open*, vol. 9, no. 3, Art. no. ooag073, Mei 2026, doi: 10.1093/jamiaopen/ooag073. `[Carroll2026]`

[11] T. B. Brown et al., "Language Models are Few-Shot Learners," in *Advances in Neural Information Processing Systems 33 (NeurIPS 2020)*, 2020. arXiv:2005.14165. `[Brown2020]`

[12] T. Kojima, S. S. Gu, M. Reid, Y. Matsuo, and Y. Iwasawa, "Large Language Models are Zero-Shot Reasoners," in *Advances in Neural Information Processing Systems 35 (NeurIPS 2022)*, 2022. arXiv:2205.11916. `[Kojima2022]`

[13] F. Gilardi, M. Alizadeh, and M. Kubli, "ChatGPT outperforms crowd workers for text-annotation tasks," *Proceedings of the National Academy of Sciences*, vol. 120, no. 30, Art. no. e2305016120, Jul. 2023, doi: 10.1073/pnas.2305016120. `[Gilardi2023]`

[14] Z. Ji et al., "Survey of Hallucination in Natural Language Generation," *ACM Computing Surveys*, vol. 55, no. 12, pp. 1-38, Mar. 2023, doi: 10.1145/3571730. `[Ji2023]`

[15] F. Gu, Z. Li, C. R. Colon, B. Evans, I. Mondal, and J. L. Boyd-Graber, "Large Language Models Are Effective Human Annotation Assistants, But Not Good Independent Annotators," in *Findings of the Association for Computational Linguistics: ACL 2026*, 2026, pp. 71-89, doi: 10.18653/v1/2026.findings-acl.4. `[Gu2026]`

[16] Y. Fitrisia and M. Owen, "Heavy Equipment Rental Information System Development using the Prototyping Method," *Journal of Applied Informatics and Computing*, vol. 9, no. 2, pp. 475-482, Mar. 2025, doi: 10.30871/jaic.v9i2.9231. `[JAIC2025]`
