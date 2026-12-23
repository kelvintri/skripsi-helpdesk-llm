# BAB II TINJAUAN PUSTAKA

## 2.1 *State of the Art*

*State of the art* memuat ringkasan penelitian terdahulu yang relevan dengan pengembangan sistem informasi *helpdesk*, klasifikasi serta triase tiket secara otomatis, pemanfaatan *Large Language Model* (LLM), dan integrasi chatbot Telegram. Peninjauan dilakukan terhadap sembilan publikasi periode 2023 sampai dengan 2026 yang mencakup pendekatan berbasis LLM, *machine learning* dan *deep learning* konvensional, chatbot berbasis *Retrieval-Augmented Generation* (RAG) maupun Telegram, serta *helpdesk* web pada industri konstruksi di Indonesia. Rangkuman penelitian terdahulu tersebut disajikan pada Tabel 2.1.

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

Berdasarkan ringkasan pada Tabel 2.1, penelitian terdahulu terbagi ke dalam tiga pola yang masing-masing masih menyisakan celah bagi kebutuhan PT XYZ. Kelompok pertama mengembangkan *helpdesk* web konvensional pada perusahaan konstruksi maupun perusahaan layanan TI [9], [10], yang menertibkan pencatatan tetapi tetap bergantung pada pengisian formulir manual serta penilaian prioritas secara subjektif. Kelompok kedua memanfaatkan *machine learning* dan *deep learning* seperti *Random Forest*, *Multinomial Naive Bayes*, dan BiLSTM [4], [5], [6], yang menunjukkan kinerja klasifikasi tinggi tetapi mensyaratkan ratusan hingga ratusan ribu data tiket historis berlabel yang belum dimiliki PT XYZ. Kelompok ketiga sudah memakai chatbot atau LLM [1], [2], [3], [7], [8], tetapi berfokus pada penjawaban dokumen berbasis RAG, layanan informasi inventaris, atau klasifikasi tanpa mengukur pengaruh pertanyaan klarifikasi pada laporan berbahasa Indonesia informal.

Temuan Susilo dkk. [1] secara khusus memperlihatkan bahwa penentuan prioritas secara langsung oleh LLM baru mencapai kesesuaian 33,33% karena model sering menaikkan tingkat insiden rendah dan sedang sehingga penentuan prioritas memerlukan aturan kebijakan atau validasi manusia. Temuan Paket dkk. [3] juga menegaskan bahwa LLM tanpa pelatihan khusus kesulitan ketika jumlah kelas sangat besar (172 kategori) sehingga pembatasan kategori pada lima kelas operasional yang jelas menjadi penting. Oleh karena itu, penelitian ini merancang triase berbasis LLM tanpa data latih melalui percakapan Telegram Bot yang mengekstraksi kategori (lima kelas), dampak, dan urgensi dengan keluaran terstruktur, mengajukan pertanyaan klarifikasi apabila informasi dampak atau urgensi belum lengkap, lalu menghitung prioritas P1 sampai P4 secara deterministik menggunakan matriks dampak dan urgensi serta memverifikasi hasilnya terhadap penilaian pakar pada laporan nyata.

## 2.2 *Helpdesk* dan Manajemen Tiket

*Helpdesk* merupakan titik kontak utama antara pengguna dan tim layanan teknologi informasi (TI) untuk menerima laporan gangguan, menangani permintaan layanan, serta memastikan aktivitas kerja pengguna kembali berjalan [9], [10]. Pada organisasi yang masih mengandalkan pelaporan lisan, telepon, atau pesan singkat tanpa sistem pencatatan terpusat, laporan gangguan rentan tercecer, progres penanganan sulit dipantau, dan riwayat penyelesaian tidak terdokumentasi untuk evaluasi layanan [9], [10], [11].

Pengelolaan *helpdesk* modern bertumpu pada sistem manajemen tiket (*ticketing system*), yakni mekanisme pencatatan setiap laporan ke dalam satu entitas tiket bernomor unik yang menyimpan identitas pelapor, deskripsi gangguan, kategori, tingkat prioritas, penanggung jawab, status, serta catatan waktu penanganan [10], [11]. Siklus hidup tiket umumnya mencakup tahap pencatatan (*logging*), pengelompokan (*categorization*), penentuan prioritas (*prioritization*), penugasan dan penyelesaian (*resolution*), serta penutupan (*closure*) [12]. Keberadaan sistem tiket memungkinkan petugas *IT support* memantau antrean pekerjaan secara transparan sekaligus menyediakan data riwayat bagi pimpinan TI sebagai dasar evaluasi kinerja layanan [10].

