# BAB III METODE PENELITIAN

## 3.1 Lokasi dan Waktu Penelitian

Penelitian dilaksanakan pada unit layanan *IT support* di *head office* PT XYZ, sebuah perusahaan di bidang konstruksi yang memiliki sekitar 1.500 karyawan tersebar di *head office* dan berbagai *site* proyek. Layanan *IT support* dijalankan oleh dua staf di *head office* yang menerima serta menangani laporan gangguan maupun permintaan layanan dari seluruh karyawan, termasuk dukungan teknis ke *site* proyek secara *remote*. Lingkup pengujian sistem di lokasi penelitian melibatkan pelapor dari kalangan karyawan *head office* dan *site* proyek yang mengakses Telegram, dua staf *IT support*, serta Kabag/Manager IT di *head office*.

Penelitian direncanakan berlangsung selama tiga bulan, mulai Desember 2026 sampai dengan Februari 2027. Rentang waktu tersebut mencakup tahapan pengumpulan data dan analisis kebutuhan, perancangan serta evaluasi *prototype*, pengodean dan penerapan sistem, pengujian fungsional dan uji kesesuaian triase LLM, evaluasi penerimaan serta kegunaan oleh pengguna, hingga penyusunan laporan tugas akhir sebagaimana dirinci pada Bab IV.

## 3.2 Alat dan Bahan Penelitian

Pelaksanaan penelitian memerlukan perangkat keras, perangkat lunak, layanan antarmuka pemrograman, serta bahan data operasional PT XYZ. Perangkat keras mencakup komputer pengembangan untuk penyusunan kode dan analisis data evaluasi, *Virtual Private Server* (VPS) sebagai server produksi aplikasi web, *webhook* HTTPS, dan basis data, serta perangkat pengguna berupa ponsel pintar (*smartphone*) dan komputer guna menguji pelaporan melalui Telegram dan penggunaan dasbor web.

Perangkat lunak inti dibangun menggunakan kerangka kerja web *full-stack* TanStack Start dan bahasa pemrograman TypeScript agar definisi tipe data tiket dan respons model tetap konsisten antara sisi server dan antarmuka [1], [2]. Penyimpanan data relasional menggunakan basis data PostgreSQL yang diakses melalui Drizzle ORM [3], [4], autentikasi serta manajemen sesi pengguna dasbor web menerapkan Better Auth dengan *adapter* Drizzle ORM tanpa registrasi publik [35], sedangkan komponen antarmuka dasbor web disusun menggunakan shadcn/ui [5]. Integrasi kanal percakapan karyawan dan notifikasi grup Telegram tim *IT support* memanfaatkan Telegram Bot API berbasis *webhook* HTTPS [6]. Modul triase tiket menggunakan model gemini-3.5-flash-lite melalui Gemini API pada tingkat layanan berbayar (*paid tier*) dengan fitur keluaran terstruktur (*structured outputs*) sehingga data percakapan tidak dipakai untuk melatih ulang model dan respons keluaran selalu terikat pada skema JSON yang valid [7], [8], [9]. Penerapan aplikasi, kontainer layanan, dan sertifikat TLS pada VPS dikelola menggunakan Coolify [10].

Bahan penelitian terdiri atas dua sumber data operasional PT XYZ serta perangkat instrumen pengujian. Sumber data pertama adalah dokumen *Service List* periode September 2025 sampai dengan Oktober 2026 yang memuat 235 catatan pekerjaan *IT support* (sekitar 75% berupa permintaan instalasi aplikasi) sebagai rujukan pemetaan jenis layanan. Sumber data kedua adalah riwayat percakapan WhatsApp yang terlebih dahulu melalui proses anonimisasi guna menghapus identitas pribadi, nomor telepon, kata sandi, dan informasi sensitif; himpunan ini dibagi secara terpisah ketat (*disjoint*) menjadi 30 sampel pengembangan *prompt* serta contoh *few-shot* dan 200 sampel uji luring triase LLM guna mencegah kebocoran data (*data leakage*). Selain itu, penelitian menggunakan tiket nyata pada masa uji coba Telegram Bot serta lembar pelabelan pakar, skenario *black box testing*, lembar *User Acceptance Testing* (UAT), dan kuesioner *System Usability Scale* (SUS). Ringkasan seluruh alat dan bahan penelitian disajikan pada Tabel 3.1.

Table: Tabel 3.1 Daftar Alat dan Bahan Penelitian

| No | Kelompok | Alat atau Bahan | Fungsi dalam Penelitian |
|---|---|---|---|
| 1 | Perangkat Keras | Komputer pengembangan | Pengembangan kode aplikasi, pengujian lokal, dan pengolahan data hasil evaluasi. |
| 2 | Perangkat Keras | *Virtual Private Server* (VPS) | Server produksi bagi aplikasi web, layanan *webhook* HTTPS, dan basis data PostgreSQL. |
| 3 | Perangkat Keras | Ponsel pintar dan komputer pengguna | Pengujian pelaporan gangguan melalui Telegram Bot dan pengoperasian dasbor web. |
| 4 | Perangkat Lunak | TanStack Start dan TypeScript | Kerangka kerja *full-stack* bertipe aman untuk layanan *webhook*, modul triase, dan dasbor web. |
| 5 | Perangkat Lunak | PostgreSQL dan Drizzle ORM | Penyimpanan relasional tiket, sesi percakapan, hasil triase, serta catatan koreksi petugas. |
| 6 | Perangkat Lunak | Better Auth | Autentikasi dasbor web berbasis peran tanpa registrasi publik dan pencabutan sesi akun nonaktif. |
| 7 | Perangkat Lunak | shadcn/ui | Penyusunan komponen antarmuka tabel tiket, penyaringan prioritas, dan formulir koreksi. |
| 8 | Perangkat Lunak | Telegram Bot API | Kanal pelaporan percakapan karyawan, pengiriman klarifikasi, dan notifikasi grup Telegram IT. |
| 9 | Perangkat Lunak | Gemini API (*paid tier*, model gemini-3.5-flash-lite) | Ekstraksi kategori, dampak, urgensi, dan pertanyaan klarifikasi dalam format JSON terstruktur. |
| 10 | Perangkat Lunak | Coolify | Pengelolaan penerapan kontainer aplikasi, sertifikat TLS, dan konfigurasi layanan di VPS. |
| 11 | Bahan Penelitian | *Service List* (September 2025 sampai Oktober 2026) | Referensi pemetaan 235 riwayat pekerjaan dan distribusi kategori layanan *IT support* PT XYZ. |
| 12 | Bahan Penelitian | 30 sampel *prompt* dan 200 sampel uji WhatsApp teranonimkan | Kalibrasi *prompt* (*disjoint*) dan uji luring kesesuaian triase LLM terhadap dua pakar *IT support*. |
| 13 | Bahan Penelitian | Tiket uji coba dan instrumen evaluasi | Data uji pengaruh klarifikasi serta instrumen pengujian *black box*, UAT, dan SUS ({{12}} responden). |

## 3.3 Metode Pengumpulan Data

Pengumpulan data dilakukan guna memperoleh gambaran faktual alur layanan *IT support* yang sedang berjalan di PT XYZ, karakteristik laporan gangguan karyawan, serta rujukan ilmiah dan standar teknis yang mendasari perancangan sistem. Teknik pengumpulan data yang diterapkan mencakup observasi, wawancara, serta studi dokumentasi dan literatur.

### 3.3.1 Observasi

Observasi dilakukan dengan mengamati secara langsung alur penerimaan, pencatatan, dan penyelesaian laporan gangguan TI pada unit *IT support* di *head office* PT XYZ, selaras dengan pengalaman operasional penulis selama enam tahun pada layanan tersebut. Fokus pengamatan meliputi saluran masuknya laporan dari karyawan *head office* maupun *site* proyek (lisan, telepon, dan WhatsApp), struktur kalimat informal yang lazim dikirim pelapor, serta ketidaklengkapan informasi dampak dan urgensi pada pesan pertama yang memicu rata-rata {{3}} kali tanya jawab berulang. Pengamatan juga mencakup cara dua staf *IT support* menentukan urutan penanganan pekerjaan, alur bantuan teknis *remote* ke *site* proyek, hingga pencatatan akhir pada dokumen *Service List*. Hasil observasi menjadi dasar pemetaan celah alur kerja berjalan serta perumusan skenario interaksi Telegram Bot dan dasbor web.

### 3.3.2 Wawancara

Wawancara dilaksanakan secara terstruktur dan semiterstruktur dengan pemangku kepentingan layanan *IT support* PT XYZ guna memvalidasi kebutuhan fungsional, kebijakan prioritas, serta batasan operasional sistem. Kegiatan wawancara melibatkan tiga kelompok narasumber:

