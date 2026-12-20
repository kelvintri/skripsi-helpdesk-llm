# Daftar referensi proposal TA versi LLM

Daftar ini dibuat ulang pada 16 Desember 2026 untuk proposal *Sistem Informasi Helpdesk dengan Triase Tiket Berbasis Large Language Model di PT XYZ*. Referensi proposal v1 (SAW) tidak dipakai ulang.

## Cara membaca status

- **Metadata terverifikasi** berarti judul, penulis, venue, tahun, dan DOI dicocokkan ke Crossref, atau ke arXiv untuk preprint. Tautan dokumentasi dicek dapat dibuka (HTTP 200).
- Catatan di bawah setiap entri berasal dari abstrak Crossref. Entri yang abstraknya tidak tersedia diberi tanda. Status terverifikasi tidak berarti isinya sudah dibaca. Baca naskah aslinya sebelum mengutip klaim spesifik.
- Format entri mengikuti IEEE. Kunci dalam tanda kurung siku cocok dengan `referensi.bib`, untuk Zotero atau Mendeley.
- Sesuai Pedoman TA ITB STIKOM Bali, pustaka maksimal 10 tahun dari tahun TA. Untuk TA 2027, semua entri terbit tahun 2017 atau sesudahnya. Aturan minimal 50% pustaka dari publikasi ITB STIKOM Bali tidak diterapkan atas keputusan penulis.

## Triase dan klasifikasi tiket berbasis LLM

Dipakai untuk: State of the art utama (Bab 1 dan Bab 2.1).

1. **[Susilo2026]** P. H. Susilo, H. Suhamnas, and A. S. Budi, "AI-Integrated Helpdesk Ticketing with Contextual Chatbot and Automated Ticket Generation," *Compiler*, vol. 15, no. 2, p. 97, Des. 2026, doi: 10.28989/compiler.v15i2.4281.  
   *Status:* metadata terverifikasi (Crossref). *Catatan:* Paling dekat dengan penelitian ini. Helpdesk web dengan LLM melalui OpenRouter, percakapan kontekstual, dan penyusunan draf tiket empat kolom secara otomatis. Evaluasi memakai 30 skenario insiden buatan (waktu penyiapan tiket manual dibanding dibantu AI) dan 15 responden. Pembeda penelitian ini: kanal Telegram, triase dampak, urgensi, dan prioritas, serta pengukuran terhadap pakar pada laporan nyata.

2. **[Carroll2026]** A. Carroll, D. Brown, D. Silvio, J. Maszatics, and D. A. Hanauer, "Evaluating large language models for automated REDCap support ticket triage and response," *JAMIA Open*, vol. 9, no. 3, Art. no. ooag073, Mei 2026, doi: 10.1093/jamiaopen/ooag073.  
   *Status:* metadata terverifikasi (Crossref). *Catatan:* Mengevaluasi GPT-4o dengan dan tanpa RAG pada 90 tiket dukungan REDCap yang diambil dari 6.316 tiket tahun 2023, untuk menilai kompleksitas, kategori, dan draf respons. Contoh rancangan evaluasi LLM pada tiket nyata.

3. **[UBMK2024]** E. Paket, G. Şenerkek, F. B. Akyol, and F. Salman, "IT Service Desk Ticket Classification via Large Language Models," in *2024 9th International Conference on Computer Science and Engineering (UBMK)*, 2024, pp. 135-140, doi: 10.1109/ubmk63289.2024.10773473.  
   *Status:* metadata terverifikasi (Crossref), abstrak dicek. *Catatan:* Klasifikasi multi-kelas 172 kategori pada tiket IT service desk berbahasa Turki; membandingkan LLM (Titan, Llama, Mistral) dengan model BERT melalui zero-shot, fine-tuning, dan RAG. Model BERT mengungguli LLM yang tidak dilatih khusus ketika jumlah kelas sangat banyak (172 kelas).

4. **[ISSRE2024]** Z. Wang et al., "Large Language Models Can Provide Accurate and Interpretable Incident Triage," in *2024 IEEE 35th International Symposium on Software Reliability Engineering (ISSRE)*, 2024, pp. 523-534, doi: 10.1109/issre62328.2024.00056.  
   *Status:* metadata terverifikasi (Crossref). *Catatan:* LLM untuk triase insiden yang akurat dan dapat dijelaskan. Abstrak tidak tersedia di Crossref. Baca naskahnya sebelum mengutip isinya.

