\NeedsTeXFormat{LaTeX2e}
\ProvidesClass{stikomta}[2026/12/16 Proposal Tugas Akhir ITB STIKOM Bali]

% Format mengikuti Pedoman Tugas Akhir ITB STIKOM Bali Edisi 2019 Revisi I
% dan template proposal teman yang sudah lulus. Kompilasi dengan XeLaTeX + Biber.

\LoadClass[11pt,a4paper,twoside,openright]{report}

\RequirePackage{iftex}
\RequireXeTeX
\RequirePackage{fontspec}
\setmainfont{Arial}
\setsansfont{Arial}
\setmonofont{Consolas}[Scale=MatchLowercase]
\RequirePackage[american,indonesian]{babel}
\frenchspacing
\hyphenation{help-desk engi-neer-ing karya-wan soft-ware hard-ware net-work print-er pro-to-type crowd-sourc-ing web-hook micro-service work-around over-esti-mation rang-kum-an}

% Margin isi: atas 3, kiri (dalam) 4, bawah 3, kanan (luar) 3 cm, mirror margins.
\RequirePackage[a4paper,top=3cm,bottom=3cm,inner=4cm,outer=3cm,
  headheight=14pt,headsep=0.8cm,footskip=1.2cm]{geometry}

% Spasi 1,5 setara Word untuk Arial 11 pt, spasi sebelum/sesudah 0 pt, indentasi 1,25 cm.
\RequirePackage{setspace}
\setstretch{1.4}
\setlength{\parindent}{1.25cm}
\setlength{\parskip}{0pt}
\raggedbottom
\RequirePackage{indentfirst}
\setlength{\emergencystretch}{2em}

\RequirePackage{graphicx}
\RequirePackage[table]{xcolor}
\RequirePackage{array,tabularx,longtable,booktabs,multirow}
\RequirePackage{amsmath,amssymb}
\makeatletter
\def\tagform@#1{\maketag@@@{(\ignorespaces Rumus~#1\unskip\@@italiccorr)}}
\makeatother
\RequirePackage{csquotes}
\DeclareQuoteAlias{english}{indonesian}