1. Kabag/Manager IT PT XYZ, guna menggali kebutuhan pemantauan beban kerja unit *IT support*, indikator laporan manajerial (jumlah tiket, distribusi kategori, tingkat prioritas, serta waktu penanganan), kebijakan pengelolaan akun pengguna, dan ketentuan kerahasiaan data internal.
2. Staf *IT support* PT XYZ (dua staf yang juga berperan sebagai pakar penilai), guna menyepakati definisi operasional lima kategori laporan (*software*, *hardware*, jaringan, akun, dan *printer*), rubrik penilaian dampak dan urgensi pada konteks *head office* dan *site* proyek, pertanyaan klarifikasi minimal yang diperlukan sebelum penanganan, serta kebutuhan fitur koreksi triase pada dasbor web.
3. Perwakilan karyawan dari *head office* dan *site* proyek, guna mengidentifikasi kendala pelaporan gangguan selama ini, kebiasaan penggunaan Telegram pada aplikasi internal perusahaan, serta ekspektasi kemudahan percakapan pelaporan dan pemantauan status tiket.

### 3.3.3 Studi Dokumentasi dan Literatur

Studi dokumentasi dilakukan dengan menelaah arsip internal PT XYZ berupa *Service List* periode September 2025 sampai dengan Oktober 2026 dan riwayat pesan laporan gangguan pada WhatsApp. Penelaahan 235 catatan pekerjaan pada *Service List* (dengan proporsi sekitar 75% instalasi aplikasi) dipakai untuk memverifikasi cakupan kategori layanan yang nyata terjadi di perusahaan. Sementara itu, arsip riwayat pesan WhatsApp dikaji pola bahasa informalnya dan disiapkan melalui proses anonimisasi tanpa memuat data sensitif karyawan maupun infrastruktur perusahaan, lalu dipisahkan secara ketat (*disjoint*) menjadi 30 sampel pengembangan *prompt* serta contoh *few-shot* dan 200 laporan himpunan data uji luring.

Studi literatur dilaksanakan dengan menelaah buku standar, artikel jurnal ilmiah, prosiding konferensi terbitan 2017 sampai dengan 2026, serta dokumentasi resmi perangkat lunak. Rujukan yang dipelajari meliputi standar manajemen insiden dan matriks dampak-urgensi pada ITIL 4 [11], pengembangan sistem *helpdesk* konstruksi dan chatbot Telegram [12], [13], kajian triase tiket, ekstraksi keluaran terstruktur, pertanyaan klarifikasi, dan peran pakar pada LLM [14], [15], [16], [17], [18], metode pengembangan *prototype* [19], [20], serta landasan metrik pengujian akurasi, *macro*-F1, kappa berbobot, UAT, dan SUS [21], [22], [23], [24], [25], [26].

## 3.4 Metode Pengembangan Sistem

Pengembangan sistem informasi *helpdesk* berbasis Telegram Bot, LLM, dan dasbor web di PT XYZ menerapkan metode *prototype* [19], [20]. Pendekatan iteratif ini dipilih karena alur percakapan pelaporan berbahasa informal, redaksi pertanyaan klarifikasi, ketepatan pemetaan kategori beserta dampak dan urgensi, serta tata letak dasbor penanganan tiket perlu dievaluasi secara dini oleh pengguna PT XYZ agar sesuai dengan kebutuhan operasional lapangan [19], [20]. Enam tahapan metode *prototype* yang dijalankan dalam penelitian ini diuraikan pada Subbab 3.4.1 sampai dengan 3.4.6.

### 3.4.1 Analisis Kebutuhan Sistem

Tahap analisis kebutuhan merumuskan spesifikasi kebutuhan fungsional dan nonfungsional berdasarkan hasil observasi, wawancara, serta studi dokumentasi PT XYZ. Kebutuhan fungsional dipetakan menurut tiga hak akses pengguna sistem:

1. Karyawan di *head office* dan *site* proyek memerlukan aktivasi pelapor melalui tautan undangan (*invitation link*) Telegram dalam dua mode, yakni tautan sekali pakai per karyawan (*single-user*) dan tautan pakai ulang per lokasi atau unit (*location-shared*), kanal pelaporan melalui Telegram Bot memakai bahasa Indonesia sehari-hari tanpa mengisi formulir, pertanyaan klarifikasi singkat maksimal 2 kali apabila informasi dampak atau urgensi belum lengkap, ringkasan tiket yang perlu dikonfirmasi sebelum disimpan, serta pemberitahuan pembaruan status penanganan melalui Telegram.
2. *IT Support* (dua staf di *head office*) memerlukan notifikasi tiket baru beserta level prioritas P1 sampai P4 pada grup Telegram IT, antrean tiket pada dasbor web yang dapat disaring menurut kategori, prioritas, dan status, fitur koreksi hasil triase (kategori, dampak, urgensi, dan prioritas) disertai pencatatan perubahan, serta pembaruan status dan catatan penyelesaian tiket.
3. Kabag/Manager IT memerlukan ringkasan statistik layanan pada dasbor web (jumlah laporan, distribusi lima kategori, sebaran prioritas, dan waktu penanganan), rekapitulasi laporan berkala, pengelolaan tautan undangan pelapor Telegram, serta pengelolaan akun dan hak akses dasbor web dengan pencabutan sesi otomatis ketika akun dinonaktifkan [35].

Kebutuhan nonfungsional mencakup pembatasan klasifikasi pada lima kategori operasional (*software*, *hardware*, jaringan, akun, dan *printer*), perhitungan prioritas P1 sampai P4 secara deterministik berbasis matriks dampak dan urgensi ITIL [11] di sisi server, validasi skema JSON keluaran terstruktur [8], pemakaian model gemini-3.5-flash-lite pada Gemini API tingkat berbayar (*paid tier*) agar data percakapan tidak digunakan untuk melatih model [9], autentikasi dasbor web tertutup tanpa registrasi publik menggunakan Better Auth [35], serta mekanisme cadangan triase manual (*manual fallback*) agar pelaporan tetap tercatat ketika layanan API mengalami gangguan. Pada tahap ini juga ditegaskan batasan di luar ruang lingkup sistem, yakni tidak menyertakan chatbot penjawab otomatis berbasis *knowledge base*, tidak mengeksekusi tindakan otomatis pada perangkat pengguna, dan tidak terintegrasi dengan WhatsApp.

### 3.4.2 Pembuatan *Prototype*

Tahap pembuatan *prototype* menghasilkan model kerja awal yang dapat ditinjau secara konkret oleh pengguna sebelum pengodean penuh dilakukan [19], [20]. Model awal yang dibangun meliputi tiga komponen utama:

1. Rancangan alur percakapan Telegram Bot, mencakup simulasi penerimaan pesan berbahasa Indonesia informal, contoh dialog klarifikasi dampak dan urgensi, tampilan ringkasan draf tiket lengkap dengan tombol konfirmasi (*inline keyboard*), serta contoh format notifikasi tiket baru ke grup Telegram IT [6].
2. Draf *prompt* triase dan skema keluaran terstruktur JSON mencakup instruksi peran sistem, definisi operasional lima kategori, rubrik penilaian dampak dan urgensi PT XYZ, contoh *few-shot* laporan informal, serta rancangan bidang respons terstruktur yang dikalibrasi secara khusus pada 30 sampel pengembangan riwayat WhatsApp teranonimkan melalui Gemini API [8], [16]. Himpunan 30 sampel ini dipisahkan secara ketat (*disjoint*) dari 200 sampel uji luring agar tidak terjadi kebocoran data (*data leakage*).
3. Rancangan antarmuka (*mockup*) interaktif dasbor web berbasis komponen shadcn/ui beserta rancangan skema tabel basis data, mencakup halaman daftar antrean tiket terurut prioritas, halaman detail tiket dengan riwayat percakapan klarifikasi dan formulir koreksi triase, serta halaman rekapitulasi laporan bagi Kabag/Manager IT [5].

### 3.4.3 Evaluasi *Prototype*

Model *prototype* yang telah disusun dipresentasikan dan diujicobakan secara terbatas kepada perwakilan pengguna PT XYZ, terdiri atas dua staf *IT support*, Kabag/Manager IT, serta perwakilan karyawan dari *head office* dan *site* proyek [19], [20]. Fokus evaluasi mencakup kejelasan serta kewajaran bahasa pertanyaan klarifikasi bot Telegram, kesesuaian rubrik lima kategori serta skala dampak dan urgensi terhadap kondisi proyek konstruksi, kemudahan staf *IT support* membaca prioritas dan mengoreksi hasil triase di dasbor, serta kelengkapan informasi laporan manajerial.

Setiap catatan perbaikan dari pengguna, misalnya istilah aplikasi internal atau perangkat kerja di *site* proyek yang memerlukan penegasan pada *prompt*, redaksi pertanyaan klarifikasi yang terlalu panjang, maupun penyesuaian kolom tampilan tabel antrean tiket, ditindaklanjuti melalui revisi rancangan. Iterasi pembuatan dan evaluasi *prototype* diulang hingga alur percakapan bot, rubrik triase, dan rancangan dasbor disepakati pengguna sebagai dasar pengodean sistem penuh [19].

### 3.4.4 Pengodean Sistem