5. **[ETCM2025]** C. Moncada, L. Lemus-Cárdenas, F. Crespo, and J. P. Astudillo-León, "Large Language Models and Multi-Agent Systems for Customer Support Ticket Automation," in *2025 IEEE Ninth Ecuador Technical Chapters Meeting (ETCM)*, 2025, pp. 1-6, doi: 10.1109/etcm67548.2025.11304425.  
   *Status:* metadata terverifikasi (Crossref). *Catatan:* LLM dan sistem multi-agent untuk otomatisasi tiket customer support. Abstrak tidak tersedia di Crossref. Baca naskahnya sebelum mengutip isinya.

6. **[ISMSIT2026]** D. Çakmak and H. O. İlhan, "Domain-Adapted Large Language Model for Automatic IT Support Ticket Categorization in Retail Service Management," in *2026 10th International Symposium on Multidisciplinary Studies and Innovative Technologies (ISMSIT)*, 2026, pp. 1-6, doi: 10.1109/ismsit70758.2026.11807074.  
   *Status:* metadata terverifikasi (Crossref). *Catatan:* LLM yang diadaptasi ke domain untuk kategorisasi tiket IT support pada manajemen layanan ritel. Abstrak tidak tersedia di Crossref. Baca naskahnya sebelum mengutip isinya.

7. **[HelpAgent2026]** E. Licina, A. Sartipi, Q. Zang, I. Tchappi, and A. Khadangi, "HelpAgent: An Explainable Framework for Transparent and User-Centered Helpdesk Ticket Classification," *Procedia Computer Science*, vol. 280, pp. 654-662, 2026, doi: 10.1016/j.procs.2026.04.083.  
   *Status:* metadata terverifikasi (Crossref). *Catatan:* Kerangka klasifikasi tiket helpdesk yang dapat dijelaskan dan berorientasi pengguna. Abstrak tidak tersedia di Crossref. Baca naskahnya sebelum mengutip isinya.

## Klasifikasi tiket dengan machine learning konvensional

Dipakai untuk: Celah penelitian: model ini perlu data tiket berlabel dalam jumlah besar (Bab 1 dan Bab 2.1).

8. **[Sinkron2023]** N. Crosley and I. Wasito, "Improving IT Support Efficiency Using AI-Driven Ticket Random Forest Classification Technique," *sinkron*, vol. 8, no. 4, pp. 2283-2293, Okt. 2023, doi: 10.33395/sinkron.v8i4.12925.  
   *Status:* metadata terverifikasi (Crossref). *Catatan:* Random Forest untuk klasifikasi tiket IT support di perusahaan Indonesia, memakai lebih dari 1.000 tiket dari GLPI. Mendukung argumen bahwa pendekatan ini butuh riwayat tiket yang banyak.

9. **[Ilkom2026]** G. C. A. Wibowo, D. M. Simanjuntak, and H. J. Christanto, "Web-Based IT Helpdesk System with Naive Bayes Automatic Ticket Classification Using Laravel," *NUANSA INFORMATIKA*, vol. 20, no. 2, pp. 102-109, Jul. 2026, doi: 10.25134/ilkom.v20i2.626.  
   *Status:* metadata terverifikasi (Crossref). *Catatan:* Helpdesk web dengan klasifikasi kategori tiket otomatis memakai Multinomial Naive Bayes di lingkungan universitas.

10. **[JIM2023]** P. A. Arismandika, K. Y. E. Aryanto, and I. M. G. Sunarya, "Helpdesk Ticket Classification for Technician Assignment Routes Using BiLSTM," *Jurnal Ilmiah Merpati (Menara Penelitian Akademika Teknologi Informasi)*, vol. 11, no. 1, p. 50, Apr. 2023, doi: 10.24843/jim.2023.v11.i01.p05.  
   *Status:* metadata terverifikasi (Crossref). *Catatan:* Klasifikasi tiket helpdesk dengan BiLSTM untuk menentukan rute teknisi.

