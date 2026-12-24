# BAB II TINJAUAN PUSTAKA

## 2.1 *State of the Art*

Bagian *state of the art* menyajikan ringkasan penelitian terdahulu yang relevan dengan pengembangan sistem informasi *helpdesk*, klasifikasi dan triase tiket otomatis, pemanfaatan *Large Language Model* (LLM), serta integrasi chatbot Telegram. Peninjauan mencakup sembilan publikasi periode 2023 hingga 2026 yang meliputi pendekatan berbasis LLM, *machine learning* dan *deep learning* konvensional, chatbot *Retrieval-Augmented Generation* (RAG) maupun Telegram, serta *helpdesk* web pada industri konstruksi di Indonesia. Ringkasan penelitian terdahulu tersebut ditampilkan pada Tabel 2.1.

Table: Tabel 2.1 *State of the Art*

| No | Peneliti dan Tahun | Judul Penelitian | Hasil Penelitian |
|---|---|---|---|
| 1 | Susilo, Suhamnas, dan Budi (2026) [1] | *AI-Integrated Helpdesk Ticketing with Contextual Chatbot and Automated Ticket Generation* | Mengembangkan *helpdesk* web berbasis LLM melalui OpenRouter dengan percakapan kontekstual dan penyusunan draf tiket otomatis. Uji 30 skenario buatan menurunkan rata-rata waktu penyiapan tiket dari 66,30 detik menjadi 31,77 detik (turun 52,09%) dengan kesesuaian kategori 100%, tetapi kesesuaian prioritas hanya 33,33% karena kecenderungan menaikkan tingkat insiden rendah dan sedang. |
| 2 | Carroll dkk. (2026) [2] | *Evaluating Large Language Models for Automated REDCap Support Ticket Triage and Response* | Mengevaluasi GPT-4o tanpa dan dengan RAG pada 90 tiket dukungan nyata dibandingkan penilaian pakar. Kategorisasi mencapai kesesuaian tinggi (kappa sekitar 0,85; akurasi 81% sampai 89%), sedangkan GPT-4o standar paling sesuai pada penilaian kompleksitas dibandingkan varian RAG yang cenderung melebihkan kompleksitas. |
| 3 | Paket dkk. (2024) [3] | *IT Service Desk Ticket Classification via Large Language Models* | Membandingkan LLM (Titan, Llama, Mistral) terhadap model BERT menggunakan *zero-shot*, *fine-tuning*, dan RAG pada klasifikasi 172 kategori tiket layanan TI berbahasa Turki. Hasil menunjukkan model BERT mengungguli LLM yang tidak dilatih khusus ketika jumlah kategori sangat besar. |
| 4 | Crosley dan Wasito (2023) [4] | *Improving IT Support Efficiency Using AI-Driven Ticket Random Forest Classification Technique* | Mengklasifikasikan dan memprioritaskan tiket *IT support* pada perusahaan di Indonesia menggunakan *Random Forest* yang diperkaya atribut urgensi, dampak, keahlian, serta pengayaan teks GPT-3. Pendekatan ini memerlukan pengumpulan lebih dari 1.000 tiket historis dari sistem GLPI. |
| 5 | Wibowo, Simanjuntak, dan Christanto (2026) [5] | *Web-Based IT Helpdesk System with Naive Bayes Automatic Ticket Classification Using Laravel* | Membangun *helpdesk* web Laravel 10 yang terintegrasi dengan *microservice* *Multinomial Naive Bayes* dan TF-IDF. Model dilatih pada 450 tiket berlabel lima kategori dengan akurasi uji 88,9%, *macro*-F1 87,6%, uji *black box* 100%, dan skor SUS 76,25 pada 25 responden. |
| 6 | Arismandika, Aryanto, dan Sunarya (2023) [6] | *Helpdesk Ticket Classification for Technician Assignment Routes Using BiLSTM* | Menerapkan *deep learning* BiLSTM pada 160.000 data permintaan *helpdesk* (128.000 latih dan 32.000 uji) dalam 13 label rute penugasan teknisi, menghasilkan akurasi 91,18%, *precision* 95,05%, dan *recall* 93,28%. |
| 7 | Pratama dan Sisephaputra (2024) [7] | *Pengembangan Sistem Helpdesk Menggunakan Chatbot dengan Metode Retrieval-Augmented Generation (RAG)* | Mengembangkan chatbot *helpdesk* kampus berbasis FastAPI dan Next.js yang memadukan Gemini dan pencarian semantik FAISS. Sistem berfokus menjawab pertanyaan administratif dari dokumen, bukan melakukan triase tiket gangguan. |
| 8 | Shanty, Swastyastu, dan Wikanningrum (2026) [8] | *Pengembangan Telegram Chatbot Berbasis Natural Language Processing Terintegrasi dengan Sistem Informasi Inventory Koperasi Universitas Dr. Soetomo* | Mengintegrasikan chatbot Telegram berbasis pemrosesan bahasa alami melalui arsitektur *webhook* untuk pengecekan stok, harga, dan kategori barang secara *real-time* dengan keberhasilan pengenalan *intent* fungsional 86%, tetapi belum menangani triase laporan gangguan TI. |
| 9 | Junadi (2024) [9] | *Rancangan Sistem Informasi IT Helpdesk Berbasis Web pada PT. Nusa Raya Cipta Tbk.* | Merancang sistem informasi *IT helpdesk* berbasis web dengan metode *waterfall* pada perusahaan konstruksi yang sebelumnya menerima laporan manual dan melalui WhatsApp. Pencatatan tiket menjadi terstruktur, tetapi pelaporan masih mengandalkan formulir web tanpa triase otomatis. |