## 2.3 Prioritas Tiket Berdasarkan Dampak dan Urgensi

Kerangka *Information Technology Infrastructure Library* (ITIL) 4 mendefinisikan manajemen insiden (*incident management*) sebagai praktik untuk meminimalkan dampak negatif insiden dengan memulihkan operasional layanan secepat mungkin [12]. Ketika jumlah laporan melebihi kapasitas penanganan serentak tim *IT support*, insiden perlu diurutkan menggunakan mekanisme prioritas yang objektif dan terdokumentasi [12].

Penentuan prioritas pada ITIL 4 didasarkan pada dua dimensi utama [12]:

1. Dampak (*impact*), yaitu tingkat pengaruh suatu insiden terhadap proses bisnis, jumlah pengguna yang terganggu, atau layanan kritikal perusahaan.
2. Urgensi (*urgency*), yaitu seberapa cepat insiden harus diselesaikan berdasarkan tenggat pekerjaan, ketersediaan solusi sementara (*workaround*), serta konsekuensi apabila penanganan tertunda.

Kombinasi nilai dampak dan urgensi dipetakan ke dalam matriks prioritas empat tingkat (P1 sampai P4) sebagaimana ditunjukkan pada Tabel 2.2. Pemisahan ekstraksi nilai dampak dan urgensi dari perhitungan prioritas melalui matriks kebijakan menjaga konsistensi urutan penanganan dan mencegah kecenderungan LLM menaikkan level prioritas secara tidak konsisten [1], [12].

Table: Tabel 2.2 Matriks Penentuan Prioritas Berdasarkan Dampak dan Urgensi

| Dampak / Urgensi | Urgensi Tinggi | Urgensi Sedang | Urgensi Rendah |
|---|---|---|---|
| Dampak Tinggi | P1 (Kritis) | P2 (Tinggi) | P3 (Sedang) |
| Dampak Sedang | P2 (Tinggi) | P3 (Sedang) | P4 (Rendah) |
| Dampak Rendah | P3 (Sedang) | P4 (Rendah) | P4 (Rendah) |

## 2.4 *Large Language Model* (LLM)

*Large Language Model* (LLM) merupakan model bahasa berbasis arsitektur Transformer berskala besar yang dilatih awal (*pre-trained*) menggunakan korpus teks sangat luas sehingga mampu memahami konteks, menalar instruksi, dan menghasilkan teks bahasa alami lintas tugas [13]. Perkembangan skala parameter dan data pralatih memunculkan kemampuan pembelajaran dalam konteks (*in-context learning*), yaitu kemampuan model mengerjakan tugas baru cukup dari instruksi (*zero-shot*) atau dengan menyertakan sedikit contoh pada masukan (*few-shot*) tanpa pelatihan ulang bobot model [14], [15].

Kemampuan *zero-shot* dan *few-shot* menjadikan LLM cocok diterapkan pada klasifikasi dan anotasi teks ketika organisasi belum memiliki himpunan data berlabel dalam jumlah besar [16]. Evaluasi empiris pada empat dataset anotasi teks menunjukkan bahwa akurasi *zero-shot* ChatGPT melampaui pekerja *crowdsourcing* sekitar 25 poin persentase secara rata-rata [17]. Studi perbandingan pada sepuluh model lintas skema pelatihan juga mengonfirmasi bahwa model generatif berukuran besar mampu memberikan kinerja klasifikasi teks kompetitif meskipun hanya diberi sedikit atau tanpa contoh latih [16].