11. **[ZCICT2023]** D. Dlodlo and K. Sibanda, "Automated Ticket Classification for Information Technology Helpdesks using Machine Learning," in *2023 2nd Zimbabwe Conference of Information and Communication Technologies (ZCICT)*, 2023, pp. 1-7, doi: 10.1109/zcict59466.2023.10528578.  
   *Status:* metadata terverifikasi (Crossref). *Catatan:* Klasifikasi tiket helpdesk TI otomatis dengan machine learning. Abstrak tidak tersedia di Crossref. Baca naskahnya sebelum mengutip isinya.

12. **[InCIT2025]** J. Boonklay and S. Jinarat, "Comparative Study of Machine Learning and Deep Learning Algorithms for Customer Support Ticket Classification: Evidence From Public and Enterprise Datasets," in *2025 9th International Conference on Information Technology (InCIT)*, 2025, pp. 813-819, doi: 10.1109/incit66780.2025.11275995.  
   *Status:* metadata terverifikasi (Crossref). *Catatan:* Perbandingan algoritma machine learning dan deep learning untuk klasifikasi tiket customer support pada dataset publik dan perusahaan. Abstrak tidak tersedia di Crossref. Baca naskahnya sebelum mengutip isinya.

13. **[Futuristic2025]** C. S. K. Selvi, S. J. Shri, R. Prasshanthini, Neelamegan, and R. Sanjay, "Customer Support Ticket Categorization and Prioritization Using Natural Language Processing," in *Proceedings of the 3rd International Conference on Futuristic Technology*, 2025, pp. 690-698, doi: 10.5220/0013640400004664.  
   *Status:* metadata terverifikasi (Crossref). *Catatan:* Kategorisasi dan penentuan prioritas tiket customer support dengan NLP. Abstrak tidak tersedia di Crossref. Baca naskahnya sebelum mengutip isinya.

## LLM tanpa data latih untuk klasifikasi dan anotasi

Dipakai untuk: Dasar teori kemampuan zero-shot dan few-shot (Bab 2), serta alasan hasil LLM tetap dibandingkan dengan pakar (Bab 3).

14. **[Brown2020]** T. B. Brown et al., "Language Models are Few-Shot Learners," in *Advances in Neural Information Processing Systems 33 (NeurIPS 2020)*, 2020. arXiv:2005.14165.  
   *Status:* metadata terverifikasi (arXiv). *Catatan:* Fondasi kemampuan few-shot LLM. Rujukan klasik.

15. **[Kojima2022]** T. Kojima, S. S. Gu, M. Reid, Y. Matsuo, and Y. Iwasawa, "Large Language Models are Zero-Shot Reasoners," in *Advances in Neural Information Processing Systems 35 (NeurIPS 2022)*, 2022. arXiv:2205.11916.  
   *Status:* metadata terverifikasi (arXiv). *Catatan:* Fondasi kemampuan zero-shot LLM. Rujukan klasik.

16. **[SMR2025]** Y. Chae and T. Davidson, "Large Language Models for Text Classification: From Zero-Shot Learning to Instruction-Tuning," *Sociological Methods & Research*, vol. 55, no. 2, pp. 501-567, Apr. 2025, doi: 10.1177/00491241251325243.  
   *Status:* metadata terverifikasi (Crossref). *Catatan:* Membandingkan LLM untuk klasifikasi teks dari zero-shot sampai instruction-tuning pada tugas deteksi sikap.

17. **[Gilardi2023]** F. Gilardi, M. Alizadeh, and M. Kubli, "ChatGPT outperforms crowd workers for text-annotation tasks," *Proceedings of the National Academy of Sciences*, vol. 120, no. 30, Art. no. e2305016120, Jul. 2023, doi: 10.1073/pnas.2305016120.  
   *Status:* metadata terverifikasi (Crossref). *Catatan:* Pada empat dataset (n = 6.183), akurasi zero-shot ChatGPT melampaui crowd worker rata-rata sekitar 25 poin persentase untuk beberapa tugas anotasi.

18. **[ICMLA2023]** M. Aldeen et al., "ChatGPT vs. Human Annotators: A Comprehensive Analysis of ChatGPT for Text Annotation," in *2023 International Conference on Machine Learning and Applications (ICMLA)*, 2023, pp. 602-609, doi: 10.1109/icmla58977.2023.00089.  
   *Status:* metadata terverifikasi (Crossref). *Catatan:* Analisis ChatGPT dibandingkan anotator manusia untuk anotasi teks. Abstrak tidak tersedia di Crossref. Baca naskahnya sebelum mengutip isinya.