Rancangan *prototype* yang telah disetujui diimplementasikan menjadi perangkat lunak utuh menggunakan arsitektur aplikasi web *full-stack* TanStack Start dan TypeScript [1], [2]. Penggunaan TypeScript secara menyeluruh memungkinkan definisi skema tiket, *enum* kategori, tingkat dampak dan urgensi, serta kontrak skema JSON keluaran LLM dibagi secara bertipe aman antara layanan *webhook*, modul triase, dan antarmuka dasbor [1], [2]. Implementasi sistem dibagi ke dalam empat modul terpadu:

1. Modul basis data menggunakan PostgreSQL dan Drizzle ORM [3], [4], meliputi tabel akun pengguna, sesi autentikasi, dan peran [35], tabel pelapor Telegram dan tautan undangan (*invitation link*), sesi percakapan pelapor di Telegram, entitas tiket beserta stempel waktu siklus hidupnya, rekaman hasil triase pesan pertama maupun pascaklarifikasi, riwayat koreksi triase oleh *IT support*, serta log galat sistem.
2. Modul integrasi Telegram Bot berbasis *webhook* HTTPS [6] menangani aktivasi pelapor melalui tautan undangan (*invitation link*) sekali pakai per karyawan maupun pakai ulang per lokasi, penerimaan pesan teks pelapor, pengelolaan status percakapan dengan batas maksimal 2 pertanyaan klarifikasi, penyajian ringkasan dan konfirmasi melalui *inline keyboard*, perintah cek status dan pembatalan sesi, pengiriman notifikasi tiket baru beserta level prioritas ke grup Telegram IT, serta pengiriman notifikasi perubahan status kepada pelapor.
3. Modul mesin triase berbasis model gemini-3.5-flash-lite melalui Gemini API (*paid tier*) dengan *structured outputs* [7], [8], [9] mencakup pengiriman *prompt* sistem dan riwayat percakapan ke API, validasi *enum* keluaran JSON di sisi server, penanganan kondisi galat atau batas waktu (*timeout*) layanan API menuju mode triase manual (*manual fallback*) dengan prioritas sementara P3 serta notifikasi bertanda [TRIASE MANUAL] ke grup Telegram IT, dan perhitungan deterministik level prioritas P1 sampai P4 menggunakan matriks dampak dan urgensi ITIL [11].
4. Modul dasbor web menggunakan komponen shadcn/ui [5] dan Better Auth [35], menyediakan autentikasi berbasis peran tanpa registrasi publik dengan pencabutan sesi otomatis bagi akun nonaktif, pengelolaan tautan undangan pelapor Telegram, manajemen antrean dan detail tiket, formulir koreksi hasil triase bagi *IT support*, pembaruan status penanganan, serta halaman laporan layanan bagi Kabag/Manager IT.

Seluruh modul aplikasi dan basis data PostgreSQL dikemas dalam kontainer dan diterapkan ke VPS menggunakan Coolify dengan konfigurasi sertifikat TLS aktif agar titik akhir *webhook* HTTPS Telegram beroperasi stabil [10], [6].

### 3.4.5 Pengujian Sistem

Pengujian sistem dilaksanakan setelah seluruh modul selesai dikodekan dan diterapkan pada server VPS. Kegiatan pengujian terdiri atas dua bagian utama yang prosedur lengkapnya dirinci pada Subbab 3.6:

1. Pengujian fungsional menggunakan metode *black box testing* [19], [27] terhadap seluruh skenario fitur kanal Telegram Bot, alur pertanyaan klarifikasi, mekanisme konfirmasi dan penyimpanan tiket, pengiriman notifikasi grup Telegram IT, hak akses ketiga peran pengguna, fitur koreksi triase, serta pembaruan status dan pelaporan pada dasbor web.
2. Pengujian kesesuaian triase LLM secara kuantitatif mencakup uji luring pada 200 laporan riwayat WhatsApp teranonimkan dibandingkan penilaian independen dua pakar *IT support* memakai metrik akurasi, *macro*-F1, dan kappa berbobot [15], [21], [23], serta uji pengaruh pertanyaan klarifikasi pada tiket masa uji coba dengan membandingkan ketepatan triase pesan pertama terhadap triase pascaklarifikasi [17].

### 3.4.6 Evaluasi dan Penggunaan Sistem

Sistem yang lulus tahap pengujian fungsional dan pengujian triase diujicobakan pada lingkungan layanan *IT support* PT XYZ guna menilai penerimaan serta kemudahan penggunaannya. Evaluasi penerimaan pengguna dijalankan melalui *User Acceptance Testing* (UAT) pada skenario operasional pelaporan dan penanganan tiket nyata, sedangkan persepsi kegunaan diukur dengan kuesioner *System Usability Scale* (SUS) kepada {{12}} responden yang mewakili karyawan *head office* dan *site* proyek, staf *IT support*, serta Kabag/Manager IT [20], [26], [25].

Hasil evaluasi UAT, skor SUS, serta catatan koreksi triase dari staf *IT support* selama masa uji coba menjadi dasar penyempurnaan akhir sebelum sistem dimanfaatkan secara operasional pada unit layanan *IT support* PT XYZ. Rancangan rinci alur percakapan Telegram Bot, kriteria triase, dan strategi *prompt* diuraikan pada Subbab 3.5, sedangkan protokol pengujian dan evaluasi dijelaskan pada Subbab 3.6.

## 3.5 Rancangan Triase Tiket dan Pertanyaan Klarifikasi

Subbab ini merinci rancangan mekanisme inti penelitian, yaitu alur penerimaan laporan melalui Telegram Bot, definisi operasional kategori serta rubrik dampak dan urgensi pada lingkungan kerja PT XYZ, pemisahan ekstraksi atribut dari perhitungan prioritas deterministik, strategi penyusunan *prompt* dengan keluaran terstruktur, serta pengamanan data percakapan. Seluruh rancangan diselaraskan dengan ruang lingkup pada Bab I, yakni berfokus pada triase tiket berbahasa Indonesia informal tanpa layanan penjawaban otomatis berbasis *knowledge base*, tanpa eksekusi tindakan otomatis ke perangkat pengguna, dan tanpa integrasi WhatsApp.

### 3.5.1 Alur Percakapan Telegram Bot dan Arsitektur Sistem

Interaksi pelaporan gangguan dirancang agar karyawan di *head office* maupun *site* proyek dapat melaporkan kendala menggunakan bahasa Indonesia sehari-hari pada aplikasi Telegram tanpa mengisi formulir web. Arsitektur sistem memadukan empat komponen utama yang beroperasi terpadu melalui Coolify pada VPS [10]:

1. Kanal percakapan Telegram Bot yang terhubung ke server aplikasi melalui mekanisme *webhook* HTTPS, memvalidasi aktivasi pelapor melalui tautan undangan (*invitation link*), serta mendukung tombol konfirmasi interaktif (*inline keyboard*) dan pengiriman notifikasi ke grup Telegram IT [6], [13].
2. Server aplikasi *full-stack* berbasis TanStack Start dan TypeScript yang menerima pembaruan *webhook*, mengelola status sesi percakapan pelapor, memanggil Gemini API, memvalidasi skema keluaran, menghitung prioritas tiket secara deterministik, menegakkan autentikasi dasbor web melalui Better Auth, serta menyajikan antarmuka dasbor web [1], [2], [5], [35].
3. Mesin triase berbasis model gemini-3.5-flash-lite melalui Gemini API tingkat berbayar (*paid tier*) yang mengekstraksi kategori, dampak, dan urgensi serta merumuskan pertanyaan klarifikasi dalam format JSON terstruktur [7], [8], [9].
4. Basis data relasional PostgreSQL yang diakses melalui Drizzle ORM untuk menyimpan data akun pengguna, pelapor teraktivasi, tautan undangan, riwayat percakapan, hasil triase awal dan hasil setelah klarifikasi, tiket final, catatan koreksi oleh petugas *IT support*, serta log galat sistem [3], [4].

Alur kerja menyeluruh sejak pesan dikirim pelapor hingga tiket tercatat dan ditangani petugas ditunjukkan pada Gambar 3.1.

![Gambar 3.1 Alur Triase Tiket Berbasis LLM melalui Telegram Bot](img/alur-triase.png)

Tahapan pemrosesan pada Gambar 3.1 berlangsung secara berurutan sebagai berikut:

1. Pelapor mengaktifkan akun Telegram terlebih dahulu melalui tautan undangan (*invitation link*) sekali pakai per karyawan atau pakai ulang per lokasi, kemudian mengirim pesan gangguan berbahasa Indonesia informal ke Telegram Bot. Server Telegram meneruskan pembaruan pesan secara *real-time* ke titik akhir *webhook* HTTPS pada server TanStack Start [6], [13].
2. Server memeriksa status aktivasi pengirim serta riwayat sesi percakapan yang sedang aktif pada basis data PostgreSQL, lalu meneruskan teks laporan beserta konteks sesi sebelumnya ke model gemini-3.5-flash-lite melalui Gemini API dengan konfigurasi keluaran terstruktur JSON [8], [3].
3. LLM mengekstraksi kategori, dampak, dan urgensi sementara sekaligus mengevaluasi kecukupan informasi dampak (jumlah pengguna atau proses bisnis terdampak) dan urgensi (tenggat pekerjaan atau ketersediaan *workaround*) dari percakapan.
4. Server memeriksa hasil evaluasi kelengkapan informasi tersebut. Apabila informasi dampak atau urgensi belum lengkap dan jumlah putaran klarifikasi masih kurang dari 2, server mengirimkan satu pertanyaan klarifikasi singkat dari LLM ke pelapor melalui Telegram Bot [28], [17]. Jawaban pelapor digabungkan dengan pesan sebelumnya, lalu diproses kembali oleh Gemini API.
5. Apabila informasi dampak dan urgensi telah lengkap atau batas maksimal 2 pertanyaan klarifikasi telah tercapai, server menghentikan putaran klarifikasi dan menghitung level prioritas P1 sampai P4 secara deterministik menggunakan matriks dampak dan urgensi ITIL 4 pada Tabel 2.2 [11].
6. Bot menampilkan ringkasan draf tiket yang memuat deskripsi singkat masalah, kategori, dampak, urgensi, dan level prioritas beserta tombol *inline keyboard* konfirmasi kepada pelapor [6]. Pelapor dapat mengonfirmasi pengiriman tiket, menambahkan keterangan singkat, atau membatalkan pelaporan sebelum tiket disahkan.
7. Setelah pelapor mengonfirmasi ringkasan, server menyimpan tiket bernomor unik (format TKT-YYYY-0001) berstatus awal Terbuka ke basis data PostgreSQL melalui Drizzle ORM, termasuk menyimpan jejak hasil triase pesan pertama dan hasil triase akhir untuk kebutuhan evaluasi [3], [4].
8. Sistem mengirimkan notifikasi tiket baru beserta level prioritas dan ringkasan masalah ke grup Telegram IT [6], sekaligus menampilkan tiket tersebut pada antrean dasbor web berbasis shadcn/ui [5].
9. Staf *IT support* menangani tiket melalui dasbor web, memperbarui status pengerjaan (Terbuka, Diproses, Selesai, atau Dibatalkan), dan memiliki kewenangan penuh untuk mengoreksi kategori, dampak, atau urgensi apabila hasil triase LLM dinilai kurang tepat [18]. Setiap perubahan prioritas akibat koreksi dihitung ulang oleh matriks ITIL, dicatat dalam riwayat audit, dan pembaruan status tiket dikirim otomatis kepada pelapor melalui Telegram Bot.

### 3.5.2 Kriteria Kategori, Dampak, Urgensi, dan Penentuan Prioritas

Pembatasan jumlah kelas klasifikasi menjadi faktor penting pada triase berbasis LLM tanpa pelatihan ulang, mengingat kinerja model generatif cenderung menurun ketika jumlah kelas terlalu besar dan tumpang tindih [29]. Berdasarkan data historis *Service List* PT XYZ periode September 2025 sampai dengan Oktober 2026 serta observasi jenis pekerjaan harian *IT support*, seluruh laporan gangguan dikelompokkan ke dalam lima kategori operasional yang saling lepas (*mutually exclusive*), yaitu *software*, *hardware*, jaringan, akun, dan *printer*. Definisi operasional masing-masing kategori disajikan pada Tabel 3.2.

Table: Tabel 3.2 Definisi Operasional Kategori Tiket

| Kategori Tiket | Definisi Operasional | Contoh Laporan Informal |
|---|---|---|
| *software* | Permintaan instalasi, pembaruan, lisensi, konfigurasi, maupun gangguan sistem operasi dan aplikasi kerja (AutoCAD, Microsoft Office, aplikasi internal). | "Min, AutoCAD di laptop proyek gak bisa dibuka, keluar *error* terus." |
| *hardware* | Kerusakan fisik perangkat komputasi, meliputi laptop, PC, monitor, *keyboard*, tetikus, baterai, pengisi daya, dan media penyimpanan. | "Laptop divisi logistik tiba-tiba mati total, tombol daya gak nyala." |
| jaringan | Gangguan koneksi internet, Wi-Fi kantor atau *site*, kabel LAN, VPN jarak jauh, serta akses ke *file server* bersama. | "Wi-Fi ruang teknik lantai 2 putus nyambung, akses server data gagal." |
| akun | Permintaan pembuatan akun, *reset* kata sandi, akun terkunci, hak akses *folder* bersama, serta kendala masuk *email* atau aplikasi kantor. | "Sandi *email* kantor terkunci, gak bisa masuk sejak ganti laptop baru." |
| *printer* | Gangguan pencetakan dan pemindaian dokumen kerja konstruksi, meliputi *paper jam*, *toner* atau tinta habis, *driver*, dan berbagi *printer* jaringan. | "*Printer* A3 ruang administrasi *paper jam*, gambar tender belum tercetak." |

Penilaian dampak dan urgensi pada sistem mengacu pada kerangka manajemen insiden ITIL 4 [11] yang diadaptasikan ke karakteristik operasional PT XYZ sebagai perusahaan konstruksi dengan *head office* dan *site* proyek yang dilayani secara *remote*. Dampak mengukur luasnya pengaruh gangguan terhadap jumlah pengguna maupun kelangsungan proses bisnis konstruksi, sedangkan urgensi mengukur kecepatan penanganan yang dibutuhkan berdasarkan tenggat pekerjaan dan ketersediaan solusi sementara (*workaround*) [11]. Rubrik penilaian tiga tingkat (Tinggi, Sedang, Rendah) pada kedua dimensi tersebut dirinci pada Tabel 3.3.

Table: Tabel 3.3 Rubrik Penilaian Dampak dan Urgensi pada Konteks PT XYZ

| Dimensi dan Tingkat | Kriteria Operasional PT XYZ | Contoh Kasus Lapangan |
|---|---|---|
| Dampak Tinggi | Gangguan melumpuhkan layanan inti perusahaan, menghentikan pekerjaan satu unit kerja, divisi, atau seluruh tim *site* proyek, maupun menghambat aktivitas kritikal pimpinan dan tender. | Koneksi jaringan utama *head office* atau *site* proyek terputus sehingga seluruh staf gagal mengakses data proyek. |
| Dampak Sedang | Gangguan menghambat beberapa pengguna dalam satu bagian, memengaruhi perangkat bersama seperti *printer* ruangan, atau menghambat satu fungsi kerja penting tanpa menghentikan seluruh unit. | *Printer* bersama divisi teknik macet atau *file server* proyek lambat diakses beberapa staf. |
| Dampak Rendah | Gangguan hanya memengaruhi satu pengguna individu dengan pekerjaan lain masih berjalan, atau berupa permintaan layanan rutin seperti instalasi aplikasi standar. | Permintaan instalasi aplikasi pendukung pada satu laptop karyawan baru. |
| Urgensi Tinggi | Penanganan dibutuhkan segera karena terdapat tenggat ketat pada hari yang sama (pengajuan tender, pelaporan proyek harian, atau rapat direksi) dan tidak tersedia *workaround*. | Laptop rusak menjelang presentasi proyek atau akun *email* terkunci saat pengiriman dokumen lelang hari itu. |
| Urgensi Sedang | Penanganan dibutuhkan dalam satu hingga dua hari kerja; gangguan memperlambat pekerjaan, tetapi pengguna masih memiliki *workaround* sementara atau tenggat tidak mendesak seketika. | Aplikasi kerja mengalami galat parsial, tetapi berkas sementara masih dapat dikerjakan pada perangkat rekan kerja. |
| Urgensi Rendah | Penanganan dapat dijadwalkan mengikuti antrean normal tanpa risiko terlewatnya tenggat kerja, termasuk permintaan instalasi perangkat lunak baru atau penyesuaian tidak mendesak. | Permintaan pembaruan versi aplikasi atau penambahan akses *folder* arsip untuk minggu berikutnya. |

Pemetaan nilai dampak dan urgensi ke level prioritas P1 (Kritis), P2 (Tinggi), P3 (Sedang), dan P4 (Rendah) tidak didelegasikan kepada LLM, tetapi dihitung secara deterministik oleh fungsi aturan di sisi server berdasarkan matriks ITIL 4 pada Tabel 2.2 [11]. Pemisahan ini didasarkan pada temuan Susilo dkk. [14] yang memperlihatkan bahwa penentuan prioritas secara langsung oleh LLM baru mencapai kesesuaian 33,33% karena model cenderung menaikkan tingkat insiden rendah dan sedang. Pendekatan dua lapis ini membatasi peran LLM pada pemahaman teks percakapan informal untuk mengisi atribut terstruktur, sementara kebijakan urutan penanganan tetap konsisten dan dapat diaudit [11], [14]. Apabila batas maksimal 2 pertanyaan klarifikasi telah tercapai tetapi pelapor tetap belum memberikan petunjuk dampak atau urgensi secara eksplisit, LLM menetapkan estimasi paling konservatif sesuai dengan bukti teks yang tersedia disertai penjelasan singkat, lalu staf *IT support* dapat mengoreksinya pada dasbor web [18].