Meskipun memiliki kemampuan bahasa yang kuat, LLM memiliki keterbatasan keandalan. Model bahasa dapat mengalami halusinasi (*hallucination*), yakni menghasilkan informasi yang tampak runtut dan meyakinkan tetapi tidak sesuai dengan fakta maupun masukan pengguna [18]. Selain itu, evaluasi kolaborasi manusia dan LLM pada tugas anotasi menyimpulkan bahwa LLM efektif berperan sebagai asisten yang membantu mempercepat kerja manusia, tetapi belum tepat dijadikan penilai mandiri tanpa verifikasi pakar [2], [19]. Pada sistem *helpdesk*, batasan ini diatasi dengan membatasi peran LLM pada ekstraksi informasi terstruktur, menanyakan klarifikasi jika data tidak cukup, dan tetap memberi kewenangan koreksi kepada petugas *IT support*.

## 2.5 *Prompt Engineering*, Keluaran Terstruktur, dan Pertanyaan Klarifikasi

Kualitas keluaran LLM pada tugas tanpa pelatihan ulang sangat bergantung pada perancangan instruksi masukan (*prompt engineering*), yakni penyusunan peran sistem, definisi kategori, kriteria penilaian, serta contoh kasus yang tegas di dalam *prompt* [14], [16]. Pada ekstraksi informasi dari percakapan berbahasa alami, keluaran teks bebas sulit langsung disimpan ke basis data karena formatnya mudah berubah. Pendekatan keluaran terstruktur (*structured output*) mengikat respons model ke dalam skema JSON deterministik sehingga setiap bidang seperti kategori, dampak, urgensi, dan ringkasan masalah selalu memiliki tipe data serta daftar nilai (*enum*) yang valid [20], [21]. Evaluasi ekstraksi pengetahuan terstruktur dari percakapan menunjukkan bahwa penyusunan *prompt* yang tepat bersama validasi skema JSON meningkatkan ketepatan penguraian sekaligus menjamin keabsahan struktur data keluaran [20].

Pada pelaporan gangguan melalui aplikasi pesan singkat, pesan pertama pengguna sering bersifat ringkas dan ambigu sehingga tidak langsung mencantumkan jumlah pengguna yang terdampak atau tenggat pekerjaan. Riset mutakhir menunjukkan bahwa LLM standar cenderung langsung menebak satu tafsir dari permintaan ambigu daripada menanyakan informasi yang kurang [22]. Kemampuan mengajukan pertanyaan klarifikasi (*clarifying questions*) dalam dialog berorientasi tugas (*task-oriented dialog*) merupakan komponen penting agar model dapat menggali fakta yang hilang secara proaktif sebelum mengambil keputusan [22], [23]. Pengujian pada *benchmark* dialog berorientasi tugas ClarQ4LLM menegaskan bahwa perolehan informasi melalui klarifikasi multi-giliran masih menantang bagi LLM dan perlu dirancang dengan batasan alur yang terarah [23]. Oleh sebab itu, penelitian ini membatasi jumlah pertanyaan klarifikasi, memfokuskannya pada celah informasi dampak atau urgensi, lalu mengukur perubahan ketepatan triase sebelum dan sesudah klarifikasi.

## 2.6 Gemini API

Gemini merupakan keluarga model multimodal berbasis Transformer yang dikembangkan Google dengan variasi ukuran model untuk beragam kebutuhan penalaran dan efisiensi latensi [24]. Akses terprogram ke keluarga model Gemini disediakan melalui layanan antarmuka pemrograman Gemini API [25].

Dua kemampuan utama Gemini API menjadi dasar pemilihan layanan ini pada sistem *helpdesk* PT XYZ. Pertama, fitur *structured outputs* memungkinkan pengembang mendefinisikan skema JSON secara eksplisit pada permintaan API agar model hanya menghasilkan respons sesuai dengan skema yang ditetapkan [21]. Kedua, ketentuan layanan tambahan Gemini API membedakan kebijakan pemrosesan data antara layanan gratis dan layanan berbayar (*paid tier*); pada layanan berbayar, data masukan dan keluaran tidak digunakan untuk melatih ulang model [26]. Ketentuan tersebut penting bagi kerahasiaan data operasional perusahaan, selain tetap menerapkan anonimisasi pada data uji riwayat percakapan.

## 2.7 Telegram Bot API

Telegram Bot API merupakan antarmuka berbasis HTTP yang memungkinkan aplikasi pihak ketiga beroperasi sebagai akun bot di dalam platform Telegram [27]. Pengguna dapat berinteraksi dengan bot melalui pesan teks alami, tombol interaktif (*inline keyboard*), serta perintah singkat tanpa perlu memasang aplikasi tambahan [27].