19. **[Gu2026]** F. Gu, Z. Li, C. R. Colon, B. Evans, I. Mondal, and J. L. Boyd-Graber, "Large Language Models Are Effective Human Annotation Assistants, But Not Good Independent Annotators," in *Findings of the Association for Computational Linguistics: ACL 2026*, 2026, pp. 71-89, doi: 10.18653/v1/2026.findings-acl.4.  
   *Status:* metadata terverifikasi (Crossref). *Catatan:* Judulnya menyatakan LLM efektif sebagai asisten anotasi, tetapi bukan anotator mandiri yang baik. Mendukung desain verifikasi oleh IT support. Abstrak tidak tersedia di Crossref. Baca naskahnya sebelum mengutip isinya.

## LLM dan Gemini

Dipakai untuk: Landasan teori LLM dan model yang dipakai (Bab 2).

20. **[Zhao2023]** W. X. Zhao et al., "A Survey of Large Language Models," arXiv preprint arXiv:2303.18223, 2023.  
   *Status:* metadata terverifikasi (arXiv). *Catatan:* Survei umum LLM. Preprint arXiv yang terus diperbarui.

21. **[Minaee2024]** S. Minaee et al., "Large Language Models: A Survey," arXiv preprint arXiv:2402.06196, 2024.  
   *Status:* metadata terverifikasi (arXiv). *Catatan:* Survei umum LLM. Preprint arXiv.

22. **[GeminiTeam2023]** Gemini Team, "Gemini: A Family of Highly Capable Multimodal Models," arXiv preprint arXiv:2312.11805, 2023.  
   *Status:* metadata terverifikasi (arXiv). *Catatan:* Laporan teknis keluarga model Gemini.

23. **[GeminiAPIDocs]** Google, "Gemini API documentation." [Online]. Available: https://ai.google.dev/gemini-api/docs (diakses 16 Des. 2026).  
   *Status:* tautan dicek. *Catatan:* Dokumentasi resmi Gemini API.

24. **[GeminiStructuredOutput]** Google, "Structured outputs, Gemini API." [Online]. Available: https://ai.google.dev/gemini-api/docs/structured-output (diakses 16 Des. 2026).  
   *Status:* tautan dicek. *Catatan:* Dokumentasi keluaran terstruktur berbasis skema JSON pada Gemini API. Dasar teknis ekstraksi kategori, dampak, dan urgensi.

25. **[GeminiAPITerms]** Google, "Gemini API Additional Terms of Service." [Online]. Available: https://ai.google.dev/gemini-api/terms (diakses 16 Des. 2026).  
   *Status:* tautan dicek. *Catatan:* Ketentuan tambahan Gemini API, termasuk perbedaan penggunaan data antara tingkat gratis dan berbayar.

## Pertanyaan klarifikasi pada LLM

Dipakai untuk: Dasar fitur klarifikasi dan uji pengaruhnya (Bab 2 dan Bab 3).

26. **[Andukuri2024]** C. Andukuri, J. Fränken, T. Gerstenberg, and N. Goodman, "STaR-GATE: Teaching Language Models to Ask Clarifying Questions," in *First Annual Conference on Language Modeling (COLM 2024)*, 2024, pp. 2447-2471, doi: 10.52202/087200-0099.  
   *Status:* metadata terverifikasi (Crossref). *Catatan:* STaR-GATE, melatih model bahasa untuk mengajukan pertanyaan klarifikasi (COLM 2024). Abstrak tidak tersedia di Crossref. Baca naskahnya sebelum mengutip isinya.

27. **[Zhang2024]** M. J. Q. Zhang, W. B. Knox, and E. Choi, "Modeling Future Conversation Turns to Teach LLMs to Ask Clarifying Questions," arXiv preprint arXiv:2410.13788, 2024.  
   *Status:* metadata terverifikasi (arXiv). *Catatan:* Melatih LLM bertanya klarifikasi dengan memodelkan giliran percakapan berikutnya. Preprint arXiv.

