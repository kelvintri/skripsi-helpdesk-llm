# BAB I PENDAHULUAN

> Draf proposal versi LLM, terpisah dari proposal v1 (SAW). Data perusahaan diambil dari proposal v1. Teks bertanda `[[...]]` wajib diisi penulis. Angka bertanda `{{...}}` adalah nilai contoh (dummy) agar naskah rapi, dan wajib diganti data nyata sebelum diserahkan. Semua rujukan diambil dari [docs/reference](../reference/README.md). Metadatanya sudah dicek ke Crossref atau arXiv, tetapi isi naskah tetap harus dibaca penulis sebelum dikutip.

**Judul kerja (13 kata):** Sistem Informasi Helpdesk dengan Triase Tiket Berbasis Large Language Model di PT XYZ

## 1.1 Latar Belakang

Komputer, jaringan, dan aplikasi merupakan perangkat yang esensial dalam mendukung operasional harian perusahaan. Apabila komponen tersebut mengalami gangguan, pekerjaan dan aktivitas karyawan juga ikut terhambat. Guna menangani hal tersebut, perusahaan membutuhkan unit *helpdesk* atau *IT support* yang memiliki tanggung jawab dalam menerima serta menyelesaikan laporan gangguan atau masalah dari karyawan [1]. Pada umumnya, *helpdesk* dijalankan dengan sistem tiket, sehingga setiap laporan yang masuk tercatat dan perkembangan penanganannya dapat dipantau [2]. Selain itu, kerangka ITIL digunakan untuk menentukan prioritas penanganan berdasarkan dampak terhadap pengguna atau proses bisnis serta urgensi atau kecepatan penyelesaian gangguan [3].

PT XYZ merupakan perusahaan konstruksi dengan jumlah karyawan sekitar 1.500 orang yang tersebar di kantor pusat dan lokasi proyek. Saat ini, layanan *IT support* hanya ditangani oleh dua staf di kantor pusat yang melayani seluruh pengguna, baik di kantor pusat maupun di lokasi proyek, secara *remote*. Berdasarkan pengalaman penulis selama enam tahun sebagai *IT support* di perusahaan ini, pencatatan aktivitas masih dilakukan secara manual karena laporan hanya disampaikan secara lisan, melalui telepon, atau WhatsApp tanpa menggunakan formulir atau sistem tiket. Pencatatan yang tersedia hanya berupa *Service List* yang memuat jenis pekerjaan, status, dan tanggal selesai. Pada periode September 2025 hingga Oktober 2026, tercatat 235 pekerjaan, dengan mayoritas berupa instalasi aplikasi, yaitu sekitar 75%.

Pelaporan yang masih dilakukan secara manual di PT XYZ menimbulkan tiga permasalahan operasional utama. Pertama, pencatatan laporan belum menggunakan sistem tiket sehingga riwayat penanganan laporan sulit dipantau dan dievaluasi. Kedua, penyampaian laporan oleh karyawan di lokasi proyek saat ini masih dilakukan secara informal melalui pesan singkat. Laporan yang masuk melalui pesan tersebut belum memuat informasi mengenai dampak dan urgensinya, seperti berapa banyak pengguna yang terdampak dan tenggat waktu pekerjaan yang terganggu. Oleh karena itu, petugas perlu menghubungi kembali pelapor satu per satu sebelum dapat menentukan laporan mana yang harus ditangani terlebih dahulu. Saat ini, klarifikasi tersebut rata-rata dilakukan sebanyak {{tiga}} kali untuk setiap laporan. Ketiga, penentuan urutan penanganan laporan masih dilakukan berdasarkan penilaian subjektif dari petugas dan belum didokumentasikan secara sistematis.

Penelitian terdahulu mengenai sistem *helpdesk* berbasis web di bidang konstruksi [1] dan pemerintahan [4] umumnya berfokus pada pengembangan formulir untuk mencatat laporan pengguna. Algoritma seperti *Random Forest* [5] (untuk lebih dari 1.000 tiket), *Multinomial Naive Bayes* [6], dan BiLSTM [7] memerlukan arsip tiket yang telah diberi label untuk melatih model klasifikasi, sedangkan PT XYZ belum memiliki arsip tersebut. Metode lain, seperti chatbot Telegram yang memanfaatkan NLP [8], umumnya hanya menyediakan layanan informasi dan belum melakukan triase tiket. Pada penelitian yang menggunakan LLM [9], sistem *helpdesk* web dikembangkan untuk membuat draf tiket berdasarkan percakapan pengguna dan diuji dengan 30 skenario buatan. Evaluasi model GPT-4o [10] dilakukan untuk mengkategorikan 90 tiket dukungan nyata dari pusat medis akademik. Namun, penelitian-penelitian tersebut [9], [10] belum menguji aspek dampak dan urgensi pada laporan berbahasa Indonesia yang informal, maupun penggunaan pertanyaan klarifikasi pada sistem berbasis LLM.