### 3.5.3 Strategi *Prompt*, Keluaran Terstruktur, dan Keamanan Data

Kualitas ekstraksi informasi tanpa pelatihan ulang sangat ditentukan oleh struktur instruksi (*prompt engineering*) dan penegakan format keluaran [30], [31], [16]. Rancangan *prompt* pada mesin triase PT XYZ disusun secara modular dalam empat bagian berikut:

1. Instruksi peran sistem (*system instruction*) dan batasan perilaku: menetapkan model sebagai asisten triase tiket *helpdesk* PT XYZ berbahasa Indonesia yang hanya menilai berdasarkan fakta dalam percakapan pelapor, dilarang mengarang informasi yang tidak disampaikan pengguna guna menekan risiko halusinasi [32], serta dilarang memberikan jawaban pemecahan masalah berbasis *knowledge base* atau menjanjikan eksekusi tindakan otomatis pada perangkat.
2. Definisi rubrik operasional: menyertakan ringkasan lima kategori dari Tabel 3.2 serta rubrik Dampak dan Urgensi dari Tabel 3.3 secara ringkas dan tegas agar batas antarlabel tidak ambigu [31].
3. Aturan pemicuan klarifikasi: menginstruksikan model memeriksa ketersediaan petunjuk dampak (jumlah pengguna atau cakupan layanan terdampak) dan urgensi (tenggat waktu atau ketersediaan *workaround*). Apabila salah satu dimensi masih kosong dan jumlah putaran klarifikasi belum mencapai 2, model wajib menandai perlunya klarifikasi dan menyusun tepat satu pertanyaan singkat, sopan, dan terarah dalam bahasa Indonesia [28], [17].
4. Contoh *few-shot* percakapan informal Indonesia: memuat beberapa contoh pasangan pesan informal khas karyawan *head office* dan *site* proyek beserta keluaran JSON ideal, mencakup kasus pesan singkat ambigu yang memicu pertanyaan klarifikasi dan kasus laporan lengkap yang langsung siap dikonfirmasi tanpa klarifikasi [30], [16]. Seluruh contoh *few-shot* diambil khusus dari 30 sampel pengembangan yang terpisah ketat (*disjoint*) dari 200 data uji luring agar tidak terjadi kebocoran data (*data leakage*).

Respons dari Gemini API diikat secara ketat menggunakan fitur *structured outputs* berbasis skema JSON agar setiap bidang keluaran selalu dapat diurai otomatis tanpa kegagalan format [8], [16]. Rancangan skema JSON keluaran terstruktur disajikan pada Tabel 3.4.

Table: Tabel 3.4 Skema JSON Keluaran Terstruktur Gemini API

| Bidang JSON dan Tipe Data | Batasan Nilai Literal | Fungsi dan Validasi |
|---|---|---|
| kategori (*string*, *enum*) | software, hardware, jaringan, akun, printer | Kelas gangguan utama sesuai dengan Tabel 3.2; wajib cocok dengan salah satu nilai. |
| dampak (*string*, *enum*) | Rendah, Sedang, Tinggi | Tingkat dampak sesuai dengan Tabel 3.3; masukan baris matriks prioritas. |
| urgensi (*string*, *enum*) | Rendah, Sedang, Tinggi | Tingkat urgensi sesuai dengan Tabel 3.3; masukan kolom matriks prioritas. |
| butuh_klarifikasi (*boolean*) | true, false | Penanda perlunya klarifikasi bila informasi dampak atau urgensi kurang. |
| pertanyaan_klarifikasi (*string* atau *null*) | Maks. 200 karakter atau *null* | Satu pertanyaan singkat saat perlu klarifikasi; *null* jika sudah lengkap. |
| ringkasan_masalah (*string*) | Maks. 160 karakter | Ringkasan inti gangguan berbahasa baku sebagai deskripsi draf tiket. |
| alasan_singkat (*string*) | Maks. 240 karakter | Alasan ringkas penentuan kategori, dampak, dan urgensi bagi petugas. |

Selain penegakan skema pada sisi Gemini API [8], server aplikasi berbasis TypeScript menerapkan lapisan validasi *enum* dan skema sisi server sebelum data diproses lebih lanjut [2]. Validasi sisi server memeriksa kelengkapan seluruh tujuh bidang pada Tabel 3.4, memastikan nilai kategori, dampak, dan urgensi termasuk dalam himpunan *enum* yang diizinkan, memaksa penutupan klarifikasi ketika penghitung putaran telah mencapai 2 agar percakapan tidak berulang tanpa akhir, serta menurunkan level prioritas P1 sampai P4 secara deterministik dari matriks Tabel 2.2 [11]. Apabila terjadi galat jaringan, batas waktu habis (*timeout*), atau respons tidak valid dari Gemini API, server menerapkan percobaan ulang terbatas, mencatat rincian kejadian ke log galat sistem, lalu menawarkan tombol konfirmasi pengiriman laporan secara manual kepada pelapor. Setelah pelapor menyetujui pengiriman manual, sistem menyimpan tiket dalam mode triase manual (*manual fallback*) dengan prioritas sementara P3 dan mengirimkan notifikasi bertanda [TRIASE MANUAL] ke grup Telegram IT agar laporan tetap tercatat dan segera ditinjau petugas.

Pengamanan data, pembatasan akses, dan privasi percakapan operasional perusahaan diterapkan melalui empat lapisan perlindungan:

1. Penggunaan model gemini-3.5-flash-lite pada layanan Gemini API tingkat berbayar (*paid tier*) sehingga berdasarkan ketentuan layanan tambahan Gemini API, data masukan dan keluaran tidak dimanfaatkan penyedia layanan untuk melatih ulang model [9].
2. Pengamanan jalur komunikasi dan kredensial mencakup penggunaan koneksi HTTPS terenkripsi TLS yang dikelola Coolify pada VPS [10], penyimpanan kunci API pada variabel lingkungan (*environment variables*) sisi server, serta verifikasi *secret token* pada *header* permintaan *webhook* Telegram untuk mencegah permintaan tidak sah [6].
3. Pembatasan akses pengguna meliputi aktivasi pelapor Telegram melalui tautan undangan (*invitation link*) sekali pakai per karyawan maupun pakai ulang per lokasi guna mencegah penyalahgunaan kuota API oleh pihak luar, serta autentikasi dasbor web tertutup tanpa registrasi publik melalui Better Auth dengan pencabutan sesi otomatis ketika akun dinonaktifkan [35].
4. Anonimisasi dan pemisahan data uji luring, yaitu pembersihan seluruh 200 laporan uji dan 30 sampel pengembangan riwayat percakapan WhatsApp sebelum dikirim ke Gemini API maupun dinilai oleh pakar. Proses anonimisasi mengganti nama lengkap karyawan, nomor telepon, alamat *email*, kata sandi, alamat IP internal, dan nama proyek sensitif dengan penanda generik tanpa mengubah substansi gangguan TI, disertai pemisahan ketat (*disjoint*) antarkedua himpunan guna mencegah kebocoran data (*data leakage*).

## 3.6 Rancangan Pengujian dan Evaluasi

Pengujian dan evaluasi dirancang untuk menjawab ketiga rumusan masalah penelitian secara terukur, mencakup verifikasi fungsi perangkat lunak melalui *black box testing*, pengukuran kesesuaian hasil triase LLM serta pengaruh pertanyaan klarifikasi terhadap penilaian pakar *IT support*, dan pengukuran penerimaan serta kemudahan penggunaan sistem melalui UAT dan SUS.

### 3.6.1 Pengujian Fungsional (*Black Box Testing*)

Pengujian fungsional menggunakan metode *black box testing* untuk memverifikasi kesesuaian keluaran sistem terhadap spesifikasi kebutuhan tanpa memeriksa struktur kode internal [33], [27], [19]. Skenario uji dikelompokkan berdasarkan komponen arsitektur dan tiga hak akses pengguna pada ruang lingkup penelitian, yakni Karyawan (melalui Telegram Bot), *IT Support*, serta Kabag/Manager IT (melalui dasbor web). Rancangan kelompok skenario pengujian *black box* disajikan pada Tabel 3.5.

Table: Tabel 3.5 Rancangan Skenario Pengujian *Black Box*