28. **[ClarQ4LLM2026]** Y. Gan, C. Li, J. Xie, L. Wen, M. Purver, and M. Poesio, "ClarQ4LLM: A Benchmark for Models Clarifying and Requesting Information in Task-Oriented Dialog," *IEEE Transactions on Audio, Speech and Language Processing*, vol. 34, pp. 1441-1456, 2026, doi: 10.1109/taslpro.2026.3661250.  
   *Status:* metadata terverifikasi (Crossref), abstrak arXiv dicek. *Catatan:* Benchmark kemampuan model meminta klarifikasi dan informasi pada dialog berorientasi tugas (31 jenis tugas, 310 skenario interaksi multi-giliran dengan agen penyedia informasi). Menunjukkan klarifikasi proaktif masih menantang bagi LLM.

29. **[Naik2026]** R. Naik, A. Srinivasan, S. Agarwal, and E. He, "Agent-Based Detection and Resolution of Incompleteness and Ambiguity in Interactions with Large Language Models," in *Proceedings of the 18th International Conference on Agents and Artificial Intelligence*, 2026, pp. 268-275, doi: 10.5220/0014246100004052.  
   *Status:* metadata terverifikasi (Crossref). *Catatan:* Deteksi dan penyelesaian ketidaklengkapan serta ambiguitas pada interaksi dengan LLM berbasis agent. Abstrak tidak tersedia di Crossref. Baca naskahnya sebelum mengutip isinya.

## Ekstraksi informasi terstruktur

Dipakai untuk: Dasar teknik mengubah percakapan menjadi data tiket (Bab 2 dan Bab 3).

30. **[Li2024]** Y. Li, R. Ramprasad, and C. Zhang, "A Simple but Effective Approach to Improve Structured Language Model Output for Information Extraction," in *Findings of the Association for Computational Linguistics: EMNLP 2024*, 2024, pp. 5133-5148, doi: 10.18653/v1/2024.findings-emnlp.295.  
   *Status:* metadata terverifikasi (Crossref). *Catatan:* Pendekatan sederhana untuk memperbaiki keluaran terstruktur model bahasa pada ekstraksi informasi. Abstrak tidak tersedia di Crossref. Baca naskahnya sebelum mengutip isinya.

31. **[Karlovic2026]** R. Karlović, L. Sever, M. Miličević, S. B. Šegota, V. Mrzljak, and I. Lorencin, "Benchmarking Local Large Language Models for Structured Knowledge Extraction in Conversational Commerce," *Information*, vol. 17, no. 10, p. 1020, Okt. 2026, doi: 10.3390/info17101020.  
   *Status:* metadata terverifikasi (Crossref). *Catatan:* Mengukur LLM lokal untuk mengekstrak perintah percakapan menjadi skema JSON, dengan metrik F1, exact match, dan validitas skema pada pola prompt minimal, diperluas, dan few-shot. Contoh metrik untuk ekstraksi.

32. **[Tynchenko2026]** V. Tynchenko, V. Nelyub, A. Borodulin, and I. Malashin, "Prompt Composition and Length Trade-offs in Structured Information Extraction with Large Language Models," *Applied Artificial Intelligence*, vol. 40, no. 1, Art. no. 2766681, Nov. 2026, doi: 10.1080/08839514.2026.2766681.  
   *Status:* metadata terverifikasi (Crossref). *Catatan:* Pengaruh komposisi dan panjang prompt terhadap ekstraksi informasi terstruktur dengan LLM. Abstrak tidak tersedia di Crossref. Baca naskahnya sebelum mengutip isinya.

## Halusinasi dan keandalan LLM

Dipakai untuk: Risiko dan alasan perlunya validasi (Bab 1 dan Bab 2).

33. **[Ji2023]** Z. Ji et al., "Survey of Hallucination in Natural Language Generation," *ACM Computing Surveys*, vol. 55, no. 12, pp. 1-38, Mar. 2023, doi: 10.1145/3571730.  
   *Status:* metadata terverifikasi (Crossref). *Catatan:* Survei halusinasi pada pembangkitan bahasa alami.

34. **[Alansari2026]** A. Alansari and H. Luqman, "Large language models hallucination: A comprehensive survey," *Computer Science Review*, vol. 61, p. 100970, Agu. 2026, doi: 10.1016/j.cosrev.2026.100970.  
   *Status:* metadata terverifikasi (Crossref). *Catatan:* Survei komprehensif halusinasi LLM. Abstrak tidak tersedia di Crossref. Baca naskahnya sebelum mengutip isinya.