Berdasarkan ringkasan pada Tabel 2.1, penelitian terdahulu dapat dikategorikan menjadi tiga kelompok, yang masing-masing belum sepenuhnya memenuhi kebutuhan PT XYZ. Kelompok pertama mencakup penelitian yang mengembangkan *helpdesk* konvensional berbasis web pada perusahaan konstruksi dan layanan TI [9], [10]. Sistem yang dihasilkan meningkatkan keteraturan pencatatan laporan, namun pelapor masih harus mengisi formulir secara manual dan penentuan prioritas masih bersifat subjektif. Kelompok kedua menggunakan metode *machine learning* dan *deep learning*, seperti *Random Forest*, *Multinomial Naive Bayes*, dan BiLSTM [4], [5], [6]. Meskipun metode ini menghasilkan kinerja klasifikasi yang tinggi, penerapannya di PT XYZ terkendala oleh kebutuhan data tiket historis berlabel dalam jumlah besar, yang saat ini belum tersedia. Kelompok ketiga terdiri atas penelitian yang telah memanfaatkan chatbot atau LLM [1], [2], [3], [7], [8]. Namun, pemanfaatannya masih terbatas pada penjawaban pertanyaan berbasis dokumen RAG, penyediaan informasi inventaris, serta klasifikasi. Belum terdapat penelitian yang mengukur pengaruh pertanyaan klarifikasi terhadap hasil triase, khususnya pada laporan berbahasa Indonesia informal.

Temuan Susilo dkk. [1] menunjukkan bahwa penentuan prioritas secara langsung oleh LLM hanya mencapai tingkat kesesuaian 33,33%, karena model cenderung menaikkan tingkat insiden rendah dan sedang. Hal ini menandakan perlunya aturan kebijakan atau validasi manusia dalam penentuan prioritas. Paket dkk. [3] juga menegaskan bahwa LLM tanpa pelatihan khusus mengalami kesulitan ketika jumlah kelas sangat besar (172 kategori), sehingga pembatasan kategori pada lima kelas operasional yang jelas menjadi penting. Berdasarkan temuan tersebut, penelitian ini merancang proses triase berbasis LLM tanpa pelatihan ulang model melalui percakapan pada Telegram Bot. Melalui percakapan ini, LLM mengekstraksi kategori yang terdiri dari lima kelas, dampak, dan urgensi ke dalam keluaran terstruktur. Jika informasi dampak atau urgensi belum lengkap, sistem akan mengajukan pertanyaan klarifikasi kepada pelapor. Prioritas P1 hingga P4 kemudian dihitung secara deterministik menggunakan matriks dampak dan urgensi. Hasil triase selanjutnya diuji kesesuaiannya terhadap penilaian pakar menggunakan laporan nyata dari PT XYZ.

## 2.2 *Helpdesk* dan Manajemen Tiket

Dalam layanan teknologi informasi (TI), *helpdesk* berfungsi sebagai titik kontak utama bagi pengguna yang mengalami gangguan atau membutuhkan layanan tertentu. Melalui *helpdesk*, laporan gangguan diterima dan permintaan layanan ditangani agar aktivitas kerja pengguna dapat berjalan kembali [9], [10]. Pelaporan yang hanya mengandalkan penyampaian lisan, telepon, atau pesan singkat tanpa pencatatan terpusat dapat menyebabkan laporan tercecer dan menyulitkan pemantauan progres penanganan. Selain itu, riwayat penyelesaian tidak terdokumentasi sehingga tidak dapat digunakan untuk evaluasi layanan [9], [10], [11].

Pengelolaan *helpdesk* saat ini umumnya menggunakan sistem manajemen tiket (*ticketing system*). Setiap laporan yang masuk akan dibuatkan satu tiket dengan nomor unik yang menyimpan informasi mengenai pelapor, deskripsi gangguan, kategori, tingkat prioritas, penanggung jawab, status, serta waktu penanganan [10], [11]. Tahapan yang dilalui tiket meliputi pencatatan (*logging*), pengelompokan (*categorization*), penentuan prioritas (*prioritization*), penugasan, penyelesaian (*resolution*), dan penutupan (*closure*) [12]. Dengan sistem tiket, petugas *IT support* dapat memantau antrean pekerjaan secara transparan, sedangkan pimpinan TI memperoleh data riwayat sebagai dasar evaluasi kinerja layanan [10].

## 2.3 Prioritas Tiket Berdasarkan Dampak dan Urgensi

Kerangka *Information Technology Infrastructure Library* (ITIL) 4 mendefinisikan manajemen insiden (*incident management*) sebagai praktik untuk meminimalkan dampak negatif insiden dengan memulihkan operasional layanan secepat mungkin [12]. Ketika jumlah laporan melebihi kapasitas penanganan tim *IT support*, insiden harus diurutkan menggunakan mekanisme prioritas yang objektif dan terdokumentasi [12].

Penentuan prioritas pada ITIL 4 didasarkan pada dua dimensi utama [12]:

1. Dampak (*impact*), yaitu tingkat pengaruh suatu insiden terhadap proses bisnis, jumlah pengguna yang terganggu, atau layanan kritis perusahaan.
2. Urgensi (*urgency*), yaitu seberapa cepat insiden harus diselesaikan berdasarkan tenggat pekerjaan, ketersediaan solusi sementara (*workaround*), serta konsekuensi apabila penanganan tertunda.