Integrasi antara server sistem *helpdesk* dan Telegram dilakukan melalui mekanisme *webhook* HTTPS, yaitu pengiriman pembaruan pesan secara langsung dari server Telegram ke titik akhir (*endpoint*) aplikasi begitu pengguna mengirim pesan [27]. Pendekatan *webhook* pada chatbot Telegram telah terbukti efektif menghubungkan percakapan bahasa alami pengguna dengan sistem informasi internal secara *real-time* [8]. Selain melayani percakapan pelapor secara pribadi, bot juga dapat mengirimkan notifikasi tiket baru beserta level prioritasnya ke grup Telegram tim *IT support* dan mengirimkan pembaruan status tiket kembali kepada pelapor [27].

## 2.8 Teknologi Pengembangan Sistem

Pembangunan sistem informasi *helpdesk* berbasis web dan bot Telegram ini memadukan tumpukan teknologi modern yang mendukung konsistensi tipe data dari sisi server hingga antarmuka pengguna.

### 2.8.1 TanStack Start dan TypeScript

TanStack Start merupakan kerangka kerja web *full-stack* berbasis React yang menyediakan perutean bertipe aman (*type-safe routing*), fungsi server (*server functions*), dan *server-side rendering* dalam satu proyek terpadu [28]. Seluruh logika aplikasi ditulis menggunakan TypeScript, yaitu superset JavaScript dengan sistem tipe statis yang mendeteksi ketidaksesuaian struktur data sejak tahap kompilasi [29]. Keduanya mempermudah berbagi definisi skema tiket dan keluaran terstruktur LLM antara titik akhir *webhook* Telegram, layanan Gemini API, dan dasbor web *IT support* [28], [29].

### 2.8.2 PostgreSQL, Drizzle ORM, dan Better Auth

PostgreSQL merupakan sistem manajemen basis data relasional objek (*object-relational database management system*) bersifat *open-source* yang mendukung keutuhan transaksi ACID, relasi tabel ketat, serta tipe data JSON terstruktur [30]. Akses basis data dari aplikasi TypeScript dilakukan menggunakan Drizzle ORM, yaitu pustaka *Object-Relational Mapping* ringan berbasis skema TypeScript yang memetakan tabel dan kueri SQL secara bertipe aman tanpa mengorbankan kendali atas kueri relasional [31]. Pengelolaan autentikasi dan sesi pengguna pada dasbor web menerapkan Better Auth yang terintegrasi langsung dengan basis data PostgreSQL melalui *adapter* Drizzle ORM sehingga kontrol peran tanpa registrasi publik serta pencabutan sesi akun nonaktif berjalan terpusat [43].

### 2.8.3 Antarmuka shadcn/ui dan Penerapan Coolify pada VPS

Komponen antarmuka dasbor web dibangun menggunakan shadcn/ui, yaitu kumpulan komponen antarmuka yang dapat disalin langsung ke kode proyek dan dikustomisasi sehingga tampilan tabel tiket, filter prioritas, serta formulir koreksi triase tetap konsisten dan mudah diakses [32]. Penerapan (*deployment*) aplikasi web, layanan *webhook* HTTPS, dan basis data PostgreSQL dilakukan pada *Virtual Private Server* (VPS) menggunakan Coolify, yakni platform pengelolaan penerapan *self-hosted* berbasis kontainer yang menyederhanakan konfigurasi sertifikat TLS, variabel lingkungan, dan pembaruan rilis [33].

## 2.9 Metode Pengembangan *Prototype*

Metode *prototype* merupakan pendekatan *Software Development Life Cycle* (SDLC) yang membangun model kerja awal sistem secara cepat untuk dievaluasi langsung oleh pengguna sebelum masuk ke penyempurnaan dan pengodean penuh [34], [35]. Pendekatan iteratif ini mempercepat penyelarasan antara pengembang dan pengguna, terutama ketika kebutuhan alur percakapan bot, pertanyaan klarifikasi, dan tampilan dasbor perlu disesuaikan berdasarkan masukan nyata dari staf *IT support* dan karyawan [34], [35].