## Helpdesk dan chatbot di Indonesia

Dipakai untuk: Penelitian terdahulu nasional (Bab 2.1).

35. **[Jutisi2024]** B. Junadi, "Rancangan Sistem Informasi IT Helpdesk berbasis Web Pada PT. Nusa Raya Cipta Tbk.," *Jutisi : Jurnal Ilmiah Teknik Informatika dan Sistem Informasi*, vol. 13, no. 2, p. 1434, Agu. 2024, doi: 10.35889/jutisi.v13i2.2225.  
   *Status:* metadata terverifikasi (Crossref), abstrak dicek. *Catatan:* Rancangan sistem informasi IT helpdesk berbasis web (metode waterfall) pada perusahaan jasa konstruksi PT Nusa Raya Cipta Tbk. yang sebelumnya menerima laporan secara manual maupun WhatsApp. Konteks industri dan pola pelaporan awal sejalan dengan PT XYZ.

36. **[JSIMTEK2024]** J. S. Undjung, I. M. Hariawan, G. L. Riany, N. Putriani, and S. Jayanti, "Perancangan Sistem Informasi Helpdesk Berbasis Website Pada DISKOMINFOSANTIK Provinsi Kalimantan Tengah," *Jurnal Sistem Informasi, Manajemen dan Teknologi Informasi*, vol. 2, no. 1, pp. 51-66, Jan. 2024, doi: 10.33020/jsimtek.v2i1.529.  
   *Status:* metadata terverifikasi (Crossref). *Catatan:* Sistem informasi helpdesk berbasis web untuk pengaduan di Diskominfosantik Kalimantan Tengah.

37. **[JATI2025]** I. I. Rizky and B. Y. Geni, "LINTASHELP : PENGEMBANGAN SISTEM PEMANTAUAN HELPDESK UNTUK MANAJEMEN TROUBLE TICKET DI PT APLIKANUSA LINTASARTA," *JATI (Jurnal Mahasiswa Teknik Informatika)*, vol. 9, no. 6, pp. 9739-9744, Nov. 2025, doi: 10.36040/jati.v9i6.15718.  
   *Status:* metadata terverifikasi (Crossref). *Catatan:* LintasHelp, sistem pemantauan helpdesk untuk tiket gangguan di PT Aplikanusa Lintasarta yang sebelumnya dikelola manual.

38. **[JINACS2024]** I. i. r. Pratama and B. Sisephaputra, "Pengembangan Sistem Helpdesk Menggunakan Chatbot Dengan Metode Retrieval-augmented Generation (Rag)," *Journal of Informatics and Computer Science (JINACS)*, vol. 6, no. 03, pp. 696-710, Nov. 2024, doi: 10.26740/jinacs.v6n03.p696-710.  
   *Status:* metadata terverifikasi (Crossref). *Catatan:* Helpdesk kampus dengan chatbot berbasis RAG, FastAPI, dan Next.js. Pembanding: fokusnya menjawab pertanyaan, bukan triase tiket.

39. **[Sisfotenika2026]** R. N. T. Shanty, C. A. Swastyastu, and A. Wikanningrum, "Pengembangan Telegram Chatbot Berbasis Natural Language Processing Terintegrasi dengan Sistem Informasi Inventory Koperasi Universitas Dr. Soetomo," *SISFOTENIKA*, vol. 16, no. 2, pp. 39-53, Jul. 2026, doi: 10.30700/sisfotenika.v16i2.645.  
   *Status:* metadata terverifikasi (Crossref). *Catatan:* Chatbot Telegram berbasis NLP yang terintegrasi dengan sistem informasi inventaris koperasi.

## Standar, metode pengembangan, dan pengujian

Dipakai untuk: Bab 2 dan Bab 3.

40. **[AXELOS2019]** AXELOS, *ITIL Foundation: ITIL 4 Edition*. London, U.K.: TSO, 2019.  
   *Status:* buku, cek manual. *Catatan:* Standar ITIL 4. Dasar matriks dampak dan urgensi untuk prioritas. Cek edisi dan halaman pada buku fisik.