Kombinasi nilai dampak dan urgensi dipetakan ke dalam matriks prioritas empat tingkat (P1 hingga P4) sebagaimana ditunjukkan pada Tabel 2.2. Pemisahan proses ekstraksi nilai dampak dan urgensi dari perhitungan prioritas melalui matriks kebijakan bertujuan menjaga konsistensi urutan penanganan dan mencegah kecenderungan LLM menaikkan level prioritas secara tidak konsisten [1], [12].

Table: Tabel 2.2 Matriks Penentuan Prioritas Berdasarkan Dampak dan Urgensi

| Dampak / Urgensi | Urgensi Tinggi | Urgensi Sedang | Urgensi Rendah |
|---|---|---|---|
| Dampak Tinggi | P1 (Kritis) | P2 (Tinggi) | P3 (Sedang) |
| Dampak Sedang | P2 (Tinggi) | P3 (Sedang) | P4 (Rendah) |
| Dampak Rendah | P3 (Sedang) | P4 (Rendah) | P4 (Rendah) |

## 2.4 *Large Language Model* (LLM)

*Large Language Model* (LLM) adalah model bahasa berbasis arsitektur Transformer berskala besar yang dilatih awal (*pre-trained*) menggunakan korpus teks sangat luas, sehingga mampu memahami konteks, menalar instruksi, dan menghasilkan teks bahasa alami lintas tugas [13]. Perkembangan skala parameter dan data pralatih menghasilkan kemampuan pembelajaran dalam konteks (*in-context learning*), yaitu kemampuan model menyelesaikan tugas baru hanya dari instruksi (*zero-shot*) atau dengan sedikit contoh pada masukan (*few-shot*) tanpa pelatihan ulang bobot model [14], [15].

LLM dapat digunakan untuk klasifikasi dan anotasi teks melalui pendekatan *zero-shot* maupun *few-shot*, sehingga cocok bagi organisasi yang belum memiliki data berlabel dalam jumlah besar [16]. Pada pengujian terhadap empat dataset anotasi teks, akurasi *zero-shot* ChatGPT tercatat rata-rata sekitar 25 poin persentase lebih tinggi dibandingkan pekerja *crowdsourcing* [17]. Penelitian lain yang membandingkan sepuluh model dengan skema pelatihan berbeda juga menunjukkan bahwa model generatif berukuran besar tetap menghasilkan kinerja klasifikasi teks yang kompetitif meskipun hanya diberikan sedikit contoh latih atau tanpa contoh sama sekali [16].

Meskipun memiliki kemampuan bahasa yang kuat, LLM tetap memiliki keterbatasan keandalan. Salah satu kelemahan dari model bahasa adalah halusinasi (*hallucination*), yaitu kondisi ketika model menghasilkan informasi yang terlihat runtut dan meyakinkan, namun tidak sesuai dengan fakta atau masukan dari pengguna [18]. Penelitian mengenai kolaborasi manusia dan LLM pada tugas anotasi juga menunjukkan bahwa LLM efektif digunakan sebagai asisten untuk mempercepat pekerjaan manusia, tetapi belum tepat dijadikan sebagai penilai mandiri tanpa adanya verifikasi dari pakar [2], [19]. Guna mengurangi risiko tersebut, peran LLM pada sistem *helpdesk* ini dibatasi pada ekstraksi informasi terstruktur dan pengajuan pertanyaan klarifikasi apabila data belum cukup. Petugas *IT support* juga tetap memiliki kewenangan untuk mengoreksi hasilnya.

## 2.5 *Prompt Engineering*, Keluaran Terstruktur, dan Pertanyaan Klarifikasi

Pada tugas yang dikerjakan tanpa pelatihan ulang, kualitas keluaran LLM sangat dipengaruhi oleh perancangan instruksi masukan atau *prompt engineering*. Perancangan ini mencakup penentuan peran sistem, definisi kategori, kriteria penilaian, serta pemberian contoh kasus yang jelas dalam *prompt* [14], [16]. Keluaran LLM dalam bentuk teks bebas memiliki format yang mudah berubah, sehingga hasil ekstraksi informasi dari percakapan sulit untuk langsung disimpan ke basis data. Permasalahan ini dapat diatasi dengan keluaran terstruktur (*structured output*), yaitu pendekatan yang mengharuskan respons model mengikuti skema JSON yang telah ditetapkan. Dengan skema tersebut, setiap bidang memiliki tipe data yang jelas, dan bidang seperti kategori, dampak, dan urgensi hanya dapat diisi dengan daftar nilai (*enum*) yang valid [20], [21]. Penelitian tentang ekstraksi pengetahuan terstruktur dari percakapan menunjukkan bahwa penggunaan *prompt* yang tepat bersama validasi skema JSON meningkatkan akurasi hasil penguraian dan menjaga validitas struktur data [20].