Tahapan metode *prototype* secara umum meliputi pengumpulan kebutuhan pengguna, perancangan dan pembuatan *prototype* awal, evaluasi *prototype* bersama pengguna, perbaikan rancangan secara iteratif, implementasi sistem penuh, pengujian, serta penggunaan sistem [34], [35]. Penerapan metode *prototype* pada pengembangan sistem informasi operasional perusahaan terbukti mempercepat penyelesaian sistem serta menekan ketidaksesuaian fitur terhadap kebutuhan lapangan [34], [35].

## 2.10 Metode Pengujian dan Ukuran Evaluasi

Evaluasi sistem mencakup pengujian fungsional perangkat lunak, pengujian statistik terhadap ketepatan triase LLM, serta pengujian penerimaan dan kegunaan oleh pengguna akhir.

### 2.10.1 *Black Box Testing*

*Black box testing* merupakan metode pengujian fungsional perangkat lunak yang memeriksa kesesuaian keluaran sistem terhadap spesifikasi masukan dan kebutuhan pengguna tanpa meninjau struktur kode internal [5], [10], [34]. Pengujian dilakukan dengan menyusun skenario kasus uji untuk setiap fitur utama, mulai dari alur pembuatan tiket melalui Telegram Bot, pengiriman notifikasi grup, koreksi hasil triase, hingga pembaruan status dan pelaporan pada dasbor web [10], [34]. Setiap skenario dinyatakan berhasil apabila perilaku aktual sistem sesuai dengan hasil yang diharapkan [5], [34].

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

Penggunaan statistik kappa juga perlu memperhatikan sifat sensitivitasnya terhadap ketimpangan prevalensi kelas (*kappa paradox*), yaitu kondisi ketika nilai kappa tampak rendah meskipun persentase kesepakatan mentah tinggi [39]. Oleh karena itu, kappa berbobot dilaporkan berdampingan dengan akurasi, *macro*-F1, serta nilai kesepakatan antarpakar (*inter-rater agreement*) sebagai batas atas acuan [38], [39].

### 2.10.3 *User Acceptance Testing* (UAT) dan *System Usability Scale* (SUS)

*User Acceptance Testing* (UAT) merupakan pengujian yang melibatkan pengguna akhir secara langsung pada skenario operasional nyata untuk memastikan sistem memenuhi kebutuhan bisnis dan layak diterapkan [40]. Pada penelitian ini, UAT menilai penerimaan karyawan sebagai pelapor di Telegram, staf *IT support* sebagai pengelola tiket, serta Kabag/Manager IT sebagai pemantau laporan.

*System Usability Scale* (SUS) merupakan kuesioner baku berisi sepuluh pernyataan berskala Likert 1 (sangat tidak setuju) sampai 5 (sangat setuju) untuk mengukur persepsi kegunaan sistem secara cepat dan andal [35], [41], [42]. Pernyataan bernomor ganjil (1, 3, 5, 7, 9) bersifat positif sehingga berkontribusi $x_i - 1$, sedangkan pernyataan bernomor genap (2, 4, 6, 8, 10) bersifat negatif sehingga berkontribusi $5 - x_i$ [41]. Total kontribusi dikalikan 2,5 untuk memperoleh skor pada rentang 0 sampai 100 sebagaimana dirumuskan pada Rumus 2.4 [41]:

Formula: Rumus 2.4 Skor *System Usability Scale* (SUS)

$$
\text{SUS} = 2{,}5 \times \left[ \sum_{i \in \{1,3,5,7,9\}} (x_i - 1) + \sum_{i \in \{2,4,6,8,10\}} (5 - x_i) \right]
$$

Berdasarkan tinjauan normatif SUS oleh Lewis [41], skor 68 merupakan nilai median (persentil ke-50) acuan kegunaan rata-rata dari berbagai sistem yang pernah dievaluasi. Skor di atas 68 menunjukkan kegunaan di atas rata-rata, sedangkan skor melampaui 80,3 umumnya masuk kategori sangat baik (*excellent*) [35], [40], [41]. Gabungan UAT dan SUS memberikan bukti penerimaan fungsional sekaligus kemudahan penggunaan sistem dari sudut pandang pengguna PT XYZ [40], [42].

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