| No | Modul Sistem dan Hak Akses | Skenario Pengujian | Hasil yang Diharapkan |
|---|---|---|---|
| 1 | Kanal Telegram Bot (Hak Akses Karyawan) | Aktivasi pelapor lewat tautan undangan (*invitation link*), lalu kirim laporan gangguan informal via *webhook*. | Server memverifikasi *secret token* dan status aktivasi pelapor, lalu membuka sesi tiket baru. |
| 2 | Mesin Triase dan Alur Klarifikasi | Kirim pesan singkat tanpa informasi dampak atau urgensi, lalu jawab klarifikasi hingga 2 putaran. | LLM meminta klarifikasi, bot mengirim maksimal 2 pertanyaan, lalu berhenti otomatis. |
| 3 | Mesin Triase dan Matriks Prioritas | Validasi keluaran JSON Gemini API serta pemetaan dampak dan urgensi ke level prioritas. | Validasi *enum* sisi server lolos dan prioritas P1 sampai P4 tepat sesuai dengan Tabel 2.2. |
| 4 | Konfirmasi dan Simpan Tiket (Karyawan) | Tampilkan ringkasan draf tiket beserta tombol *inline keyboard*, lalu tekan konfirmasi. | Tiket tersimpan di PostgreSQL, nomor tiket terkirim ke pelapor, dan notifikasi masuk grup IT. |
| 5 | Pemantauan Status Tiket (Karyawan) | Minta status tiket aktif di Telegram Bot setelah petugas memperbarui status pengerjaan. | Bot menampilkan status terkini dan mengirim pemberitahuan otomatis setiap status berubah. |
| 6 | Dasbor Penanganan Tiket (*IT Support*) | Masuk dasbor web, saring prioritas, koreksi kategori, dampak, atau urgensi, dan ubah status. | Prioritas terhitung ulang sesuai dengan matriks, koreksi tercatat di audit, dan pelapor dinotifikasi. |
| 7 | Dasbor Laporan dan Akun (Kabag/Manager IT) | Masuk dasbor web, buka laporan riwayat tiket, kelola tautan undangan, serta tambah atau nonaktifkan akun. | Laporan tampil sesuai dengan filter, sesi akun nonaktif dicabut otomatis oleh Better Auth, dan akses ditolak. |
| 8 | Otorisasi Hak Akses dan Galat API | Uji akses menu akun memakai akun *IT Support* serta simulasi kegagalan koneksi Gemini API. | Menu akun ditolak; galat API dicatat dan dialihkan ke triase manual (prioritas P3, tanda [TRIASE MANUAL]). |

Setiap skenario pada Tabel 3.5 diuji langsung pada lingkungan penerapan VPS dan dinyatakan lulus apabila perilaku aktual sistem cocok sepenuhnya dengan hasil yang diharapkan [33], [19]. Apabila ditemukan penyimpangan atau galat fungsional, perbaikan diterapkan pada kode aplikasi dan seluruh skenario terdampak diuji ulang hingga mencapai tingkat kelulusan 100%.

### 3.6.2 Evaluasi Kesesuaian Triase dan Pengaruh Klarifikasi

Evaluasi kinerja triase LLM dirancang dalam dua tahap yang saling melengkapi, yaitu uji luring terhadap riwayat laporan nyata dan uji pengaruh pertanyaan klarifikasi pada masa uji coba operasional. Pendekatan evaluasi terhadap penilaian pakar pada tiket nyata mengacu pada prinsip validasi triase berbasis LLM [15] serta temuan bahwa hasil LLM perlu diukur terhadap acuan manusia sebelum dipercaya secara operasional [18].

Tahap pertama adalah evaluasi luring kesesuaian triase menggunakan 200 laporan gangguan riwayat percakapan WhatsApp PT XYZ yang telah dianonimkan dan dipisahkan secara ketat (*disjoint*) dari 30 sampel pengembangan *prompt*. Protokol evaluasi luring dijalankan melalui empat langkah berikut:

1. Pelabelan independen oleh dua pakar *IT support* PT XYZ terhadap seluruh 200 laporan menggunakan rubrik operasional yang sama (Tabel 3.2 dan Tabel 3.3) untuk menentukan kategori, dampak, dan urgensi. Level prioritas P1 sampai P4 bagi masing-masing pakar diturunkan secara deterministik menggunakan matriks Tabel 2.2 agar pembandingan tetap konsisten [11].
2. Perhitungan tingkat kesepakatan antarpakar (*inter-rater agreement*) antara Pakar 1 dan Pakar 2 pada setiap dimensi penilaian. Nilai kesepakatan antarpakar ini ditetapkan sebagai batas atas (*upper bound*) acuan yang realistis bagi kinerja LLM, mengingat pesan informal singkat dapat memunculkan perbedaan interpretasi bahkan antarpetugas berpengalaman [15], [24].
3. Penetapan label konsensus (*ground truth*) melalui diskusi kedua pakar khusus pada butir laporan yang memiliki perbedaan label awal sehingga tersedia satu himpunan acuan tunggal untuk seluruh 200 data uji.
4. Eksekusi mesin triase LLM secara luring menggunakan model gemini-3.5-flash-lite terhadap 200 pesan teranonimkan dengan konfigurasi *prompt* beku dan keluaran terstruktur dari Subbab 3.5.3 tanpa klarifikasi lanjutan karena data berasal dari riwayat pesan satu giliran, kemudian hasil triase LLM (kategori, dampak, urgensi, dan prioritas P1 sampai P4 hasil matriks) dibandingkan terhadap label konsensus pakar.

Pemilihan ukuran statistik menyesuaikan skala pengukuran tiap variabel triase merujuk pada Rumus 2.1, Rumus 2.2, dan Rumus 2.3 pada Bab II:

1. Variabel kategori (lima kelas berskala nominal) dievaluasi menggunakan akurasi dan *macro*-F1 [21], [22]. Penggunaan *macro*-F1 wajib menyertai akurasi karena komposisi laporan historis PT XYZ tidak seimbang (permintaan terkait aplikasi mendominasi sekitar 75% catatan *Service List*) sehingga rata-rata tak berbobot per kelas menjaga kinerja kategori minoritas tetap terlihat objektif [22].
2. Variabel dampak, urgensi (tiga tingkat berskala ordinal), serta level prioritas P1 sampai P4 (empat tingkat berskala ordinal) dievaluasi menggunakan kappa berbobot kuadratik (*quadratic weighted kappa*) [23], [24]. Pembobotan kuadratik memberikan penalti ketidakcocokan yang meningkat secara kuadratik menurut jarak antartingkat kelas $i$ dan $j$ pada $k$ tingkatan ordinal sebagaimana dirumuskan pada Rumus 3.1 [23]:

Formula: Rumus 3.1 Bobot Ketidakcocokan Kuadratik

$$
w_{ij} = \frac{(i - j)^2}{(k - 1)^2}
$$

Melalui skema pembobotan pada Rumus 3.1, kesalahan klasifikasi prioritas yang berjauhan (misalnya P1 diklasifikasikan sebagai P4) memengaruhi skor jauh lebih berat dibandingkan selisih satu tingkat yang berdekatan (misalnya P1 dan P2) [23]. Mengingat sifat sensitivitas statistik kappa terhadap ketimpangan prevalensi kelas (*kappa paradox*) [24], nilai kappa berbobot kuadratik selalu dilaporkan berdampingan dengan akurasi, *macro*-F1, matriks kebingungan (*confusion matrix*), serta nilai kesepakatan antarpakar.

Tahap kedua adalah evaluasi pengaruh pertanyaan klarifikasi pada seluruh tiket yang masuk selama masa uji coba operasional sistem di PT XYZ dan memicu putaran klarifikasi. Pada setiap tiket uji coba tersebut, sistem secara otomatis merekam dua keluaran triase secara berpasangan (*paired comparison*):

1. Hasil triase pesan pertama (*baseline*), yakni keluaran kategori, dampak, urgensi, dan prioritas P1 sampai P4 yang dihasilkan LLM hanya dari pesan awal pelapor sebelum pertanyaan klarifikasi diajukan.
2. Hasil triase setelah klarifikasi, yakni keluaran kategori, dampak, urgensi, dan prioritas P1 sampai P4 setelah pelapor menjawab paling banyak 2 pertanyaan klarifikasi dari Telegram Bot [28], [17].

Kedua keluaran tersebut dibandingkan terhadap label konsensus kedua pakar *IT support* yang meninjau transkrip percakapan lengkap tiket. Pengaruh pertanyaan klarifikasi diukur dari selisih perubahan akurasi dan *macro*-F1 pada kategori serta selisih perubahan kappa berbobot kuadratik pada dampak, urgensi, dan prioritas P1 sampai P4 antara kondisi pesan pertama dan kondisi setelah klarifikasi, disertai pencatatan rata-rata jumlah pertanyaan klarifikasi per tiket serta proporsi tiket yang dikoreksi petugas pada dasbor web [16], [18]. Ringkasan rancangan kedua tahap evaluasi disajikan pada Tabel 3.6.

Table: Tabel 3.6 Rancangan Evaluasi Kesesuaian Triase dan Pengaruh Klarifikasi

