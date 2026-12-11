// ============================================================
// SIREK — Dataset MODE DEMO (berlabel jelas).
// Data contoh di MEMORI untuk pratinjau UI tanpa kredensial.
// BUKAN data nyata, TIDAK tersimpan, hilang saat refresh/reload,
// dan BUKAN pengganti database produksi (Supabase tetap satu-satunya
// sumber kebenaran di mode produksi).
// ============================================================
window.DEMO_DATA = {
  periods: [
    { id: 'p-demo-1', name: 'Rekrutmen Tenaga Kesehatan Gelombang I', year: 2026, open_at: '2026-12-01T00:00:00Z', close_at: '2026-12-31T23:59:59Z', status: 'dibuka', description: 'Periode contoh (DEMO) untuk pratinjau alur pendaftaran hingga pengumuman.', is_public: true, settings: {} },
    { id: 'p-demo-2', name: 'Rekrutmen Tenaga Kesehatan Gelombang II', year: 2026, open_at: '2027-01-10T00:00:00Z', close_at: '2027-02-10T23:59:59Z', status: 'segera_dibuka', description: 'Periode contoh (DEMO) yang belum dibuka.', is_public: true, settings: {} },
  ],
  units: [
    { id: 'u-demo-1', name: 'Puskesmas Sejahtera A', code: 'PUSK-A', type: 'puskesmas', address: 'Jl. Merdeka No. 1, Tenggarong', is_active: true },
    { id: 'u-demo-2', name: 'Puskesmas Sejahtera B', code: 'PUSK-B', type: 'puskesmas', address: 'Jl. Proklamasi No. 2, Jempang', is_active: true },
    { id: 'u-demo-3', name: 'Dinas Kesehatan Kutai Kartanegara', code: 'DINKES', type: 'dinas', address: 'Jl. Gajah Mada No. 7, Tenggarong', is_active: true },
  ],
  professions: [
    { id: 'pr-dokter', name: 'Dokter Umum', code: 'dokter_umum', requires_str: true },
    { id: 'pr-perawat', name: 'Perawat', code: 'perawat', requires_str: true },
    { id: 'pr-bidan', name: 'Bidan', code: 'bidan', requires_str: true },
    { id: 'pr-gizi', name: 'Ahli Gizi', code: 'ahli_gizi', requires_str: false },
    { id: 'pr-farmasi', name: 'Apoteker', code: 'ahli_farmasi', requires_str: true },
    { id: 'pr-sanitarian', name: 'Sanitarian', code: 'sanitarian', requires_str: false },
    { id: 'pr-lab', name: 'ATLM', code: 'ahli_lab', requires_str: false },
  ],
  vacancies: [
    { id: 'v-demo-1', period_id: 'p-demo-1', unit_id: 'u-demo-1', profession_id: 'pr-perawat', formation_name: 'Perawat Pelaksana', quota: 3, reserve_quota: 1, qualification: 'D3/S1 Keperawatan, STR aktif, pengalaman 1 tahun diutamakan', job_desc: 'Melaksanakan asuhan keperawatan di unit rawat jalan dan gawat darurat.', status: 'aktif' },
    { id: 'v-demo-2', period_id: 'p-demo-1', unit_id: 'u-demo-2', profession_id: 'pr-bidan', formation_name: 'Bidan Pelaksana', quota: 2, reserve_quota: 0, qualification: 'D3/S1 Kebidanan, STR aktif', job_desc: 'Melaksanakan asuhan kebidanan pelayanan PMBS dan KIA.', status: 'aktif' },
    { id: 'v-demo-3', period_id: 'p-demo-1', unit_id: 'u-demo-3', profession_id: 'pr-sanitarian', formation_name: 'Sanitarian Pelaksana', quota: 1, reserve_quota: 0, qualification: 'S1 Kesehatan Lingkungan', job_desc: 'Melaksanakan pengawasan sanitasi lingkungan.', status: 'aktif' },
    { id: 'v-demo-4', period_id: 'p-demo-1', unit_id: 'u-demo-1', profession_id: 'pr-gizi', formation_name: 'Ahli Gizi Pelaksana', quota: 1, reserve_quota: 0, qualification: 'S1 Gizi', job_desc: 'Melaksanakan pelayanan gizi.', status: 'aktif' },
  ],
  vacancy_requirements: [
    { id: 'vr-1', vacancy_id: 'v-demo-1', requirement_type: 'pendidikan', description: 'Minimal D3 Keperawatan', is_mandatory: true, config: { level: 'd3' } },
    { id: 'vr-2', vacancy_id: 'v-demo-1', requirement_type: 'str', description: 'STR aktif s.d. minimal 6 bulan ke depan', is_mandatory: true, config: {} },
    { id: 'vr-3', vacancy_id: 'v-demo-1', requirement_type: 'usia', description: 'Maksimal 35 tahun per tanggal penutupan', is_mandatory: true, config: { max_age: 35 } },
    { id: 'vr-4', vacancy_id: 'v-demo-2', requirement_type: 'pendidikan', description: 'Minimal D3 Kebidanan', is_mandatory: true, config: { level: 'd3' } },
    { id: 'vr-5', vacancy_id: 'v-demo-2', requirement_type: 'str', description: 'STR aktif', is_mandatory: true, config: {} },
  ],
  document_types: [
    { id: 'dt-ktp', code: 'ktp', name: 'KTP', max_size_mb: 5, is_mandatory_default: true, allowed_mime: ['application/pdf','image/jpeg','image/png'] },
    { id: 'dt-ijazah', code: 'ijazah', name: 'Ijazah', max_size_mb: 5, is_mandatory_default: true, allowed_mime: ['application/pdf','image/jpeg','image/png'] },
    { id: 'dt-transkrip', code: 'transkrip', name: 'Transkrip Nilai', max_size_mb: 5, allowed_mime: ['application/pdf','image/jpeg','image/png'] },
    { id: 'dt-str', code: 'str', name: 'STR', max_size_mb: 5, allowed_mime: ['application/pdf','image/jpeg','image/png'] },
    { id: 'dt-sl', code: 'surat_lamaran', name: 'Surat Lamaran', max_size_mb: 5, is_mandatory_default: true, allowed_mime: ['application/pdf'] },
    { id: 'dt-cv', code: 'cv', name: 'Curriculum Vitae', max_size_mb: 5, is_mandatory_default: true, allowed_mime: ['application/pdf'] },
    { id: 'dt-foto', code: 'pas_foto', name: 'Pas Foto', max_size_mb: 3, is_mandatory_default: true, allowed_mime: ['image/jpeg','image/png'] },
    { id: 'dt-sk', code: 'sertifikat_kompetensi', name: 'Sertifikat Kompetensi', max_size_mb: 5, allowed_mime: ['application/pdf'] },
    { id: 'dt-sp', code: 'sertifikat_pelatihan', name: 'Sertifikat Pelatihan', max_size_mb: 5, allowed_mime: ['application/pdf'] },
    { id: 'dt-spk', code: 'surat_pengalaman', name: 'Surat Pengalaman Kerja', max_size_mb: 5, allowed_mime: ['application/pdf'] },
    { id: 'dt-tambahan', code: 'dokumen_tambahan', name: 'Dokumen Tambahan', max_size_mb: 5, allowed_mime: ['application/pdf','image/jpeg','image/png'] },
  ],
  banks: [
    { id: 'b-demo-1', name: 'Bank Soal Kompetensi Perawat', period_id: 'p-demo-1', profession_id: 'pr-perawat', category: 'teknis', description: 'DEMO — kompetensi teknis keperawatan' },
    { id: 'b-demo-2', name: 'Bank Soal Kompetensi Umum', period_id: 'p-demo-1', profession_id: null, category: 'umum', description: 'DEMO — kompetensi umum' },
  ],
  questions: [
    { id: 'q-1', bank_id: 'b-demo-1', question_text: 'Tindakan pertama saat menemukan pasien tidak sadar di ruang tunggu adalah...', difficulty: 'sedang', topic: 'Kegawatdarurat', weight: 1, is_active: true, explanation: 'RST — panggil bantuan, cek respons & pernapasan.', options: [ {id:'q1a',label:'A',text:'Mengecek respons dan panggil bantuan',is_correct:true},{id:'q1b',label:'B',text:'Langsung CPR tanpa penilaian',is_correct:false},{id:'q1c',label:'C',text:'Membawa pasien ke ruang isolasi',is_correct:false},{id:'q1d',label:'D',text:'Menunggu dokter datang',is_correct:false} ] },
    { id: 'q-2', bank_id: 'b-demo-1', question_text: 'Prinsip 5 benar dalam pemberian obat mencakup...', difficulty: 'mudah', topic: 'Farmakologi', weight: 1, is_active: true, explanation: 'Benar pasien, obat, dosis, rute, waktu.', options: [ {id:'q2a',label:'A',text:'Pasien, obat, dosis, rute, waktu',is_correct:true},{id:'q2b',label:'B',text:'Pasien, dokter, apotek, dosis, biaya',is_correct:false},{id:'q2c',label:'C',text:'Obat, biaya, waktu, rute, dokumen',is_correct:false},{id:'q2d',label:'D',text:'Diagnosa, terapi, evaluasi, dokumen, dosis',is_correct:false} ] },
    { id: 'q-3', bank_id: 'b-demo-1', question_text: 'Waktu yang tepat dalam mencuci tangan klinis adalah...', difficulty: 'mudah', topic: 'Komitmen KI', weight: 1, is_active: true, explanation: '5 momen WHO, termasuk sebelum kontak pasien dan setelah kontak lingkungan.', options: [ {id:'q3a',label:'A',text:'Sebelum dan sesudah kontak pasien',is_correct:true},{id:'q3b',label:'B',text:'Hanya sebelum jam istirahat',is_correct:false},{id:'q3c',label:'C',text:'Hanya setelah memakai sarung tangan',is_correct:false},{id:'q3d',label:'D',text:'Sekali di awal shift',is_correct:false} ] },
    { id: 'q-4', bank_id: 'b-demo-1', question_text: 'Prioritas tertinggi pada pasien syok hipovolemik adalah...', difficulty: 'sulit', topic: 'Kegawatdarurat', weight: 2, is_active: true, explanation: 'Resusitasi cairan dan penghentian sumber kehilangan.', options: [ {id:'q4a',label:'A',text:'Resusitasi cairan & atasi sumber kebocoran',is_correct:true},{id:'q4b',label:'B',text:'Pemberian antibiotik profilaksis',is_correct:false},{id:'q4c',label:'C',text:'Konsultasi gizi',is_correct:false},{id:'q4d',label:'D',text:'Tindakan dokumentasi keperawatan',is_correct:false} ] },
    { id: 'q-5', bank_id: 'b-demo-2', question_text: 'Komunikasi SBAR dalam serah terima pasien berarti...', difficulty: 'sedang', topic: 'Komunikasi', weight: 1, is_active: true, explanation: 'Situation, Background, Assessment, Recommendation.', options: [ {id:'q5a',label:'A',text:'Situation, Background, Assessment, Recommendation',is_correct:true},{id:'q5b',label:'B',text:'Status, Biaya, Antrian, Rujukan',is_correct:false},{id:'q5c',label:'C',text:'Sopan, Baik, Akurat, Ramah',is_correct:false},{id:'q5d',label:'D',text:'System, Basis, Audit, Report',is_correct:false} ] },
    { id: 'q-6', bank_id: 'b-demo-2', question_text: 'Etika profesi menuntut perawat menjaga kerahasiaan informasi pasien kecuali...', difficulty: 'sedang', topic: 'Etika', weight: 1, is_active: true, explanation: 'Boleh dibagikan untuk kepentingan terapi dengan pihak berkepentingan langsung.', options: [ {id:'q6a',label:'A',text:'Untuk kepentingan asuhan oleh tim pemberi layanan',is_correct:true},{id:'q6b',label:'B',text:'Jika ditanya oleh media',is_correct:false},{id:'q6c',label:'C',text:'Jika diminta keluarga jauh',is_correct:false},{id:'q6d',label:'D',text:'Untuk konten media sosial edukasi',is_correct:false} ] },
    { id: 'q-7', bank_id: 'b-demo-1', question_text: 'Tanda hipoglikemia pada pasien diabetes adalah...', difficulty: 'sedang', topic: 'Metabolik', weight: 1, is_active: true, explanation: 'Diaphoresis, tremor, gelisah, hipoglikemia klasik.', options: [ {id:'q7a',label:'A',text:'Keringat dingin, tremor, gelisah',is_correct:true},{id:'q7b',label:'B',text:'Napas buah, poliuria, polidipsia',is_correct:false},{id:'q7c',label:'C',text:'Edema tungkai, hipertensi',is_correct:false},{id:'q7d',label:'D',text:'Pucat konjungtiva, disfagia',is_correct:false} ] },
    { id: 'q-8', bank_id: 'b-demo-2', question_text: 'Langkah benar penyimpanan vaksin di puskesmas adalah...', difficulty: 'sedang', topic: 'Imunisasi', weight: 1, is_active: true, explanation: 'Cold chain 2-8°C, tidak menyentuh dinding/es.', options: [ {id:'q8a',label:'A',text:'Suhu 2–8°C dan tidak menyentuh dinding freezer',is_correct:true},{id:'q8b',label:'B',text:'Di freezer -20°C bersama sampel',is_correct:false},{id:'q8c',label:'C',text:'Pada suhu ruang terlindung cahaya',is_correct:false},{id:'q8d',label:'D',text:'Dalam termos tanpa pemantauan suhu',is_correct:false} ] },
    { id: 'q-9', bank_id: 'b-demo-1', question_text: 'Tindakan pencegahan dekubitus pada pasien imobilisasi adalah...', difficulty: 'sedang', topic: 'Fundamental', weight: 1, is_active: true, explanation: 'Reposisi tiap 2 jam, perawatan kulit, alas tidur tekanan.', options: [ {id:'q9a',label:'A',text:'Reposisi setiap 2 jam & perawatan kulit',is_correct:true},{id:'q9b',label:'B',text:'Membiarkan posisi nyaman tanpa reposisi',is_correct:false},{id:'q9c',label:'C',text:'Menggosok area kemerahan sekuat mungkin',is_correct:false},{id:'q9d',label:'D',text:'Membalurkan alkohol 70% pada kulit kering',is_correct:false} ] },
    { id: 'q-10', bank_id: 'b-demo-2', question_text: 'Penyuluhan kesehatan efektif dimulai dari...', difficulty: 'mudah', topic: 'Promkes', weight: 1, is_active: true, explanation: 'Assessment kebutuhan sasaran.', options: [ {id:'q10a',label:'A',text:'Penilaian kebutuhan sasaran',is_correct:true},{id:'q10b',label:'B',text:'Pembagian leaflet sebanyak-banyaknya',is_correct:false},{id:'q10c',label:'C',text:'Ceramah berjam-jam',is_correct:false},{id:'q10d',label:'D',text:'Pengiriman pesan berantai',is_correct:false} ] },
  ],
  sessions: [
    { id: 's-demo-1', period_id: 'p-demo-1', unit_id: 'u-demo-1', vacancy_id: 'v-demo-1', title: 'CBT Perawat Pelaksana Gel. I', start_at: '2026-12-15T01:00:00Z', end_at: '2026-12-15T10:00:00Z', duration_minutes: 90, question_count: 8, bank_ids: ['b-demo-1','b-demo-2'], token: 'DEMO2026', shuffle_questions: true, shuffle_answers: true, passing_grade: 60, status: 'aktif', is_published: true },
  ],
  schedules: [
    { id: 'sc-demo-1', period_id: 'p-demo-1', stage: 'administrasi', unit_id: null, vacancy_id: null, title: 'Verifikasi Berkas Gel. I', location: 'Daring (dalam sistem SIREK)', start_at: '2026-12-10T00:00:00Z', end_at: '2026-12-14T23:59:00Z', is_published: true },
    { id: 'sc-demo-2', period_id: 'p-demo-1', stage: 'cbt', unit_id: 'u-demo-1', vacancy_id: 'v-demo-1', title: 'Uji Kompetensi CBT Perawat', location: 'Lab Komputer Dinas Kesehatan', start_at: '2026-12-15T01:00:00Z', end_at: '2026-12-15T10:00:00Z', is_published: true },
    { id: 'sc-demo-3', period_id: 'p-demo-1', stage: 'skill', unit_id: 'u-demo-1', vacancy_id: null, title: 'Tes Skill Praktik Klinis', location: 'Ruang Simulasi Puskesmas Sejahtera A', start_at: '2026-12-18T01:00:00Z', end_at: '2026-12-18T06:00:00Z', is_published: true },
    { id: 'sc-demo-4', period_id: 'p-demo-1', stage: 'wawancara', unit_id: null, vacancy_id: null, title: 'Wawancara Seleksi', location: 'Ruang Rapat Dinas Kesehatan', start_at: '2026-12-21T01:00:00Z', end_at: '2026-12-21T06:00:00Z', is_published: true },
    { id: 'sc-demo-5', period_id: 'p-demo-1', stage: 'kesehatan', unit_id: null, vacancy_id: null, title: 'Pemeriksaan Kesehatan', location: 'Puskesmas Sejahtera A', start_at: '2026-12-23T01:00:00Z', end_at: '2026-12-23T05:00:00Z', is_published: true },
  ],
  instruments: [
    { id: 'si-demo-1', name: 'Instrumen Asuhan Keperawatan Dasar', profession_id: 'pr-perawat', is_active: true, indicators: [ {desc:'Persiapan alat dan bahan', max_score:20}, {desc:'Ketepatan prosedur', max_score:50}, {desc:'Keselamatan pasien', max_score:30} ] },
  ],
  announcements: [
    { id: 'an-demo-1', period_id: 'p-demo-1', title: 'Pendaftaran Rekrutmen Gel. I Dibuka', body: 'Pendaftaran rekrutmen tenaga kesehatan gelombang I tahun 2026 dibuka mulai 1 Desember 2026 melalui platform SIREK. Pastikan seluruh dokumen dipersiapkan sebelum periode ditutup.', is_published: true, show_public: true, published_at: '2026-12-01T03:00:00Z' },
    { id: 'an-demo-2', period_id: 'p-demo-1', title: 'Jadwal CBT Perawat Pelaksana', body: 'Uji kompetensi CBT formasi Perawat Pelaksana dilaksanakan pada 15 Desember 2026 di Lab Komputer Dinas Kesehatan. Token ujian diberikan kepada peserta yang dinyatakan MS administrasi.', is_published: true, show_public: true, published_at: '2026-12-05T03:00:00Z' },
  ],
  settings: {
    platform: { name: 'SIREK', long_name: 'Sistem Rekrutmen Kesehatan', org: 'Dinas Kesehatan Kabupaten Kutai Kartanegara' },
    cbt: { autosave_interval_s: 20 },
    documents: { default_max_size_mb: 5 },
  },
  weights: { 'p-demo-1': { period_id: 'p-demo-1', cbt_weight: 40, skill_weight: 35, interview_weight: 25, admin_required: true, medical_required: true, passing_grade: 60, tie_break_rule: 'cbt_then_age' } },

  // Akun demo (masuk lewat tombol di halaman login saat mode demo)
  demoAccounts: {
    applicant: { email: 'pelamar.demo@sirek.local', name: 'Dewi Pelamar (Demo)', applicantId: 'ap-demo-1' },
    recruiter: { email: 'verifikator.demo@sirek.local', name: 'Verifikator Unit A (Demo)' },
    admin:     { email: 'superadmin.demo@sirek.local', name: 'Superadmin (Demo)' },
  },

  // Pelamar & lamaran contoh untuk dashboard rekrutmen/admin (DEMO — bukan data nyata)
  applicants: [
    { id: 'ap-demo-1', user_id: 'user-demo-ap1', nik: '6402010101800001', full_name: 'Dewi Ananda', birth_place: 'Tenggarong', birth_date: '1996-03-14', gender: 'P', address: 'Jl. Kutai No. 5, Tenggarong', phone: '081234567890', email: 'pelamar.demo@sirek.local' },
    { id: 'ap-demo-2', user_id: 'user-demo-ap2', nik: '6402010101850002', full_name: 'Rahmat Hidayat', birth_place: 'Samarinda', birth_date: '1991-07-02', gender: 'L', address: 'Jl. Proklamasi No. 8', phone: '081234567891', email: 'rahmat.demo@sirek.local' },
    { id: 'ap-demo-3', user_id: 'user-demo-ap3', nik: '6402010101900003', full_name: 'Siti Aminah', birth_place: 'Muara Jawa', birth_date: '1998-11-21', gender: 'P', address: 'Jl. Kapten Piere Tendean No. 3', phone: '081234567892', email: 'siti.demo@sirek.local' },
    { id: 'ap-demo-4', user_id: 'user-demo-ap4', nik: '6402010101880004', full_name: 'Bagus Prakoso', birth_place: 'Loa Janan', birth_date: '1994-01-30', gender: 'L', address: 'Jl. Ahmad Yani No. 12', phone: '081234567893', email: 'bagus.demo@sirek.local' },
  ],
  educations: [
    { id: 'ed-1', applicant_id: 'ap-demo-1', level: 'd3', institution: 'Poltekkes Kemenkes Samarinda', major: 'Keperawatan', start_year: 2015, end_year: 2018, gpa: 3.55 },
    { id: 'ed-2', applicant_id: 'ap-demo-2', level: 's1', institution: 'Universitas Mulawarman', major: 'Keperawatan', start_year: 2013, end_year: 2017, gpa: 3.40 },
    { id: 'ed-3', applicant_id: 'ap-demo-3', level: 'd3', institution: 'Poltekkes Kemenkes Pontianak', major: 'Kebidanan', start_year: 2017, end_year: 2020, gpa: 3.60 },
    { id: 'ed-4', applicant_id: 'ap-demo-4', level: 's1', institution: 'Universitas Lambung Mangkurat', major: 'Kesehatan Lingkungan', start_year: 2014, end_year: 2018, gpa: 3.35 },
  ],
  experiences: [
    { id: 'ex-1', applicant_id: 'ap-demo-1', employer: 'RSUD Tenggarong', position: 'Perawat Ruangan', start_date: '2020-01-01', end_date: null },
    { id: 'ex-2', applicant_id: 'ap-demo-2', employer: 'Puskesmas Muara Jawa', position: 'Perawat BP', start_date: '2019-02-01', end_date: '2023-06-30' },
  ],
  certifications: [
    { id: 'ct-1', applicant_id: 'ap-demo-1', kind: 'str', number: 'STR-1234-5678', issuer: 'DPMPTAP Kaltim', issued_date: '2023-01-10', expires_date: '2028-01-10' },
    { id: 'ct-2', applicant_id: 'ap-demo-2', kind: 'str', number: 'STR-8765-4321', issuer: 'DPMPTAP Kaltim', issued_date: '2022-05-15', expires_date: '2027-05-15' },
  ],
  applications: [
    { id: 'app-demo-1', applicant_id: 'ap-demo-1', applicant_user_id: 'user-demo-ap1', vacancy_id: 'v-demo-1', period_id: 'p-demo-1', status: 'verifikasi_ms', submitted_at: '2026-12-03T02:10:00Z' },
    { id: 'app-demo-2', applicant_id: 'ap-demo-2', applicant_user_id: 'user-demo-ap2', vacancy_id: 'v-demo-1', period_id: 'p-demo-1', status: 'submitted', submitted_at: '2026-12-04T06:40:00Z' },
    { id: 'app-demo-3', applicant_id: 'ap-demo-3', applicant_user_id: 'user-demo-ap3', vacancy_id: 'v-demo-2', period_id: 'p-demo-1', status: 'submitted', submitted_at: '2026-12-05T01:00:00Z' },
    { id: 'app-demo-4', applicant_id: 'ap-demo-4', applicant_user_id: 'user-demo-ap4', vacancy_id: 'v-demo-3', period_id: 'p-demo-1', status: 'submitted', submitted_at: '2026-12-06T03:30:00Z' },
  ],
  application_documents: [
    { id: 'doc-1', application_id: 'app-demo-1', document_type_id: 'dt-ktp', file_name: 'ktp-dewi.pdf', mime_type: 'application/pdf', size_bytes: 210000, status: 'valid', notes: '' },
    { id: 'doc-2', application_id: 'app-demo-1', document_type_id: 'dt-ijazah', file_name: 'ijazah-d3.pdf', mime_type: 'application/pdf', size_bytes: 456000, status: 'valid', notes: '' },
    { id: 'doc-3', application_id: 'app-demo-2', document_type_id: 'dt-ktp', file_name: 'ktp-rahmat.pdf', mime_type: 'application/pdf', size_bytes: 198000, status: 'menunggu', notes: '' },
    { id: 'doc-4', application_id: 'app-demo-3', document_type_id: 'dt-ijazah', file_name: 'ijazah-d3-siti.pdf', mime_type: 'application/pdf', size_bytes: 512000, status: 'menunggu', notes: '' },
  ],
  verification_results: [
    { id: 'vf-1', application_id: 'app-demo-1', verifier_id: 'user-demo-rec1', status: 'ms', checklist: {}, notes: 'Berkas lengkap dan sesuai syarat.', decided_at: '2026-12-11T02:00:00Z', locked: false },
    { id: 'vf-2', application_id: 'app-demo-2', verifier_id: null, status: 'menunggu', checklist: {}, notes: '', decided_at: null, locked: false },
    { id: 'vf-3', application_id: 'app-demo-3', verifier_id: null, status: 'menunggu', checklist: {}, notes: '', decided_at: null, locked: false },
    { id: 'vf-4', application_id: 'app-demo-4', verifier_id: null, status: 'menunggu', checklist: {}, notes: '', decided_at: null, locked: false },
  ],
  notifications: [],
  activity_logs: [], audit_logs: [], appeals: [], ba: [], skill_scores: [], interview_scores: [], medical_results: [],
  rankings: [], decisions: [],
};