% ---------- Penanda isian ----------
% \kosong{...}: teks yang wajib diisi penulis. \isian{...}: nilai contoh (dummy) yang wajib diganti data nyata.
\newif\iftandaiisian
\tandaiisianfalse
\newcommand{\kosong}[1]{\iftandaiisian\colorbox{yellow!60}{[#1]}\else[#1]\fi}
\newcommand{\isian}[1]{\iftandaiisian\colorbox{yellow!60}{#1}\else#1\fi}

% ---------- Watermark logo (semua halaman kecuali sampul) ----------
\RequirePackage{eso-pic}
\RequirePackage{tikz}
\newif\ifwatermark
\watermarktrue
\AddToShipoutPictureBG{%
  \ifwatermark
    \AtPageCenter{\makebox[0pt]{\raisebox{-0.5\height}{%
      \tikz\node[opacity=0.12,inner sep=0pt]{\includegraphics[width=10cm]{img/logo-stikom.png}};}}}%
  \fi}

% ---------- Judul bab dan subbab ----------
\RequirePackage{titlesec}
\renewcommand{\thechapter}{\Roman{chapter}}
\renewcommand{\thesection}{\arabic{chapter}.\arabic{section}}
\renewcommand{\thesubsection}{\thesection.\arabic{subsection}}
\renewcommand{\thetable}{\arabic{chapter}.\arabic{table}}
\renewcommand{\thefigure}{\arabic{chapter}.\arabic{figure}}
\renewcommand{\theequation}{\arabic{chapter}.\arabic{equation}}
\setcounter{secnumdepth}{2}
\setcounter{tocdepth}{2}

\titleformat{\chapter}[display]
  {\centering\bfseries\fontsize{14}{17}\selectfont}
  {BAB \thechapter}{0pt}{}
\titleformat{name=\chapter,numberless}[display]
  {\centering\bfseries\fontsize{14}{17}\selectfont}
  {}{0pt}{}
\titlespacing*{\chapter}{0pt}{0pt}{1.2\baselineskip}
\titleformat{\section}{\bfseries\normalsize}{\thesection}{1em}{}
\titlespacing*{\section}{0pt}{1.2\baselineskip}{0pt}
\titleformat{\subsection}{\bfseries\normalsize}{\thesubsection}{1em}{}
\titlespacing*{\subsection}{0pt}{1.2\baselineskip}{0pt}

% ---------- Nomor halaman ----------
% Halaman awal: angka Romawi kecil di bawah tengah. Isi: angka Arab di atas kanan (gasal)
% dan atas kiri (genap); halaman pertama bab di bawah tengah.
\RequirePackage{fancyhdr}
\fancypagestyle{isi}{\fancyhf{}\fancyhead[RO,LE]{\thepage}%
  \renewcommand{\headrulewidth}{0pt}\renewcommand{\footrulewidth}{0pt}}
\fancypagestyle{plain}{\fancyhf{}\fancyfoot[C]{\thepage}%
  \renewcommand{\headrulewidth}{0pt}\renewcommand{\footrulewidth}{0pt}}

% Halaman kosong sebelum bab baru diberi keterangan.
\makeatletter
\newif\if@mainmatter
\@mainmatterfalse
\renewcommand{\cleardoublepage}{\clearpage\if@twoside\ifodd\c@page\else
  {\centering\itshape Halaman ini sengaja dikosongkan\par}%
  \if@mainmatter\thispagestyle{isi}\else\thispagestyle{plain}\fi
  \newpage\fi\fi}
\makeatother

% ---------- Daftar isi, tabel, gambar ----------
\RequirePackage[titles]{tocloft}
\addto\captionsindonesian{%
  \renewcommand{\contentsname}{DAFTAR ISI}%
  \renewcommand{\listtablename}{DAFTAR TABEL}%
  \renewcommand{\listfigurename}{DAFTAR GAMBAR}%
  \renewcommand{\tablename}{Tabel}%
  \renewcommand{\figurename}{Gambar}%
  \renewcommand{\bibname}{DAFTAR PUSTAKA}}
\renewcommand{\cftchapfont}{\normalfont}
\renewcommand{\cftchappagefont}{\normalfont}
\renewcommand{\cftchapleader}{\cftdotfill{\cftdotsep}}
\renewcommand{\cftchappresnum}{BAB }
\setlength{\cftchapnumwidth}{4.8em}
\setlength{\cftbeforechapskip}{0pt}
\setlength{\cftsecindent}{1.25cm}
\setlength{\cftsecnumwidth}{2.6em}
\setlength{\cftsubsecindent}{3.1cm}
\setlength{\cftsubsecnumwidth}{3.9em}
\renewcommand{\cfttabpresnum}{Tabel }
\setlength{\cfttabnumwidth}{5.2em}
\setlength{\cfttabindent}{0pt}
\renewcommand{\cftfigpresnum}{Gambar }
\setlength{\cftfignumwidth}{6.2em}
\setlength{\cftfigindent}{0pt}
\newlistof[chapter]{rumus}{lor}{DAFTAR RUMUS}
\renewcommand{\cftrumuspresnum}{Rumus }
\setlength{\cftrumusnumwidth}{5.8em}
\setlength{\cftrumusindent}{0pt}

% ---------- Daftar bernomor ----------
\RequirePackage{enumitem}
\setlist{nosep}
\setlist[enumerate,1]{label=\arabic*.,leftmargin=*,labelindent=0pt}
\setlist[enumerate,2]{label=\alph*.,leftmargin=*}
\setlist[enumerate,3]{label=\arabic*),leftmargin=*}

% ---------- Keterangan tabel dan gambar ----------
\RequirePackage[font=normalsize,labelfont=bf,textfont=bf,labelsep=space,
  justification=centering,singlelinecheck=false,tableposition=top,
  figureposition=bottom,skip=6pt]{caption}

% ---------- Daftar pustaka IEEE ----------
\RequirePackage[backend=biber,style=ieee,sorting=none,doi=true,isbn=false,
  url=true,language=english,autolang=none,dashed=false]{biblatex}
\DeclareLanguageMapping{indonesian}{american}
\DeclareSourcemap{\maps[datatype=bibtex]{%
  \map{\step[fieldsource=doi,final]\step[fieldset=url,null]}
  \map{\step[fieldsource=eprint,final]\step[fieldset=url,null]}}}
\DeclareFieldFormat*{sentencecase}{#1}
\DeclareFieldFormat{eprint:arxiv}{%
  arXiv\addcolon\space
  \ifhyperref
    {\href{https://arxiv.org/abs/#1}{\nolinkurl{#1}%
      \iffieldundef{eprintclass}{}{\addspace\mkbibbrackets{\thefield{eprintclass}}}}}
    {\nolinkurl{#1}%
      \iffieldundef{eprintclass}{}{\addspace\mkbibbrackets{\thefield{eprintclass}}}}}
\setlength{\bibitemsep}{0pt}
\setcounter{biburlbigbreakpenalty}{100}
\setcounter{biburlbreakpenalty}{200}
\appto{\bibsetup}{\sloppy}

\RequirePackage[hidelinks]{hyperref}
\urlstyle{same}

% ---------- Data naskah ----------
\makeatletter
\newcommand{\judul}[1]{\gdef\@judul{#1}}
\newcommand{\penulis}[1]{\gdef\@penulis{#1}}
\newcommand{\nim}[1]{\gdef\@nim{#1}}
\newcommand{\tahun}[1]{\gdef\@tahun{#1}}
\newcommand{\pembimbingutama}[1]{\gdef\@pembimbingutama{#1}}
\newcommand{\pembimbingpendamping}[1]{\gdef\@pembimbingpendamping{#1}}
\newcommand{\kaprodi}[1]{\gdef\@kaprodi{#1}}
\newcommand{\kota}[1]{\gdef\@kota{#1}}
\kota{Denpasar}

\newcommand{\buatsampul}{%
  \begin{titlepage}
    \newgeometry{top=3cm,bottom=3cm,left=3cm,right=3cm}
    \global\watermarkfalse
    \centering\setstretch{1.5}
    {\bfseries\fontsize{14}{21}\selectfont\MakeUppercase{\@judul}\par}
    \vspace{1.2cm}
    {\bfseries PROPOSAL TUGAS AKHIR\par}
    \vspace{1cm}
    {\bfseries DIAJUKAN SEBAGAI SALAH SATU SYARAT UNTUK MENYUSUN\\
      TUGAS AKHIR PROGRAM STUDI S1 - SISTEM INFORMASI\par}
    \vfill
    \includegraphics[width=4.6cm]{img/logo-stikom.png}\par
    \vfill
    {\bfseries Oleh:\par}
    \vspace{0.4cm}
    {\bfseries \MakeUppercase{\@penulis} (\@nim)\par}
    \vfill
    {\bfseries\fontsize{14}{21}\selectfont INSTITUT TEKNOLOGI DAN BISNIS\\
      (ITB) STIKOM BALI\\ \@tahun\par}
  \end{titlepage}
  \restoregeometry
  \thispagestyle{empty}\hbox{}\newpage
  \global\watermarktrue}

\newcommand{\garistitik}[1]{\makebox[#1]{\dotfill}}

\newcommand{\buatpersetujuan}{%
  \chapter*{PERSETUJUAN\\UJIAN PROPOSAL TUGAS AKHIR}
  \phantomsection
  \addcontentsline{toc}{chapter}{PERSETUJUAN UJIAN PROPOSAL TUGAS AKHIR}
  \begin{center}
    {\bfseries\fontsize{14}{21}\selectfont\MakeUppercase{\@judul}\par}
    \vspace{0.8cm}
    {\bfseries Oleh:\par}
    {\bfseries \MakeUppercase{\@penulis} (\@nim)\par}
  \end{center}
  \vspace{1cm}
  \noindent\begin{tabularx}{\textwidth}{@{}>{\raggedright\arraybackslash}X>{\centering\arraybackslash}p{3.2cm}>{\centering\arraybackslash}p{2.4cm}@{}}
    \textbf{Dosen Pembimbing} & \textbf{Tanda Tangan} & \textbf{Tanggal}\\[1.6cm]
    \@pembimbingutama & \garistitik{3.0cm} & \garistitik{2.2cm}\\[1.6cm]
    \@pembimbingpendamping & \garistitik{3.0cm} & \garistitik{2.2cm}\\
  \end{tabularx}
  \vfill
  \begin{center}
    \@kota, \garistitik{3.5cm}\\
    Mengetahui,\\
    Ketua Program Studi Sistem Informasi\\[2.2cm]
    \@kaprodi
  \end{center}
  \vspace*{1cm}}

\newcommand{\buatdaftarisi}{%
  \cleardoublepage
  \phantomsection
  \addcontentsline{toc}{chapter}{DAFTAR ISI}%
  \tableofcontents}

\newcommand{\buatdaftartabel}{%
  \cleardoublepage
  \phantomsection
  \addcontentsline{toc}{chapter}{DAFTAR TABEL}%
  \listoftables}

\newcommand{\buatdaftargambar}{%
  \cleardoublepage
  \phantomsection
  \addcontentsline{toc}{chapter}{DAFTAR GAMBAR}%
  \listoffigures}

\newcommand{\buatdaftarrumus}{%
  \cleardoublepage
  \phantomsection
  \addcontentsline{toc}{chapter}{DAFTAR RUMUS}%
  \listofrumus}

\newcommand{\daftarrumus}[1]{%
  \addcontentsline{lor}{rumus}{\protect\numberline{\theequation}#1}}

\newcommand{\buatdaftarpustaka}{%
  \begin{otherlanguage*}{american}%
    \printbibliography[heading=bibintoc,title={DAFTAR PUSTAKA}]%
  \end{otherlanguage*}}

\newcommand{\sistematika}[2]{%
  \par\addvspace{0.5\baselineskip}\noindent\textbf{#1}\par\nobreak
  \@afterindenttrue\@afterheading
  #2\par}

\newcommand{\mulaiisi}{%
  \cleardoublepage
  \pagenumbering{arabic}
  \global\@mainmattertrue
  \pagestyle{isi}}
\makeatother

\pagestyle{plain}