41. **[TelegramBotAPI]** Telegram, "Telegram Bot API." [Online]. Available: https://core.telegram.org/bots/api (diakses 16 Des. 2026).  
   *Status:* tautan dicek. *Catatan:* Dokumentasi resmi Telegram Bot API.

42. **[JAIC2025]** Y. Fitrisia and M. Owen, "Heavy Equipment Rental Information System Development using the Prototyping Method," *Journal of Applied Informatics and Computing*, vol. 9, no. 2, pp. 475-482, Mar. 2025, doi: 10.30871/jaic.v9i2.9231.  
   *Status:* metadata terverifikasi (Crossref). *Catatan:* Pengembangan sistem informasi penyewaan alat berat dengan metode prototyping. Contoh penerapan prototyping di sektor yang dekat dengan konstruksi.

43. **[JSAI2026]** Rubiyatno and S. D. Asri, "Analisis Usability pada Perancangan Sistem Informasi Manajemen Aset Gudang Berbasis Web Menggunakan Metode Prototyping dan System Usability Scale (SUS)," *JSAI (Journal Scientific and Applied Informatics)*, vol. 9, no. 1, pp. 132-136, Jan. 2026, doi: 10.36085/jsai.v9i1.9856.  
   *Status:* metadata terverifikasi (Crossref). *Catatan:* Sistem informasi manajemen aset gudang dengan metode prototyping dan evaluasi SUS.

44. **[Lewis2018]** J. R. Lewis, "The System Usability Scale: Past, Present, and Future," *International Journal of Human–Computer Interaction*, vol. 34, no. 7, pp. 577-590, Mar. 2018, doi: 10.1080/10447318.2018.1455307.  
   *Status:* metadata terverifikasi (Crossref). *Catatan:* Tinjauan SUS: sejarah, interpretasi skor, dan perkembangannya. Rujukan klasik.

45. **[JTT2026]** I. H. Aini, Y. A. Rindri, and M. S. Zain, "Evaluasi Usability Sistem Reservasi Ruang Kelas dan Laboratorium Berbasis Web dengan Pendekatan System Usability Scale," *Jurnal Teknologi Terpadu*, vol. 12, no. 1, pp. 165-172, Jul. 2026, doi: 10.54914/jtt.v12i1.2575.  
   *Status:* metadata terverifikasi (Crossref). *Catatan:* Contoh evaluasi usability sistem berbasis web dengan SUS.

46. **[Yilmaz2023]** A. E. Yilmaz and H. Demirhan, "Weighted kappa measures for ordinal multi-class classification performance," *Applied Soft Computing*, vol. 134, p. 110020, Feb. 2023, doi: 10.1016/j.asoc.2023.110020.  
   *Status:* metadata terverifikasi (Crossref), abstrak dicek. *Catatan:* Mengkaji lima ukuran kesepakatan berbasis kappa dengan enam skema pembobotan untuk evaluasi klasifikasi multi-kelas ordinal, termasuk pada data tak seimbang. Cocok untuk dampak, urgensi, dan level prioritas yang berurutan.

47. **[Dettori2020]** J. R. Dettori and D. C. Norvell, "Kappa and Beyond: Is There Agreement?," *Global Spine Journal*, vol. 10, no. 4, pp. 499-501, Mar. 2020, doi: 10.1177/2192568220911648.  
   *Status:* metadata terverifikasi (Crossref), abstrak dicek. *Catatan:* Penjelasan statistik kappa sebagai ukuran kesepakatan antarpenilai terkoreksi peluang serta keterbatasannya pada distribusi kelas yang sangat timpang (*kappa paradox*).

48. **[Takahashi2021]** K. Takahashi, K. Yamamoto, A. Kuchiba, and T. Koyama, "Confidence interval for micro-averaged F1 and macro-averaged F1 scores," *Applied Intelligence*, vol. 52, no. 5, pp. 4961-4972, Jul. 2021, doi: 10.1007/s10489-021-02635-5.  
   *Status:* metadata terverifikasi (Crossref). *Catatan:* Definisi micro-F1 dan macro-F1 beserta interval kepercayaannya. Dasar pelaporan macro-F1 kategori tiket.