| Tahap Evaluasi | Data Uji dan Acuan Pembanding | Variabel Diukur | Ukuran Statistik |
|---|---|---|---|
| Uji Luring (Batas Atas Antarpakar) | 200 laporan riwayat WhatsApp teranonimkan; perbandingan independen Pakar 1 terhadap Pakar 2. | Kategori, dampak, urgensi, dan prioritas P1 sampai P4 | Akurasi, *macro*-F1, dan kappa berbobot kuadratik |
| Uji Luring (Kategori Nominal) | 200 laporan riwayat WhatsApp teranonimkan; hasil LLM terhadap konsensus dua pakar *IT support*. | Kategori tiket (lima kelas nominal) | Akurasi, *macro*-F1, dan *confusion matrix* |
| Uji Luring (Atribut Ordinal) | 200 laporan riwayat WhatsApp teranonimkan; hasil LLM terhadap konsensus dua pakar *IT support*. | Dampak, urgensi, dan prioritas P1 sampai P4 | Kappa berbobot kuadratik, akurasi, dan *confusion matrix* |
| Uji Klarifikasi (Kategori Nominal) | Seluruh tiket masa uji coba yang memicu klarifikasi; hasil pesan pertama dibandingkan setelah klarifikasi terhadap konsensus pakar. | Kategori tiket (lima kelas nominal) | Selisih akurasi dan selisih *macro*-F1 |
| Uji Klarifikasi (Atribut Ordinal) | Seluruh tiket masa uji coba yang memicu klarifikasi; hasil pesan pertama dibandingkan setelah klarifikasi terhadap konsensus pakar. | Dampak, urgensi, dan prioritas P1 sampai P4 | Selisih kappa berbobot kuadratik, rata-rata putaran klarifikasi, dan rasio koreksi petugas |

### 3.6.3 Pengujian Penerimaan dan Kegunaan (UAT dan SUS)

Pengujian penerimaan pengguna (*User Acceptance Testing* atau UAT) dan pengukuran kegunaan (*System Usability Scale* atau SUS) dilaksanakan secara terpadu untuk menilai kelayakan operasional serta kemudahan pemakaian sistem oleh pengguna akhir PT XYZ [26], [20]. Pengujian melibatkan {{12}} responden yang mewakili seluruh kelompok hak akses pada penelitian ini, yaitu perwakilan karyawan dari *head office* dan *site* proyek, dua staf *IT support*, serta satu Kabag/Manager IT.

Pelaksanaan UAT dilakukan dengan meminta setiap responden menjalankan serangkaian skenario tugas operasional nyata sesuai dengan perannya pada sistem yang telah diterapkan, kemudian mencatat status penerimaan (Diterima, Diterima dengan Catatan, atau Ditolak) beserta komentar perbaikan [26]. Rancangan skenario UAT untuk ketiga peran pengguna disajikan pada Tabel 3.7.

Table: Tabel 3.7 Rancangan Skenario *User Acceptance Testing* (UAT)

| No | Peran Pengguna Sistem | Skenario Tugas Operasional | Indikator Penerimaan |
|---|---|---|---|
| 1 | Karyawan (*Head Office* dan *Site*) | Menyampaikan laporan gangguan berbahasa sehari-hari melalui Telegram Bot dan menjawab pertanyaan klarifikasi bila muncul. | Pelapor memahami pertanyaan bot dan menyelesaikan pelaporan tanpa formulir terpisah. |
| 2 | Karyawan (*Head Office* dan *Site*) | Memeriksa ringkasan draf tiket, menekan tombol konfirmasi, serta memantau notifikasi perubahan status di Telegram. | Ringkasan sesuai dengan keluhan pelapor dan notifikasi perkembangan status diterima jelas. |
| 3 | Staf *IT Support* (*Head Office*) | Menerima notifikasi tiket baru pada grup Telegram IT, membuka antrean tiket di dasbor web, serta mengurutkan prioritas P1 sampai P4. | Informasi kategori, dampak, urgensi, dan prioritas membantu penentuan urutan kerja. |
| 4 | Staf *IT Support* (*Head Office*) | Meninjau alasan singkat triase LLM, mengoreksi label bila kurang sesuai, lalu memperbarui status tiket hingga selesai. | Koreksi dan pembaruan status berjalan lancar tanpa menghambat penanganan harian. |
| 5 | Kabag/Manager IT (Pimpinan Unit) | Membuka ringkasan dasbor serta laporan riwayat tiket berdasarkan periode, kategori, prioritas, dan waktu penanganan. | Laporan menyajikan data relevan sebagai dasar evaluasi beban kerja layanan *IT support*. |
| 6 | Kabag/Manager IT (Pimpinan Unit) | Menambahkan, memperbarui, serta mengatur hak akses akun pengguna dan tautan undangan pelapor Telegram pada dasbor web. | Pengelolaan akun dan tautan undangan berjalan sesuai dengan kewenangan tanpa ketergantungan pada pengembang. |

Segera setelah menyelesaikan skenario UAT, seluruh {{12}} responden mengisi kuesioner baku SUS yang terdiri atas 10 butir pernyataan dengan pilihan jawaban skala Likert lima tingkat, mulai dari 1 (Sangat Tidak Setuju) hingga 5 (Sangat Setuju) [25], [34]. Kisi-kisi 10 butir pernyataan kuesioner SUS beserta sifat dan aturan kontribusi skornya dirinci pada Tabel 3.8.

Table: Tabel 3.8 Kisi-Kisi Pernyataan Kuesioner *System Usability Scale* (SUS)

| No | Pokok Pernyataan Kuesioner SUS | Sifat Butir | Kontribusi Skor |
|---|---|---|---|
| 1 | Keinginan menggunakan sistem secara rutin dalam pekerjaan sehari-hari. | Positif | $x_1 - 1$ |
| 2 | Penilaian bahwa sistem terasa rumit secara tidak perlu. | Negatif | $5 - x_2$ |
| 3 | Persepsi bahwa sistem mudah digunakan. | Positif | $x_3 - 1$ |
| 4 | Kebutuhan bantuan teknis dari orang lain saat mengoperasikan sistem. | Negatif | $5 - x_4$ |
| 5 | Keterpaduan berbagai fungsi yang tersedia di dalam sistem. | Positif | $x_5 - 1$ |
| 6 | Penilaian bahwa terdapat terlalu banyak ketidakkonsistenan pada sistem. | Negatif | $5 - x_6$ |
| 7 | Keyakinan bahwa sebagian besar pengguna dapat mempelajari sistem dengan cepat. | Positif | $x_7 - 1$ |
| 8 | Persepsi bahwa sistem terasa merepotkan atau canggung saat digunakan. | Negatif | $5 - x_8$ |
| 9 | Rasa percaya diri pengguna selama mengoperasikan sistem. | Positif | $x_9 - 1$ |
| 10 | Kebutuhan mempelajari banyak hal terlebih dahulu sebelum dapat menggunakan sistem. | Negatif | $5 - x_{10}$ |

Perhitungan skor SUS setiap responden mengikuti Rumus 2.4 pada Bab II, yakni menjumlahkan kontribusi seluruh lima butir ganjil ($x_i - 1$) dan lima butir genap ($5 - x_i$), lalu mengalikan totalnya dengan 2,5 sehingga diperoleh nilai pada rentang 0 sampai 100 [25], [20]. Skor rata-rata dihitung secara keseluruhan untuk {{12}} responden sekaligus dipecah menurut kelompok peran agar perbedaan persepsi antara pelapor Telegram dan pengguna dasbor web dapat diidentifikasi.

Penafsiran hasil skor rata-rata SUS mengacu pada norma interpretasi Lewis [25]. Skor 68 merupakan nilai median (persentil ke-50) acuan kegunaan rata-rata lintas berbagai sistem perangkat lunak; skor di atas 68 menandakan tingkat kegunaan berada di atas rata-rata, skor mulai 70 masuk kategori dapat diterima (*acceptable*), sedangkan skor melampaui 80,3 termasuk kategori sangat baik (*excellent*) [25], [26]. Sistem dinyatakan memenuhi kriteria kegunaan apabila skor rata-rata responden melampaui acuan 68 dan seluruh skenario UAT pada Tabel 3.7 berstatus diterima. Apabila skor SUS berada di bawah ambang tersebut atau terdapat catatan kritis pada UAT, alur percakapan bot maupun antarmuka dasbor diperbaiki secara iteratif sesuai dengan tahapan metode *prototype*, lalu evaluasi diulang [20].

## Daftar pustaka