Pada pelaporan gangguan melalui aplikasi pesan singkat, pesan pertama pengguna sering bersifat ringkas dan ambigu sehingga tidak langsung mencantumkan jumlah pengguna yang terdampak atau tenggat pekerjaan. Riset mutakhir menunjukkan bahwa LLM standar cenderung langsung menebak satu tafsir dari permintaan ambigu daripada menanyakan informasi yang kurang [22]. Kemampuan mengajukan pertanyaan klarifikasi (*clarifying questions*) dalam dialog berorientasi tugas (*task-oriented dialog*) merupakan komponen penting agar model dapat menggali fakta yang hilang secara proaktif sebelum mengambil keputusan [22], [23]. Hasil pengujian pada ClarQ4LLM, yaitu *benchmark* untuk dialog berorientasi tugas, menunjukkan bahwa LLM masih mengalami kesulitan dalam memperoleh informasi melalui klarifikasi multi-giliran, sehingga alur percakapannya perlu dirancang dengan batasan yang terarah [23]. Berdasarkan hal tersebut, jumlah pertanyaan klarifikasi pada penelitian ini dibatasi dan hanya diajukan untuk melengkapi informasi dampak atau urgensi. Ketepatan triase sebelum dan sesudah klarifikasi kemudian diukur untuk mengetahui perubahan yang terjadi.

## 2.6 Gemini API

Gemini merupakan keluarga model multimodal berbasis Transformer yang dikembangkan Google dengan variasi ukuran model untuk beragam kebutuhan penalaran dan efisiensi latensi [24]. Akses terprogram ke keluarga model Gemini disediakan melalui layanan antarmuka pemrograman Gemini API [25].

Gemini API dipilih sebagai layanan LLM pada sistem *helpdesk* PT XYZ karena dua alasan utama, yaitu kemampuan pengaturan keluaran dan perlindungan data perusahaan. Pengaturan keluaran dilakukan melalui fitur *structured outputs* dengan menyertakan skema JSON pada permintaan API, sehingga respons model memiliki struktur yang dapat langsung diproses oleh sistem [21].

Kerahasiaan data menjadi perhatian utama karena karyawan dapat mencantumkan informasi operasional perusahaan dalam laporan yang disampaikan. Oleh karena itu, penelitian ini menggunakan layanan berbayar (*paid tier*). Ketentuan layanan tambahan Gemini API menyatakan bahwa masukan dan respons pengguna layanan berbayar tidak digunakan Google untuk meningkatkan produknya, sedangkan pada layanan gratis berlaku ketentuan berbeda [26]. Selain itu, data uji yang diambil dari riwayat percakapan dianonimkan terlebih dahulu sebelum digunakan.

## 2.7 Telegram Bot API

Telegram menyediakan sebuah antarmuka pemrograman aplikasi (API) berbasis HTTP yang dapat dimanfaatkan pengembang untuk mengintegrasikan layanan dalam bentuk bot. Melalui Bot API Telegram, pengguna dapat berinteraksi langsung dengan aplikasi menggunakan akun Telegram yang telah tersedia tanpa perlu memasang aplikasi tambahan. Bentuk interaksi tersebut meliputi pengiriman pesan teks seperti percakapan biasa, pemilihan tombol interaktif (*inline keyboard*), maupun penggunaan perintah singkat (*command*) [27].

Integrasi antara server sistem *helpdesk* dan Telegram dilakukan melalui mekanisme *webhook* HTTPS, yaitu pengiriman pembaruan pesan secara langsung dari server Telegram ke titik akhir (*endpoint*) aplikasi begitu pengguna mengirim pesan [27]. Pendekatan *webhook* pada chatbot Telegram telah terbukti efektif menghubungkan percakapan bahasa alami pengguna dengan sistem informasi internal secara *real-time* [8]. Selain melayani percakapan pelapor secara pribadi, bot juga dapat mengirimkan notifikasi tiket baru beserta level prioritasnya ke grup Telegram tim *IT support* dan mengirimkan pembaruan status tiket kembali kepada pelapor [27].

## 2.8 Teknologi Pengembangan Sistem

Pembangunan sistem informasi *helpdesk* berbasis web dan bot Telegram ini menggunakan tumpukan teknologi modern yang mendukung konsistensi tipe data dari sisi server hingga antarmuka pengguna.

### 2.8.1 TanStack Start dan TypeScript

TanStack Start merupakan *framework* pengembangan web *full-stack* yang dibangun di atas React. *Framework* ini menyediakan fitur *type-safe routing*, *server functions*, serta *server-side rendering* (SSR) yang memungkinkan pengembangan sisi klien dan server dalam satu proyek [28]. Pada penelitian ini, logika aplikasi dikembangkan menggunakan TypeScript, yaitu pengembangan dari JavaScript yang menambahkan sistem tipe statis sehingga ketidaksesuaian struktur data dapat diketahui pada saat kompilasi [29]. Penggunaan TanStack Start dan TypeScript memungkinkan skema tiket serta struktur keluaran LLM didefinisikan satu kali dan digunakan kembali pada *webhook* Telegram, layanan Gemini API, maupun dasbor web *IT support*.

### 2.8.2 PostgreSQL, Drizzle ORM, dan Better Auth

PostgreSQL merupakan sistem manajemen basis data objek-relasional (*object-relational database management system*) yang bersifat *open-source*. Sistem ini mendukung prinsip ACID dalam transaksi, integritas relasi antartabel, serta penyimpanan data dalam format JSON [30]. Koneksi antara aplikasi TypeScript dan basis data menggunakan Drizzle ORM, sebuah pustaka *Object-Relational Mapping* yang ringan dan memanfaatkan skema TypeScript untuk mendefinisikan tabel serta menjalankan kueri SQL secara *type-safe*, sambil tetap memberikan keleluasaan dalam pengelolaan kueri relasional [31]. Mekanisme autentikasi dan pengelolaan sesi pengguna pada dasbor web menggunakan Better Auth yang diintegrasikan dengan PostgreSQL melalui *adapter* Drizzle ORM. Integrasi ini memungkinkan pengaturan hak akses berdasarkan peran tanpa membuka registrasi publik, serta memusatkan mekanisme pencabutan sesi bagi akun yang tidak lagi aktif [43].