*Large Language Model* (LLM) mampu mengerjakan tugas baru tanpa harus dilatih ulang, cukup dengan diberikan instruksi beserta beberapa contoh [11], [12]. Dalam tugas anotasi teks, ChatGPT dengan pendekatan *zero-shot* menghasilkan akurasi yang lebih tinggi sekitar 25 poin persentase dibandingkan pekerja *crowdsourcing* [13]. Meskipun demikian, jawaban yang dihasilkan LLM tidak selalu akurat walaupun terlihat meyakinkan [14]. Karena risiko tersebut, LLM lebih sesuai ditempatkan sebagai asisten dan bukan sebagai penilai utama [15]. Pada penelitian ini, LLM berperan membantu proses triase dari pesan informal yang dikirimkan oleh pelapor. Hasil triase tersebut akan dibandingkan dengan penilaian pakar, dan petugas dapat melakukan perbaikan apabila terdapat hasil yang keliru.

Berdasarkan permasalahan dan referensi yang telah diuraikan, penelitian ini akan membangun sebuah sistem informasi *helpdesk* di PT XYZ dengan Telegram Bot sebagai media pelaporan. Pemilihan Telegram didasarkan pada penggunaannya selama ini sebagai aplikasi internal perusahaan. Laporan disampaikan oleh karyawan melalui percakapan dengan bot, yang selanjutnya dibaca oleh LLM untuk menentukan kategori, dampak dan urgensinya. Sistem akan mengirimkan pertanyaan klarifikasi kepada pelapor apabila terdapat informasi dampak atau urgensi yang belum lengkap. Kedua informasi tersebut kemudian digunakan oleh sistem untuk menetapkan level prioritas berdasarkan matriks dampak dan urgensi [3]. Laporan yang telah menjadi tiket selanjutnya dipantau dan ditangani oleh petugas melalui dasbor web. Pengembangan sistem dilakukan dengan metode *prototype* agar kebutuhan pengguna dapat diakomodasi secara bertahap [16]. Pengujian yang dilakukan meliputi *black box testing*, uji kesesuaian hasil triase terhadap penilaian pakar sebelum dan sesudah klarifikasi, *User Acceptance Testing* (UAT) dan *System Usability Scale* (SUS).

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

1. Bagi karyawan, penelitian ini memberikan kemudahan dalam menyampaikan laporan melalui Telegram dengan menggunakan bahasa sehari-hari, tanpa harus mengisi formulir. Informasi mengenai perkembangan penanganan laporan juga dapat diterima melalui aplikasi yang sama.
2. Bagi *IT support*, laporan yang diterima sudah berbentuk tiket yang dilengkapi dengan kategori, dampak, urgensi dan level prioritas, sehingga dapat mengurangi kebutuhan petugas untuk menanyakan informasi dasar kepada setiap pelapor.
3. Bagi Kabag/Manager IT, sistem menyediakan data riwayat laporan seperti jumlah, kategori, prioritas dan waktu penanganan yang dapat digunakan sebagai dasar dalam mengevaluasi layanan *IT support*.
4. Bagi pengembangan keilmuan, penelitian ini diharapkan dapat menjadi referensi mengenai tingkat ketepatan LLM dalam melakukan triase tiket pada laporan berbahasa Indonesia informal tanpa menggunakan data latih, serta pengaruh dari pertanyaan klarifikasi terhadap ketepatan hasil triase tersebut.

## 1.5 Ruang Lingkup Penelitian

Batasan ruang lingkup penelitian ini ditetapkan sebagai berikut:

1. Penelitian dilakukan pada layanan *IT support* PT XYZ di *head office*, dengan pelapor dari *head office* dan *site* proyek.
2. Pengguna sistem terdiri atas tiga hak akses:
   a. Karyawan, sebagai pelapor yang mengaktifkan akun pelapor melalui tautan undangan (*invitation link*), membuat tiket, dan memantau status penanganan melalui Telegram Bot.
   b. *IT Support*, yang menerima notifikasi di grup Telegram IT, menangani tiket melalui dasbor web, mengoreksi hasil triase bila perlu, dan mengubah status tiket.
   c. Kabag/Manager IT, yang memantau dasbor dan laporan tiket serta mengelola akun pengguna.
3. Laporan yang ditangani oleh sistem hanya mencakup lima kategori, yaitu *software*, *hardware*, jaringan, akun dan *printer*.
4. Peran LLM dibatasi pada penentuan kategori, dampak dan urgensi laporan berdasarkan isi percakapan. Adapun level prioritas P1 sampai P4 tidak dihasilkan langsung oleh LLM, melainkan ditetapkan oleh sistem melalui matriks dampak dan urgensi yang dijelaskan secara rinci pada Bab III.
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