49. **[Grandini2020]** M. Grandini, E. Bagli, and G. Visani, "Metrics for Multi-Class Classification: an Overview," arXiv preprint arXiv:2008.05756, 2020.  
   *Status:* metadata terverifikasi (arXiv). *Catatan:* Tinjauan metrik klasifikasi multi-kelas, termasuk akurasi, macro-F1, dan kappa. Preprint arXiv.

50. **[JSAI2026UAT]** R. J. Wijayanti and S. D. Asri, "Evaluasi Sistem Informasi Distribusi Es Kristal Berbasis Web Menggunakan System Usability Scale (SUS) dan User Acceptance Testing (UAT)," *JSAI (Journal Scientific and Applied Informatics)*, vol. 9, no. 1, pp. 98-104, Jan. 2026, doi: 10.36085/jsai.v9i1.9748.  
   *Status:* metadata terverifikasi (Crossref), abstrak dicek. *Catatan:* Evaluasi sistem informasi berbasis web menggunakan gabungan UAT dan SUS pada 13 responden (skor SUS 82,11).

## Dokumentasi resmi teknologi sistem

Dipakai untuk: Landasan teori teknologi pengembangan sistem (Bab 2.8).

51. **[TanStackStartDocs]** TanStack, "TanStack Start Documentation." [Online]. Available: https://tanstack.com/start/latest (diakses 16 Des. 2026).  
   *Status:* tautan dicek (HTTP 200).
52. **[TypeScriptDocs]** Microsoft, "TypeScript Documentation." [Online]. Available: https://www.typescriptlang.org/docs/ (diakses 16 Des. 2026).  
   *Status:* tautan dicek (HTTP 200).
53. **[PostgreSQLDocs]** The PostgreSQL Global Development Group, "PostgreSQL Documentation." [Online]. Available: https://www.postgresql.org/docs/ (diakses 16 Des. 2026).  
   *Status:* tautan dicek (HTTP 200).
54. **[DrizzleORMDocs]** Drizzle Team, "Drizzle ORM Documentation." [Online]. Available: https://orm.drizzle.team/docs/overview (diakses 16 Des. 2026).  
   *Status:* tautan dicek (HTTP 200).
55. **[ShadcnUIDocs]** shadcn, "shadcn/ui Documentation." [Online]. Available: https://ui.shadcn.com/docs (diakses 16 Des. 2026).  
   *Status:* tautan dicek (HTTP 200).
56. **[CoolifyDocs]** Coolify, "Coolify Documentation." [Online]. Available: https://coolify.io/docs (diakses 16 Des. 2026).  
   *Status:* tautan dicek (HTTP 200).
57. **[BetterAuthDocs]** Better Auth, "Better Auth Documentation." [Online]. Available: https://www.better-auth.com/docs/introduction (diakses 20 Des. 2026).  
   *Status:* tautan dicek (HTTP 200).

## Peta pemakaian di proposal

| Bagian | Kunci referensi |
|---|---|
| Bab 1, latar belakang | AXELOS2019, Sinkron2023, Ilkom2026, Susilo2026, Carroll2026, Brown2020, Kojima2022, Gilardi2023, Ji2023 |
| Bab 2.1, state of the art | Susilo2026, Carroll2026, UBMK2024, ISSRE2024, ISMSIT2026, Sinkron2023, Ilkom2026, JIM2023, JINACS2024, Sisfotenika2026, Jutisi2024 |
| Bab 2, landasan teori LLM | Zhao2023, Minaee2024, GeminiTeam2023, SMR2025, Andukuri2024, Zhang2024, ClarQ4LLM2026, Li2024, Karlovic2026, Alansari2026, GeminiStructuredOutput |
| Bab 2, teori pendukung | AXELOS2019, TelegramBotAPI, GeminiAPIDocs, TanStackStartDocs, TypeScriptDocs, PostgreSQLDocs, DrizzleORMDocs, BetterAuthDocs, ShadcnUIDocs, CoolifyDocs, JAIC2025, Lewis2018, Yilmaz2023, Dettori2020, Takahashi2021, Grandini2020 |
| Bab 3, rancangan evaluasi | Carroll2026, Gu2026, Karlovic2026, Yilmaz2023, Dettori2020, Takahashi2021, JSAI2026, JTT2026, BetterAuthDocs |