### 2.8.3 Antarmuka shadcn/ui dan Penerapan Coolify pada VPS

Komponen antarmuka dasbor web dibangun menggunakan shadcn/ui, yaitu kumpulan komponen antarmuka yang dapat disalin langsung ke kode proyek dan dikustomisasi sehingga tampilan tabel tiket, filter prioritas, serta formulir koreksi triase tetap konsisten dan mudah diakses [32]. Penerapan aplikasi web, layanan *webhook* HTTPS, dan basis data PostgreSQL dilakukan pada *Virtual Private Server* (VPS) menggunakan Coolify, sebuah platform pengelolaan penerapan *self-hosted* berbasis kontainer yang menyederhanakan konfigurasi sertifikat TLS, variabel lingkungan, dan pembaruan rilis [33].

## 2.9 Metode Pengembangan *Prototype*

Pada metode *prototype*, pengguna dapat mencoba model awal sistem sebelum sistem dikembangkan secara penuh. Masukan dari percobaan tersebut digunakan untuk memperbaiki *prototype*, kemudian hasilnya dievaluasi kembali hingga sesuai dengan kebutuhan [34], [35]. Metode ini dipilih karena beberapa bagian sistem sulit ditentukan hanya melalui wawancara awal. Cara karyawan menuliskan laporan kepada bot, misalnya, baru dapat diamati setelah bot dicoba. Hal serupa berlaku untuk susunan pertanyaan klarifikasi dan tampilan dasbor yang digunakan oleh staf *IT support*.

Tahapan metode *prototype* secara umum meliputi pengumpulan kebutuhan pengguna, perancangan dan pembuatan *prototype* awal, evaluasi *prototype* bersama pengguna, perbaikan rancangan secara iteratif, implementasi sistem penuh, pengujian, serta penggunaan sistem [34], [35]. Penerapan metode *prototype* pada pengembangan sistem informasi operasional perusahaan terbukti mempercepat penyelesaian sistem serta menekan ketidaksesuaian fitur terhadap kebutuhan lapangan [34], [35].

## 2.10 Metode Pengujian dan Ukuran Evaluasi

Evaluasi sistem mencakup pengujian fungsional perangkat lunak, pengujian statistik terhadap ketepatan triase LLM, serta pengujian penerimaan dan kegunaan oleh pengguna akhir.

### 2.10.1 *Black Box Testing*

Pengujian *black box* adalah metode pengujian perangkat lunak yang berfokus pada fungsi sistem. Melalui metode ini, penguji memeriksa kesesuaian antara masukan yang diberikan, keluaran yang dihasilkan, dan kebutuhan pengguna tanpa perlu memahami struktur kode program di dalamnya [5], [10], [34]. Pada penelitian ini, skenario pengujian dirancang mengacu pada fungsi-fungsi utama sistem, yang meliputi pembuatan tiket melalui Telegram Bot, pengiriman notifikasi ke grup, perbaikan hasil triase, serta pengelolaan status tiket dan pelaporan melalui dasbor web [10], [34]. Keberhasilan setiap kasus uji ditentukan dengan membandingkan hasil aktual sistem terhadap hasil yang telah ditetapkan sebelumnya [5], [34].

### 2.10.2 Akurasi, *Macro*-F1, dan Kappa Berbobot

Pengujian ketepatan triase LLM terhadap penilaian pakar *IT support* merupakan masalah klasifikasi multi-kelas yang terdiri atas label nominal (lima kategori gangguan) dan label ordinal berjenjang (dampak, urgensi, dan prioritas P1 sampai P4) [36]. Tiga ukuran statistik digunakan secara saling melengkapi, yaitu akurasi, *macro*-F1, dan kappa berbobot.

Akurasi (*accuracy*) menyatakan proporsi prediksi yang tepat terhadap seluruh data uji [36]. Apabila $N$ menyatakan jumlah total sampel dan $\hat{y}_i = y_i$ menyatakan kecocokan label prediksi dengan label pakar, akurasi dirumuskan pada Rumus 2.1:

Formula: Rumus 2.1 Akurasi

$$
\text{Akurasi} = \frac{1}{N} \sum_{i=1}^{N} \mathbb{I}(\hat{y}_i = y_i)
$$

*Macro*-F1 merupakan rata-rata aritmetika nilai $F_1$ dari seluruh $C$ kelas tanpa pembobotan jumlah sampel tiap kelas [36], [37]. Ukuran ini penting ketika distribusi kategori tiket tidak seimbang (misalnya permintaan instalasi aplikasi jauh lebih dominan daripada gangguan perangkat keras) agar kinerja pada kategori minoritas tetap terukur adil [36], [37]. Dengan $P_c$ sebagai *precision* dan $R_c$ sebagai *recall* pada kelas $c$, *macro*-F1 dirumuskan pada Rumus 2.2:

Formula: Rumus 2.2 *Macro*-F1

$$
\text{Macro-}F_1 = \frac{1}{C} \sum_{c=1}^{C} \frac{2 P_c R_c}{P_c + R_c}
$$