[1] TanStack, "TanStack Start Documentation." [Online]. Available: https://tanstack.com/start/latest (diakses 16 Des. 2026). `[TanStackStartDocs]`
[2] Microsoft, "TypeScript Documentation." [Online]. Available: https://www.typescriptlang.org/docs/ (diakses 16 Des. 2026). `[TypeScriptDocs]`
[3] The PostgreSQL Global Development Group, "PostgreSQL Documentation." [Online]. Available: https://www.postgresql.org/docs/ (diakses 16 Des. 2026). `[PostgreSQLDocs]`
[4] Drizzle Team, "Drizzle ORM Documentation." [Online]. Available: https://orm.drizzle.team/docs/overview (diakses 16 Des. 2026). `[DrizzleORMDocs]`
[5] shadcn, "shadcn/ui Documentation." [Online]. Available: https://ui.shadcn.com/docs (diakses 16 Des. 2026). `[ShadcnUIDocs]`
[6] Telegram, "Telegram Bot API." [Online]. Available: https://core.telegram.org/bots/api (diakses 16 Des. 2026). `[TelegramBotAPI]`
[7] Google, "Gemini API documentation." [Online]. Available: https://ai.google.dev/gemini-api/docs (diakses 16 Des. 2026). `[GeminiAPIDocs]`
[8] Google, "Structured outputs, Gemini API." [Online]. Available: https://ai.google.dev/gemini-api/docs/structured-output (diakses 16 Des. 2026). `[GeminiStructuredOutput]`
[9] Google, "Gemini API Additional Terms of Service." [Online]. Available: https://ai.google.dev/gemini-api/terms (diakses 16 Des. 2026). `[GeminiAPITerms]`
[10] Coolify, "Coolify Documentation." [Online]. Available: https://coolify.io/docs (diakses 16 Des. 2026). `[CoolifyDocs]`
[11] AXELOS, *ITIL Foundation: ITIL 4 Edition*. London, U.K.: TSO, 2019. `[AXELOS2019]`
[12] B. Junadi, "Rancangan Sistem Informasi IT Helpdesk berbasis Web Pada PT. Nusa Raya Cipta Tbk.," *Jutisi : Jurnal Ilmiah Teknik Informatika dan Sistem Informasi*, vol. 13, no. 2, p. 1434, Agu. 2024, doi: 10.35889/jutisi.v13i2.2225. `[Jutisi2024]`
[13] R. N. T. Shanty, C. A. Swastyastu, and A. Wikanningrum, "Pengembangan Telegram Chatbot Berbasis Natural Language Processing Terintegrasi dengan Sistem Informasi Inventory Koperasi Universitas Dr. Soetomo," *SISFOTENIKA*, vol. 16, no. 2, pp. 39-53, Jul. 2026, doi: 10.30700/sisfotenika.v16i2.645. `[Sisfotenika2026]`
[14] P. H. Susilo, H. Suhamnas, and A. S. Budi, "AI-Integrated Helpdesk Ticketing with Contextual Chatbot and Automated Ticket Generation," *Compiler*, vol. 15, no. 2, p. 97, Des. 2026, doi: 10.28989/compiler.v15i2.4281. `[Susilo2026]`
[15] A. Carroll, D. Brown, D. Silvio, J. Maszatics, and D. A. Hanauer, "Evaluating large language models for automated REDCap support ticket triage and response," *JAMIA Open*, vol. 9, no. 3, Art. no. ooag073, Mei 2026, doi: 10.1093/jamiaopen/ooag073. `[Carroll2026]`
[16] R. Karlović, L. Sever, M. Miličević, S. B. Šegota, V. Mrzljak, and I. Lorencin, "Benchmarking Local Large Language Models for Structured Knowledge Extraction in Conversational Commerce," *Information*, vol. 17, no. 10, p. 1020, Okt. 2026, doi: 10.3390/info17101020. `[Karlovic2026]`
[17] Y. Gan, C. Li, J. Xie, L. Wen, M. Purver, and M. Poesio, "ClarQ4LLM: A Benchmark for Models Clarifying and Requesting Information in Task-Oriented Dialog," *IEEE Transactions on Audio, Speech and Language Processing*, vol. 34, pp. 1441-1456, 2026, doi: 10.1109/taslpro.2026.3661250. `[ClarQ4LLM2026]`
[18] F. Gu, Z. Li, C. R. Colon, B. Evans, I. Mondal, and J. L. Boyd-Graber, "Large Language Models Are Effective Human Annotation Assistants, But Not Good Independent Annotators," in *Findings of the Association for Computational Linguistics: ACL 2026*, 2026, pp. 71-89, doi: 10.18653/v1/2026.findings-acl.4. `[Gu2026]`
[19] Y. Fitrisia and M. Owen, "Heavy Equipment Rental Information System Development using the Prototyping Method," *Journal of Applied Informatics and Computing*, vol. 9, no. 2, pp. 475-482, Mar. 2025, doi: 10.30871/jaic.v9i2.9231. `[JAIC2025]`
[20] Rubiyatno and S. D. Asri, "Analisis Usability pada Perancangan Sistem Informasi Manajemen Aset Gudang Berbasis Web Menggunakan Metode Prototyping dan System Usability Scale (SUS)," *JSAI (Journal Scientific and Applied Informatics)*, vol. 9, no. 1, pp. 132-136, Jan. 2026, doi: 10.36085/jsai.v9i1.9856. `[JSAI2026]`
[21] M. Grandini, E. Bagli, and G. Visani, "Metrics for Multi-Class Classification: an Overview," arXiv preprint arXiv:2008.05756, 2020. `[Grandini2020]`
[22] K. Takahashi, K. Yamamoto, A. Kuchiba, and T. Koyama, "Confidence interval for micro-averaged F1 and macro-averaged F1 scores," *Applied Intelligence*, vol. 52, no. 5, pp. 4961-4972, Jul. 2021, doi: 10.1007/s10489-021-02635-5. `[Takahashi2021]`
[23] A. E. Yilmaz and H. Demirhan, "Weighted kappa measures for ordinal multi-class classification performance," *Applied Soft Computing*, vol. 134, p. 110020, Feb. 2023, doi: 10.1016/j.asoc.2023.110020. `[Yilmaz2023]`
[24] J. R. Dettori and D. C. Norvell, "Kappa and Beyond: Is There Agreement?," *Global Spine Journal*, vol. 10, no. 4, pp. 499-501, Mar. 2020, doi: 10.1177/2192568220911648. `[Dettori2020]`
[25] J. R. Lewis, "The System Usability Scale: Past, Present, and Future," *International Journal of Human–Computer Interaction*, vol. 34, no. 7, pp. 577-590, Mar. 2018, doi: 10.1080/10447318.2018.1455307. `[Lewis2018]`
[26] R. J. Wijayanti and S. D. Asri, "Evaluasi Sistem Informasi Distribusi Es Kristal Berbasis Web Menggunakan System Usability Scale (SUS) dan User Acceptance Testing (UAT)," *JSAI (Journal Scientific and Applied Informatics)*, vol. 9, no. 1, pp. 98-104, Jan. 2026, doi: 10.36085/jsai.v9i1.9748. `[JSAI2026UAT]`
[27] I. I. Rizky and B. Y. Geni, "LINTASHELP: Pengembangan Sistem Pemantauan Helpdesk untuk Manajemen Trouble Ticket di PT Aplikanusa Lintasarta," *JATI (Jurnal Mahasiswa Teknik Informatika)*, vol. 9, no. 6, pp. 9739-9744, Nov. 2025, doi: 10.36040/jati.v9i6.15718. `[JATI2025]`
[28] M. J. Q. Zhang, W. B. Knox, and E. Choi, "Modeling Future Conversation Turns to Teach LLMs to Ask Clarifying Questions," arXiv preprint arXiv:2410.13788, 2024. `[Zhang2024]`
[29] E. Paket, G. Şenerkek, F. B. Akyol, and F. Salman, "IT Service Desk Ticket Classification via Large Language Models," in *2024 9th International Conference on Computer Science and Engineering (UBMK)*, 2024, pp. 135-140, doi: 10.1109/ubmk63289.2024.10773473. `[UBMK2024]`
[30] T. B. Brown et al., "Language Models are Few-Shot Learners," in *Advances in Neural Information Processing Systems 33 (NeurIPS 2020)*, 2020. arXiv:2005.14165. `[Brown2020]`
[31] Y. Chae and T. Davidson, "Large Language Models for Text Classification: From Zero-Shot Learning to Instruction-Tuning," *Sociological Methods & Research*, vol. 55, no. 2, pp. 501-567, Apr. 2025, doi: 10.1177/00491241251325243. `[SMR2025]`
[32] Z. Ji et al., "Survey of Hallucination in Natural Language Generation," *ACM Computing Surveys*, vol. 55, no. 12, pp. 1-38, Mar. 2023, doi: 10.1145/3571730. `[Ji2023]`
[33] G. C. A. Wibowo, D. M. Simanjuntak, and H. J. Christanto, "Web-Based IT Helpdesk System with Naive Bayes Automatic Ticket Classification Using Laravel," *NUANSA INFORMATIKA*, vol. 20, no. 2, pp. 102-109, Jul. 2026, doi: 10.25134/ilkom.v20i2.626. `[Ilkom2026]`
[34] I. H. Aini, Y. A. Rindri, and M. S. Zain, "Evaluasi Usability Sistem Reservasi Ruang Kelas dan Laboratorium Berbasis Web dengan Pendekatan System Usability Scale," *Jurnal Teknologi Terpadu*, vol. 12, no. 1, pp. 165-172, Jul. 2026, doi: 10.54914/jtt.v12i1.2575. `[JTT2026]`
[35] Better Auth, "Better Auth Documentation." [Online]. Available: https://www.better-auth.com/docs/introduction (diakses 20 Des. 2026). `[BetterAuthDocs]`