Kappa berbobot (*weighted kappa*) merupakan ukuran kesepakatan terkoreksi peluang yang memperhitungkan jarak ketidakcocokan antarlabel pada skala ordinal [38], [39]. Pada variabel berurutan seperti prioritas P1 sampai P4, kesalahan klasifikasi antara P1 dan P4 jauh lebih berat daripada kesalahan antara P1 dan P2 sehingga pembobotan jarak lebih informatif dibandingkan akurasi semata [38]. Dengan $O_{ij}$ sebagai proporsi amatan, $E_{ij}$ sebagai proporsi harapan akibat peluang, dan $w_{ij}$ sebagai bobot ketidakcocokan antarkelas $i$ dan $j$, kappa berbobot dirumuskan pada Rumus 2.3 [38]:

Formula: Rumus 2.3 Kappa Berbobot

$$
\kappa_w = 1 - \frac{\sum_{i,j} w_{ij} O_{ij}}{\sum_{i,j} w_{ij} E_{ij}}
$$

Penggunaan statistik kappa perlu mempertimbangkan sensitivitasnya terhadap ketimpangan prevalensi kelas (*kappa paradox*), yaitu kondisi ketika nilai kappa tampak rendah meskipun persentase kesepakatan mentah tinggi [39]. Oleh karena itu, kappa berbobot dilaporkan bersama dengan akurasi, *macro*-F1, serta nilai kesepakatan antarpakar (*inter-rater agreement*) sebagai batas atas acuan [38], [39].

### 2.10.3 *User Acceptance Testing* (UAT) dan *System Usability Scale* (SUS)

*User Acceptance Testing* (UAT) adalah pengujian yang melibatkan pengguna akhir secara langsung dalam skenario operasional nyata untuk memastikan sistem memenuhi kebutuhan bisnis dan layak diterapkan [40]. Dalam penelitian ini, UAT menilai penerimaan karyawan sebagai pelapor di Telegram, staf *IT support* sebagai pengelola tiket, serta Kabag atau Manager IT sebagai pemantau laporan.

*System Usability Scale* (SUS) adalah kuesioner baku yang terdiri atas sepuluh pernyataan berskala Likert 1 (sangat tidak setuju) hingga 5 (sangat setuju) untuk mengukur persepsi kegunaan sistem secara cepat dan andal [35], [41], [42]. Pernyataan bernomor ganjil (1, 3, 5, 7, 9) bersifat positif, sedangkan pernyataan bernomor genap (2, 4, 6, 8, 10) bersifat negatif [41]. Total kontribusi dikalikan 2,5 untuk memperoleh skor pada rentang 0 hingga 100 sebagaimana dirumuskan pada Rumus 2.4 [41]:

Formula: Rumus 2.4 Skor *System Usability Scale* (SUS)

$$
\text{SUS} = 2{,}5 \times \left[ \sum_{i \in \{1,3,5,7,9\}} (x_i - 1) + \sum_{i \in \{2,4,6,8,10\}} (5 - x_i) \right]
$$

Berdasarkan tinjauan normatif SUS oleh Lewis [41], skor 68 merupakan nilai median (persentil ke-50) sebagai acuan kegunaan rata-rata dari berbagai sistem yang telah dievaluasi. Skor di atas 68 menunjukkan kegunaan di atas rata-rata, sedangkan skor di atas 80,3 umumnya dikategorikan sangat baik (*excellent*) [35], [40], [41]. Gabungan UAT dan SUS memberikan bukti penerimaan fungsional serta kemudahan penggunaan sistem dari perspektif pengguna PT XYZ [40], [42].

## Daftar pustaka

[1] P. H. Susilo, H. Suhamnas, and A. S. Budi, "AI-Integrated Helpdesk Ticketing with Contextual Chatbot and Automated Ticket Generation," *Compiler*, vol. 15, no. 2, p. 97, Des. 2026, doi: 10.28989/compiler.v15i2.4281. `[Susilo2026]`
[2] A. Carroll, D. Brown, D. Silvio, J. Maszatics, and D. A. Hanauer, "Evaluating large language models for automated REDCap support ticket triage and response," *JAMIA Open*, vol. 9, no. 3, Art. no. ooag073, Mei 2026, doi: 10.1093/jamiaopen/ooag073. `[Carroll2026]`
[3] E. Paket, G. Şenerkek, F. B. Akyol, and F. Salman, "IT Service Desk Ticket Classification via Large Language Models," in *2024 9th International Conference on Computer Science and Engineering (UBMK)*, 2024, pp. 135-140, doi: 10.1109/ubmk63289.2024.10773473. `[UBMK2024]`
[4] N. Crosley and I. Wasito, "Improving IT Support Efficiency Using AI-Driven Ticket Random Forest Classification Technique," *sinkron*, vol. 8, no. 4, pp. 2283-2293, Okt. 2023, doi: 10.33395/sinkron.v8i4.12925. `[Sinkron2023]`
[5] G. C. A. Wibowo, D. M. Simanjuntak, and H. J. Christanto, "Web-Based IT Helpdesk System with Naive Bayes Automatic Ticket Classification Using Laravel," *NUANSA INFORMATIKA*, vol. 20, no. 2, pp. 102-109, Jul. 2026, doi: 10.25134/ilkom.v20i2.626. `[Ilkom2026]`
[6] P. A. Arismandika, K. Y. E. Aryanto, and I. M. G. Sunarya, "Helpdesk Ticket Classification for Technician Assignment Routes Using BiLSTM," *Jurnal Ilmiah Merpati (Menara Penelitian Akademika Teknologi Informasi)*, vol. 11, no. 1, p. 50, Apr. 2023, doi: 10.24843/jim.2023.v11.i01.p05. `[JIM2023]`
[7] I. i. r. Pratama and B. Sisephaputra, "Pengembangan Sistem Helpdesk Menggunakan Chatbot Dengan Metode Retrieval-augmented Generation (Rag)," *Journal of Informatics and Computer Science (JINACS)*, vol. 6, no. 03, pp. 696-710, Nov. 2024, doi: 10.26740/jinacs.v6n03.p696-710. `[JINACS2024]`
[8] R. N. T. Shanty, C. A. Swastyastu, and A. Wikanningrum, "Pengembangan Telegram Chatbot Berbasis Natural Language Processing Terintegrasi dengan Sistem Informasi Inventory Koperasi Universitas Dr. Soetomo," *SISFOTENIKA*, vol. 16, no. 2, pp. 39-53, Jul. 2026, doi: 10.30700/sisfotenika.v16i2.645. `[Sisfotenika2026]`
[9] B. Junadi, "Rancangan Sistem Informasi IT Helpdesk berbasis Web Pada PT. Nusa Raya Cipta Tbk.," *Jutisi : Jurnal Ilmiah Teknik Informatika dan Sistem Informasi*, vol. 13, no. 2, p. 1434, Agu. 2024, doi: 10.35889/jutisi.v13i2.2225. `[Jutisi2024]`
[10] I. I. Rizky and B. Y. Geni, "LINTASHELP: Pengembangan Sistem Pemantauan Helpdesk untuk Manajemen Trouble Ticket di PT Aplikanusa Lintasarta," *JATI (Jurnal Mahasiswa Teknik Informatika)*, vol. 9, no. 6, pp. 9739-9744, Nov. 2025, doi: 10.36040/jati.v9i6.15718. `[JATI2025]`
[11] J. S. Undjung, I. M. Hariawan, G. L. Riany, N. Putriani, and S. Jayanti, "Perancangan Sistem Informasi Helpdesk Berbasis Website Pada DISKOMINFOSANTIK Provinsi Kalimantan Tengah," *Jurnal Sistem Informasi, Manajemen dan Teknologi Informasi*, vol. 2, no. 1, pp. 51-66, Jan. 2024, doi: 10.33020/jsimtek.v2i1.529. `[JSIMTEK2024]`
[12] AXELOS, *ITIL Foundation: ITIL 4 Edition*. London, U.K.: TSO, 2019. `[AXELOS2019]`
[13] W. X. Zhao et al., "A Survey of Large Language Models," arXiv preprint arXiv:2303.18223, 2023. `[Zhao2023]`
[14] T. B. Brown et al., "Language Models are Few-Shot Learners," in *Advances in Neural Information Processing Systems 33 (NeurIPS 2020)*, 2020. arXiv:2005.14165. `[Brown2020]`
[15] T. Kojima, S. S. Gu, M. Reid, Y. Matsuo, and Y. Iwasawa, "Large Language Models are Zero-Shot Reasoners," in *Advances in Neural Information Processing Systems 35 (NeurIPS 2022)*, 2022. arXiv:2205.11916. `[Kojima2022]`
[16] Y. Chae and T. Davidson, "Large Language Models for Text Classification: From Zero-Shot Learning to Instruction-Tuning," *Sociological Methods & Research*, vol. 55, no. 2, pp. 501-567, Apr. 2025, doi: 10.1177/00491241251325243. `[SMR2025]`
[17] F. Gilardi, M. Alizadeh, and M. Kubli, "ChatGPT outperforms crowd workers for text-annotation tasks," *Proceedings of the National Academy of Sciences*, vol. 120, no. 30, Art. no. e2305016120, Jul. 2023, doi: 10.1073/pnas.2305016120. `[Gilardi2023]`
[18] Z. Ji et al., "Survey of Hallucination in Natural Language Generation," *ACM Computing Surveys*, vol. 55, no. 12, pp. 1-38, Mar. 2023, doi: 10.1145/3571730. `[Ji2023]`
[19] F. Gu, Z. Li, C. R. Colon, B. Evans, I. Mondal, and J. L. Boyd-Graber, "Large Language Models Are Effective Human Annotation Assistants, But Not Good Independent Annotators," in *Findings of the Association for Computational Linguistics: ACL 2026*, 2026, pp. 71-89, doi: 10.18653/v1/2026.findings-acl.4. `[Gu2026]`
[20] R. Karlović, L. Sever, M. Miličević, S. B. Šegota, V. Mrzljak, and I. Lorencin, "Benchmarking Local Large Language Models for Structured Knowledge Extraction in Conversational Commerce," *Information*, vol. 17, no. 10, p. 1020, Okt. 2026, doi: 10.3390/info17101020. `[Karlovic2026]`
[21] Google, "Structured outputs, Gemini API." [Online]. Available: https://ai.google.dev/gemini-api/docs/structured-output (diakses 16 Des. 2026). `[GeminiStructuredOutput]`
[22] M. J. Q. Zhang, W. B. Knox, and E. Choi, "Modeling Future Conversation Turns to Teach LLMs to Ask Clarifying Questions," arXiv preprint arXiv:2410.13788, 2024. `[Zhang2024]`
[23] Y. Gan, C. Li, J. Xie, L. Wen, M. Purver, and M. Poesio, "ClarQ4LLM: A Benchmark for Models Clarifying and Requesting Information in Task-Oriented Dialog," *IEEE Transactions on Audio, Speech and Language Processing*, vol. 34, pp. 1441-1456, 2026, doi: 10.1109/taslpro.2026.3661250. `[ClarQ4LLM2026]`
[24] Gemini Team, "Gemini: A Family of Highly Capable Multimodal Models," arXiv preprint arXiv:2312.11805, 2023. `[GeminiTeam2023]`
[25] Google, "Gemini API documentation." [Online]. Available: https://ai.google.dev/gemini-api/docs (diakses 16 Des. 2026). `[GeminiAPIDocs]`
[26] Google, "Gemini API Additional Terms of Service." [Online]. Available: https://ai.google.dev/gemini-api/terms (diakses 16 Des. 2026). `[GeminiAPITerms]`
[27] Telegram, "Telegram Bot API." [Online]. Available: https://core.telegram.org/bots/api (diakses 16 Des. 2026). `[TelegramBotAPI]`
[28] TanStack, "TanStack Start Documentation." [Online]. Available: https://tanstack.com/start/latest (diakses 16 Des. 2026). `[TanStackStartDocs]`
[29] Microsoft, "TypeScript Documentation." [Online]. Available: https://www.typescriptlang.org/docs/ (diakses 16 Des. 2026). `[TypeScriptDocs]`
[30] The PostgreSQL Global Development Group, "PostgreSQL Documentation." [Online]. Available: https://www.postgresql.org/docs/ (diakses 16 Des. 2026). `[PostgreSQLDocs]`
[31] Drizzle Team, "Drizzle ORM Documentation." [Online]. Available: https://orm.drizzle.team/docs/overview (diakses 16 Des. 2026). `[DrizzleORMDocs]`
[32] shadcn, "shadcn/ui Documentation." [Online]. Available: https://ui.shadcn.com/docs (diakses 16 Des. 2026). `[ShadcnUIDocs]`
[33] Coolify, "Coolify Documentation." [Online]. Available: https://coolify.io/docs (diakses 16 Des. 2026). `[CoolifyDocs]`
[34] Y. Fitrisia and M. Owen, "Heavy Equipment Rental Information System Development using the Prototyping Method," *Journal of Applied Informatics and Computing*, vol. 9, no. 2, pp. 475-482, Mar. 2025, doi: 10.30871/jaic.v9i2.9231. `[JAIC2025]`
[35] Rubiyatno and S. D. Asri, "Analisis Usability pada Perancangan Sistem Informasi Manajemen Aset Gudang Berbasis Web Menggunakan Metode Prototyping dan System Usability Scale (SUS)," *JSAI (Journal Scientific and Applied Informatics)*, vol. 9, no. 1, pp. 132-136, Jan. 2026, doi: 10.36085/jsai.v9i1.9856. `[JSAI2026]`
[36] M. Grandini, E. Bagli, and G. Visani, "Metrics for Multi-Class Classification: an Overview," arXiv preprint arXiv:2008.05756, 2020. `[Grandini2020]`
[37] K. Takahashi, K. Yamamoto, A. Kuchiba, and T. Koyama, "Confidence interval for micro-averaged F1 and macro-averaged F1 scores," *Applied Intelligence*, vol. 52, no. 5, pp. 4961-4972, Jul. 2021, doi: 10.1007/s10489-021-02635-5. `[Takahashi2021]`
[38] A. E. Yilmaz and H. Demirhan, "Weighted kappa measures for ordinal multi-class classification performance," *Applied Soft Computing*, vol. 134, p. 110020, Feb. 2023, doi: 10.1016/j.asoc.2023.110020. `[Yilmaz2023]`
[39] J. R. Dettori and D. C. Norvell, "Kappa and Beyond: Is There Agreement?," *Global Spine Journal*, vol. 10, no. 4, pp. 499-501, Mar. 2020, doi: 10.1177/2192568220911648. `[Dettori2020]`
[40] R. J. Wijayanti and S. D. Asri, "Evaluasi Sistem Informasi Distribusi Es Kristal Berbasis Web Menggunakan System Usability Scale (SUS) dan User Acceptance Testing (UAT)," *JSAI (Journal Scientific and Applied Informatics)*, vol. 9, no. 1, pp. 98-104, Jan. 2026, doi: 10.36085/jsai.v9i1.9748. `[JSAI2026UAT]`
[41] J. R. Lewis, "The System Usability Scale: Past, Present, and Future," *International Journal of Human–Computer Interaction*, vol. 34, no. 7, pp. 577-590, Mar. 2018, doi: 10.1080/10447318.2018.1455307. `[Lewis2018]`
[42] I. H. Aini, Y. A. Rindri, and M. S. Zain, "Evaluasi Usability Sistem Reservasi Ruang Kelas dan Laboratorium Berbasis Web dengan Pendekatan System Usability Scale," *Jurnal Teknologi Terpadu*, vol. 12, no. 1, pp. 165-172, Jul. 2026, doi: 10.54914/jtt.v12i1.2575. `[JTT2026]`
[43] Better Auth, "Better Auth Documentation." [Online]. Available: https://www.better-auth.com/docs/introduction (diakses 20 Des. 2026). `[BetterAuthDocs]`
