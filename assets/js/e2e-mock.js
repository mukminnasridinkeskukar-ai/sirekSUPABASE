// ============================================================
// SIREK v2 — e2e-mock.js: HARNESS PENGUJIAN SAJA.
// INERT di produksi: hanya aktif bila URL memuat ?e2e=1 (dan dipanggil
// oleh supabase.js). Bukan sumber data aplikasi, bukan mode demo,
// tidak pernah menyentuh Supabase produksi. Dipakai oleh
// tests/ui untuk menguji antarmuka tanpa kredensial instansi.
// Implementasi meniru perilaku server (RLS disimulasikan minimal,
// logika CBT meniru fungsi di database/schema.sql).
// ============================================================
(function () {
  if (!window.location.search.includes('e2e=1')) return; // produksi: tidak melakukan apa pun

  // Runner opsional (?e2e=1&run=1): jalankan skrip uji E2E di main world —
  // hasil ditulis ke localStorage('sirek-e2e-log') untuk asersi lintas tab.
  if (window.location.search.includes('show=1')) {
    window.addEventListener('load', () => {
      const el = document.getElementById('app');
      if (el) el.innerHTML = '<div class="card"><h2>Log E2E</h2><pre>' +
        (localStorage.getItem('sirek-e2e-log') || '(kosong)') + '</pre></div>';
    });
  }
  if (window.location.search.includes('run=1')) {
    window.addEventListener('load', () => {
      fetch('/tests/ui/e2e-v2.js?v=2')
        .then(t => t.text())
        .then(code => { try { (0, eval)(code); } catch (e) { localStorage.setItem('sirek-e2e-log', 'LOADER-ERR: ' + e.message); } })
        .catch(e => localStorage.setItem('sirek-e2e-log', 'LOADER-FETCH: ' + e.message));
    });
  }

  const FIXTURE = {
    roles: [
      { id: 1, key: 'applicant', label: 'Pelamar' },
      { id: 2, key: 'recruiter', label: 'Tim Rekrutmen' },
      { id: 3, key: 'superadmin', label: 'Superadmin' },
    ],
    users: [
      { id: 'u-ap', full_name: 'Dewi Ananda (Fixture Uji)', email: 'pelamar.demo@sirek.local', phone: '081200000001', is_active: true },
      { id: 'u-rec', full_name: 'Verifikator A (Fixture Uji)', email: 'verifikator.demo@sirek.local', phone: '081200000002', is_active: true },
      { id: 'u-adm', full_name: 'Superadmin (Fixture Uji)', email: 'superadmin.demo@sirek.local', phone: '081200000003', is_active: true },
    ],
    user_roles: [
      { id: 'ur-1', user_id: 'u-ap', role_id: 1 },
      { id: 'ur-2', user_id: 'u-rec', role_id: 2 },
      { id: 'ur-3', user_id: 'u-adm', role_id: 3 },
    ],
    recruitment_periods: [
      { id: 'p-1', name: 'Rekrutmen Tenaga Kesehatan Gelombang I', year: 2026, open_at: '2026-12-01T00:00:00Z', close_at: '2026-12-31T23:59:59Z', status: 'dibuka', description: 'Periode fixture uji', is_public: true, created_at: '2026-11-01T00:00:00Z' },
      { id: 'p-2', name: 'Rekrutmen Gelombang II', year: 2027, open_at: '2027-01-10T00:00:00Z', close_at: '2027-02-10T23:59:59Z', status: 'segera_dibuka', is_public: true, created_at: '2026-11-20T00:00:00Z' },
    ],
    healthcare_units: [
      { id: 'u1', name: 'Puskesmas Sejahtera A', code: 'PUSK-A', type: 'puskesmas', is_active: true },
      { id: 'u2', name: 'Puskesmas Sejahtera B', code: 'PUSK-B', type: 'puskesmas', is_active: true },
      { id: 'u3', name: 'Dinas Kesehatan Kutai Kartanegara', code: 'DINKES', type: 'dinas', is_active: true },
    ],
    healthcare_professions: [
      { id: 'pr1', name: 'Perawat', code: 'perawat', requires_str: true, is_active: true },
      { id: 'pr2', name: 'Bidan', code: 'bidan', requires_str: true, is_active: true },
      { id: 'pr3', name: 'Sanitarian', code: 'sanitarian', requires_str: false, is_active: true },
      { id: 'pr4', name: 'Ahli Gizi', code: 'ahli_gizi', requires_str: false, is_active: true },
    ],
    job_vacancies: [
      { id: 'v1', period_id: 'p-1', unit_id: 'u1', profession_id: 'pr1', formation_name: 'Perawat Pelaksana', quota: 3, reserve_quota: 1, qualification: 'D3/S1 Keperawatan, STR aktif', job_desc: 'Asuhan keperawatan', status: 'aktif' },
      { id: 'v2', period_id: 'p-1', unit_id: 'u2', profession_id: 'pr2', formation_name: 'Bidan Pelaksana', quota: 2, reserve_quota: 0, qualification: 'D3/S1 Kebidanan', job_desc: 'Asuhan kebidanan', status: 'aktif' },
      { id: 'v3', period_id: 'p-1', unit_id: 'u3', profession_id: 'pr3', formation_name: 'Sanitarian Pelaksana', quota: 1, reserve_quota: 0, qualification: 'S1 Kesehatan Lingkungan', job_desc: 'Sanitasi', status: 'aktif' },
    ],
    vacancy_requirements: [
      { id: 'vr1', vacancy_id: 'v1', requirement_type: 'pendidikan', description: 'Minimal D3 Keperawatan', is_mandatory: true },
      { id: 'vr2', vacancy_id: 'v1', requirement_type: 'str', description: 'STR aktif', is_mandatory: true },
    ],
    document_types: [
      { id: 'dt-ktp', code: 'ktp', name: 'KTP', max_size_mb: 5, is_mandatory_default: true, allowed_mime: ['application/pdf', 'image/jpeg', 'image/png'], is_active: true },
      { id: 'dt-ijazah', code: 'ijazah', name: 'Ijazah', max_size_mb: 5, is_mandatory_default: true, allowed_mime: ['application/pdf', 'image/jpeg', 'image/png'], is_active: true },
      { id: 'dt-str', code: 'str', name: 'STR', max_size_mb: 5, allowed_mime: ['application/pdf', 'image/jpeg', 'image/png'], is_active: true },
      { id: 'dt-sl', code: 'surat_lamaran', name: 'Surat Lamaran', max_size_mb: 5, is_mandatory_default: true, allowed_mime: ['application/pdf'], is_active: true },
      { id: 'dt-cv', code: 'cv', name: 'Curriculum Vitae', max_size_mb: 5, is_mandatory_default: true, allowed_mime: ['application/pdf'], is_active: true },
      { id: 'dt-foto', code: 'pas_foto', name: 'Pas Foto', max_size_mb: 3, is_mandatory_default: true, allowed_mime: ['image/jpeg', 'image/png'], is_active: true },
      { id: 'dt-transkrip', code: 'transkrip', name: 'Transkrip Nilai', max_size_mb: 5, allowed_mime: ['application/pdf'], is_active: true },
      { id: 'dt-sk', code: 'sertifikat_kompetensi', name: 'Sertifikat Kompetensi', max_size_mb: 5, allowed_mime: ['application/pdf'], is_active: true },
    ],
    applicants: [
      { id: 'ap-1', user_id: 'u-ap', nik: '6402010101800001', full_name: 'Dewi Ananda (Fixture Uji)', birth_place: 'Tenggarong', birth_date: '1996-03-14', gender: 'P', address: 'Jl. Kutai No. 5', phone: '081200000001' },
    ],
    applicant_educations: [
      { id: 'ed1', applicant_id: 'ap-1', level: 'd3', institution: 'Poltekkes Kemenkes', major: 'Keperawatan', start_year: 2015, end_year: 2018, gpa: 3.55 },
    ],
    applicant_experiences: [
      { id: 'ex1', applicant_id: 'ap-1', employer: 'RSUD Tenggarong', position: 'Perawat Ruangan', start_date: '2020-01-01' },
    ],
    applicant_certifications: [
      { id: 'ct1', applicant_id: 'ap-1', kind: 'str', number: 'STR-123456', issuer: 'DPMPTAP', issued_date: '2023-01-10', expires_date: '2028-01-10' },
    ],
    applications: [
      { id: 'app-1', applicant_id: 'ap-1', applicant_user_id: 'u-ap', vacancy_id: 'v1', period_id: 'p-1', status: 'submitted', submitted_at: '2026-12-03T02:10:00Z', created_at: '2026-12-02T00:00:00Z' },
    ],
    application_documents: [
      { id: 'doc-1', application_id: 'app-1', document_type_id: 'dt-ktp', applicant_user_id: 'u-ap', object_key: 'fixture://doc-1', file_name: 'ktp.pdf', mime_type: 'application/pdf', size_bytes: 210000, status: 'menunggu', version: 1, created_at: '2026-12-03T01:00:00Z' },
    ],
    verification_results: [
      { id: 'vf-1', application_id: 'app-1', verifier_id: null, status: 'menunggu', checklist: {}, notes: '', locked: false },
    ],
    verification_logs: [],
    selection_stages: [
      { id: 1, code: 'administrasi', name: 'Seleksi Administrasi', order_no: 1 },
      { id: 2, code: 'cbt', name: 'Uji Kompetensi (CBT)', order_no: 2 },
      { id: 3, code: 'skill', name: 'Tes Skill', order_no: 3 },
      { id: 4, code: 'wawancara', name: 'Wawancara', order_no: 4 },
      { id: 5, code: 'kesehatan', name: 'Tes Kesehatan', order_no: 5 },
    ],
    selection_schedules: [
      { id: 'sc1', period_id: 'p-1', stage_id: 2, unit_id: 'u1', title: 'CBT Perawat Pelaksana', location: 'Lab Komputer', start_at: '2026-12-15T01:00:00Z', end_at: '2026-12-15T10:00:00Z', is_published: true },
    ],
    selection_participants: [],
    cbt_question_banks: [
      { id: 'b1', name: 'Bank Soal Kompetensi Perawat', period_id: 'p-1', profession_id: 'pr1', category: 'teknis', is_active: true },
      { id: 'b2', name: 'Bank Soal Kompetensi Umum', period_id: 'p-1', profession_id: null, category: 'umum', is_active: true },
    ],
    cbt_questions: [
      { id: 'q1', bank_id: 'b1', question_text: 'Tindakan pertama saat pasien tidak sadar adalah...', difficulty: 'sedang', topic: 'Kegawatdarurat', weight: 1, is_active: true },
      { id: 'q2', bank_id: 'b1', question_text: 'Prinsip 5 benar pemberian obat mencakup...', difficulty: 'mudah', topic: 'Farmakologi', weight: 1, is_active: true },
      { id: 'q3', bank_id: 'b1', question_text: 'Momen mencuci tangan klinis yang benar...', difficulty: 'mudah', topic: 'Komitmen KI', weight: 1, is_active: true },
      { id: 'q4', bank_id: 'b2', question_text: 'SBAR merupakan singkatan dari...', difficulty: 'sedang', topic: 'Komunikasi', weight: 1, is_active: true },
      { id: 'q5', bank_id: 'b2', question_text: 'Penyimpanan vaksin yang benar...', difficulty: 'sedang', topic: 'Imunisasi', weight: 1, is_active: true },
      { id: 'q6', bank_id: 'b1', question_text: 'Tanda hipoglikemia...', difficulty: 'sedang', topic: 'Metabolik', weight: 1, is_active: true },
      { id: 'q7', bank_id: 'b2', question_text: 'Pencegahan dekubitus...', difficulty: 'sedang', topic: 'Fundamental', weight: 1, is_active: true },
      { id: 'q8', bank_id: 'b1', question_text: 'Prioritas pada syok hipovolemik...', difficulty: 'sulit', topic: 'Kegawatdarurat', weight: 2, is_active: true },
    ],
    cbt_options: [
      { id: 'q1a', question_id: 'q1', option_label: 'A', option_text: 'Cek respons & panggil bantuan', is_correct: true },
      { id: 'q1b', question_id: 'q1', option_label: 'B', option_text: 'Langsung CPR tanpa penilaian', is_correct: false },
      { id: 'q2a', question_id: 'q2', option_label: 'A', option_text: 'Pasien, obat, dosis, rute, waktu', is_correct: true },
      { id: 'q2b', question_id: 'q2', option_label: 'B', option_text: 'Pasien, dokter, apotek, biaya', is_correct: false },
      { id: 'q3a', question_id: 'q3', option_label: 'A', option_text: 'Sebelum & sesudah kontak pasien', is_correct: true },
      { id: 'q3b', question_id: 'q3', option_label: 'B', option_text: 'Sekali di awal shift', is_correct: false },
      { id: 'q4a', question_id: 'q4', option_label: 'A', option_text: 'Situation, Background, Assessment, Recommendation', is_correct: true },
      { id: 'q4b', question_id: 'q4', option_label: 'B', option_text: 'Status, Biaya, Antrian, Rujukan', is_correct: false },
      { id: 'q5a', question_id: 'q5', option_label: 'A', option_text: 'Suhu 2–8°C, tidak menyentuh dinding', is_correct: true },
      { id: 'q5b', question_id: 'q5', option_label: 'B', option_text: 'Freezer -20°C', is_correct: false },
      { id: 'q6a', question_id: 'q6', option_label: 'A', option_text: 'Keringat dingin, tremor, gelisah', is_correct: true },
      { id: 'q6b', question_id: 'q6', option_label: 'B', option_text: 'Poliuria, polidipsia', is_correct: false },
      { id: 'q7a', question_id: 'q7', option_label: 'A', option_text: 'Reposisi tiap 2 jam', is_correct: true },
      { id: 'q7b', question_id: 'q7', option_label: 'B', option_text: 'Membiarkan posisi nyaman', is_correct: false },
      { id: 'q8a', question_id: 'q8', option_label: 'A', option_text: 'Resusitasi cairan & atasi sumber', is_correct: true },
      { id: 'q8b', question_id: 'q8', option_label: 'B', option_text: 'Antibiotik profilaksis', is_correct: false },
    ],
    cbt_exam_sessions: [
      { id: 's1', period_id: 'p-1', unit_id: 'u1', vacancy_id: 'v1', title: 'CBT Perawat Pelaksana Gel. I', start_at: '2026-12-15T01:00:00Z', end_at: '2026-12-15T10:00:00Z', duration_minutes: 90, question_count: 8, bank_ids: ['b1', 'b2'], token: 'UJI2026', shuffle_questions: true, shuffle_answers: true, passing_grade: 60, status: 'aktif', is_published: true },
    ],
    cbt_attempts: [], cbt_answers: [], cbt_results: [],
    skill_instruments: [
      { id: 'si1', name: 'Instrumen Asuhan Keperawatan Dasar', profession_id: 'pr1', is_active: true, indicators: [{ desc: 'Persiapan alat', max_score: 20 }, { desc: 'Ketepatan prosedur', max_score: 50 }, { desc: 'Keselamatan pasien', max_score: 30 }] },
    ],
    skill_assessments: [], skill_scores: [],
    interview_assessments: [], interview_scores: [], interview_questions: [],
    medical_examinations: [], medical_results: [],
    assessment_weights: [{ id: 'w1', period_id: 'p-1', cbt_weight: 40, skill_weight: 35, interview_weight: 25, admin_required: true, medical_required: true, passing_grade: 60, tie_break_rule: 'cbt_then_age' }],
    final_rankings: [], final_decisions: [],
    selection_appeals: [], berita_acara: [],
    announcements: [
      { id: 'an1', period_id: 'p-1', title: 'Pendaftaran Gel. I Dibuka (Fixture)', body: 'Ini pengumuman fixture uji.', is_published: true, show_public: true, published_at: '2026-12-01T03:00:00Z' },
    ],
    notifications: [], activity_logs: [], audit_logs: [],
    recruiter_assignments: [
      { id: 'ra1', user_id: 'u-rec', period_id: 'p-1', unit_id: 'u1', stage_scope: 'semua' },
    ],
    system_settings: [{ key: 'platform', value: { name: 'SIREK', org: 'Dinas Kesehatan Kabupaten Kutai Kartanegara' }, is_public: true }],
  };

  // ---- resolusi embed select ala PostgREST (many-to-one & one-to-many, 2 level) ----
  const M2O = {
    applications: { applicants: ['applicant_id', 'applicants'], job_vacancies: ['vacancy_id', 'job_vacancies'], recruitment_periods: ['period_id', 'recruitment_periods'] },
    job_vacancies: { healthcare_units: ['unit_id', 'healthcare_units'], healthcare_professions: ['profession_id', 'healthcare_professions'] },
    application_documents: { document_types: ['document_type_id', 'document_types'] },
    selection_schedules: { selection_stages: ['stage_id', 'selection_stages'], healthcare_units: ['unit_id', 'healthcare_units'] },
    selection_participants: { selection_stages: ['stage_id', 'selection_stages'], selection_schedules: ['schedule_id', 'selection_schedules'], applications: ['application_id', 'applications'] },
    medical_results: { medical_examinations: ['examination_id', 'medical_examinations'], applications: ['application_id', 'applications'] },
    user_roles: { roles: ['role_id', 'roles'] },
    final_rankings: { applications: ['application_id', 'applications'] },
    final_decisions: { applications: ['application_id', 'applications'] },
    selection_appeals: { applications: ['application_id', 'applications'] },
    cbt_results: { applications: ['application_id', 'applications'] },
  };
  const O2M = {
    applications: { verification_results: ['verification_results', 'application_id'], selection_participants: ['selection_participants', 'application_id'] },
    profiles: { user_roles: ['user_roles', 'user_id'] },
    cbt_questions: { cbt_options: ['cbt_options', 'question_id'] },
    cbt_question_banks: { cbt_questions: ['cbt_questions', 'bank_id'] },
  };

  function parseSelect(sel) {
    const tokens = [];
    let i = 0;
    const skipWs = () => { while (i < sel.length && /\s/.test(sel[i])) i++; };
    function parseToken() {
      skipWs();
      if (sel[i] === '*') { i++; return { name: '*', nested: [] }; } // kolom mentah
      let name = '';
      while (i < sel.length && /[a-z_0-9]/i.test(sel[i])) { name += sel[i]; i++; }
      if (!name && i < sel.length && sel[i] !== ',' && sel[i] !== ')') { i++; return { name: '?', nested: [] }; } // pengaman: selalu maju
      const tok = { name, nested: [] };
      skipWs();
      if (sel[i] === '(') {
        i++;
        while (i < sel.length) {
          skipWs();
          if (sel[i] === ')') { i++; break; }
          if (sel[i] === ',') { i++; continue; }
          tok.nested.push(parseToken());
        }
      }
      skipWs();
      if (sel[i] === ',') i++;
      return tok;
    }
    while (i < sel.length) {
      skipWs();
      if (i >= sel.length) break;
      tokens.push(parseToken());
    }
    return tokens;
  }

  function resolveRow(table, row, tokens) {
    const out = { ...row };
    (tokens || []).forEach(tok => {
      const m2o = (M2O[table] || {})[tok.name];
      const o2m = (O2M[table] || {})[tok.name];
      if (m2o) {
        const [fk, ptable] = m2o;
        const parent = (FIXTURE[ptable] || []).find(p => p.id === row[fk]);
        out[tok.name] = parent ? resolveRow(ptable, parent, tok.nested) : null;
      } else if (o2m) {
        const [ctable, cfk] = o2m;
        out[tok.name] = (FIXTURE[ctable] || []).filter(c => c[cfk] === row.id)
          .map(c => resolveRow(ctable, c, tok.nested));
      } else {
        out[tok.name] = row[tok.name];
      }
    });
    return out;
  }

  // ---- backend mock dengan antarmuka sama dengan SupabaseBackend ----
  class E2EMockBackend {
    constructor() {
      this.ctx = null;
      this.files = {};
      this.nextId = 1000;
    }
    id() { return 'e2e-' + (++this.nextId); }
    now() { return new Date().toISOString(); }

    async signUp() { throw new Error('Pendaftaran akun hanya tersedia pada lingkungan produksi.'); }
    async signIn(email, password) {
      try {
      const acc = { 'pelamar.demo@sirek.local': 'u-ap', 'verifikator.demo@sirek.local': 'u-rec', 'superadmin.demo@sirek.local': 'u-adm' };
      const uid = acc[email];
      if (!uid || password !== 'demo') throw new Error('Email atau kata sandi salah.');
      const user = FIXTURE.users.find(u => u.id === uid);
      const roleIds = FIXTURE.user_roles.filter(ur => ur.user_id === uid).map(ur => ur.role_id);
      const roles = FIXTURE.roles.filter(r => roleIds.includes(r.id)).map(r => r.key);
      this.ctx = { uid, email, profile: user, roles, applicantId: uid === 'u-ap' ? 'ap-1' : null };
      (window.BT||(()=>{}))('mock:signin-ok');
      return { fixture: true };
      } catch (e) { (window.BT||(()=>{}))('mock:signin-ERR:'+e.message); throw e; }
    }
    async signOut() { this.ctx = null; }
    async resetPassword() { throw new Error('Reset kata sandi hanya tersedia pada lingkungan produksi.'); }
    async loadContext() { return this.ctx; }

    async list(table, { eq = {}, order, limit, offset = 0, select = '*' } = {}) {
      fetch('/e2e-log2', { method: 'POST', body: 'LIST:' + table + ' :: ' + String(select).slice(0, 60) }).catch(() => {});
      let rows = (FIXTURE[table] || []).filter(r =>
        Object.entries(eq).every(([k, v]) => v === undefined || v === null || v === '' || r[k] === v));
      if (order) {
        const { col, asc = true } = order;
        rows = rows.slice().sort((a, b) => (a[col] > b[col] ? (asc ? 1 : -1) : a[col] < b[col] ? (asc ? -1 : 1) : 0));
      }
      const count = rows.length;
      if (limit !== undefined) rows = rows.slice(offset, offset + limit);
      const tokens = select && select !== '*' ? parseSelect(select) : null;
      if (tokens) rows = rows.map(r => resolveRow(table, r, tokens));
      fetch('/e2e-log2', { method: 'POST', body: 'LIST-DONE:' + table }).catch(() => {});
      return { rows: JSON.parse(JSON.stringify(rows)), count };
    }
    async insert(table, row) {
      const r = { id: this.id(), created_at: this.now(), updated_at: this.now(), ...row };
      if (table === 'applications') {
        // tiruan fn_application_guard: periode diambil dari lowongan, status awal draft
        const v = FIXTURE.job_vacancies.find(x => x.id === r.vacancy_id);
        if (!v) throw new Error('Lowongan tidak ditemukan.');
        r.period_id = v.period_id;
        r.status = 'draft';
        r.submitted_at = null;
      }
      (FIXTURE[table] = FIXTURE[table] || []).push(r);
      this.writeAudit(table, 'INSERT', null, r);
      return JSON.parse(JSON.stringify(r));
    }
    async insertMany(table, rows) {
      const out = [];
      for (const r of rows) out.push(await this.insert(table, r));
      return out;
    }
    async update(table, id, patch) {
      const r = (FIXTURE[table] || []).find(x => x.id === id);
      if (!r) throw new Error('Data tidak ditemukan.');
      const before = { ...r };
      Object.assign(r, patch, { updated_at: this.now() });
      this.writeAudit(table, 'UPDATE', before, r);
      return JSON.parse(JSON.stringify(r));
    }
    async remove(table, id) {
      const idx = (FIXTURE[table] || []).findIndex(x => x.id === id);
      if (idx >= 0) {
        this.writeAudit(table, 'DELETE', FIXTURE[table][idx], null);
        FIXTURE[table].splice(idx, 1);
      }
      return true;
    }
    writeAudit(table, action, before, after) {
      FIXTURE.audit_logs.push({
        id: this.id(), user_id: this.ctx?.uid || null, action, entity: table,
        entity_id: (after || before || {}).id || null,
        before_data: before || null, after_data: after || null, created_at: this.now(),
      });
    }
    pushLog(action, entity, entityId, meta) {
      FIXTURE.activity_logs.push({ id: this.id(), user_id: this.ctx?.uid, role: this.ctx?.roles?.[0], action, entity, entity_id: entityId, meta: meta || {}, created_at: this.now() });
    }

    // ---- RPC meniru fungsi server (database/schema.sql) ----
    async rpc(fn, a = {}) {
      const F = FIXTURE;
      switch (fn) {
        case 'log_activity': this.pushLog(a.p_action, a.p_entity, a.p_entity_id, a.p_meta); return null;
        case 'start_cbt_attempt': return this.rpcStartCbt(a);
        case 'save_cbt_answer': return this.rpcSaveAnswer(a);
        case 'finish_cbt_attempt': return this.rpcFinish(a);
        case 'publish_cbt_results': {
          let n = 0;
          F.cbt_results.forEach(r => { if (!r.published_at) { r.published_at = this.now(); n++; } });
          return n;
        }
        default:
          throw new Error('Fungsi server tidak tersedia pada harness uji.');
      }
    }
    rpcStartCbt(a) {
      const F = FIXTURE;
      const s = F.cbt_exam_sessions.find(x => x.id === a.p_session_id);
      if (!s) throw new Error('Sesi ujian tidak ditemukan.');
      if (!['aktif', 'berlangsung'].includes(s.status) || !s.is_published) throw new Error('Sesi ujian tidak aktif.');
      if (String(a.p_token || '').toLowerCase() !== String(s.token).toLowerCase()) throw new Error('Token ujian tidak valid.');
      const app = F.applications.find(x => x.applicant_user_id === this.ctx.uid && x.period_id === s.period_id && ['verifikasi_ms', 'diproses'].includes(x.status) && (!s.vacancy_id || x.vacancy_id === s.vacancy_id));
      if (!app) throw new Error('Anda bukan peserta sesi ujian ini atau belum MS administrasi.');
      let at = F.cbt_attempts.find(x => x.session_id === s.id && x.application_id === app.id && x.status === 'berlangsung');
      if (!at) {
        if (F.cbt_attempts.some(x => x.session_id === s.id && x.application_id === app.id && ['selesai', 'timeout'].includes(x.status)))
          throw new Error('Anda telah menyelesaikan ujian ini.');
        const pool = F.cbt_questions.filter(q => s.bank_ids.includes(q.bank_id) && q.is_active);
        if (pool.length < s.question_count) throw new Error('Bank soal tidak mencukupi.');
        const picked = pool.slice().sort(() => Math.random() - .5).slice(0, s.question_count);
        at = { id: this.id(), session_id: s.id, application_id: app.id, applicant_user_id: this.ctx.uid, started_at: this.now(), status: 'berlangsung', question_ids: picked.map(q => q.id) };
        F.cbt_attempts.push(at);
      }
      if (Date.now() > new Date(new Date(at.started_at).getTime() + s.duration_minutes * 60000).getTime()) {
        this.grade(at); throw new Error('Waktu ujian telah berakhir. Jawaban Anda telah dinilai.');
      }
      return {
        attempt_id: at.id, started_at: at.started_at,
        deadline: new Date(new Date(at.started_at).getTime() + s.duration_minutes * 60000).toISOString(),
        title: s.title, duration_minutes: s.duration_minutes, shuffle_answers: s.shuffle_answers,
        questions: at.question_ids.map((qid, i) => {
          const q = F.cbt_questions.find(x => x.id === qid);
          return { order_no: i + 1, id: q.id, text: q.question_text, image_key: null,
            options: F.cbt_options.filter(o => o.question_id === q.id)
              .slice().sort(() => Math.random() - .5)
              .map(o => ({ id: o.id, label: o.option_label, text: o.option_text, image_key: null })) };
        }),
      };
    }
    rpcSaveAnswer(a) {
      const F = FIXTURE;
      const at = F.cbt_attempts.find(x => x.id === a.p_attempt_id);
      if (!at || at.applicant_user_id !== this.ctx.uid) throw new Error('Sesi ujian tidak valid.');
      if (at.status !== 'berlangsung') return { ok: false, finished: true, status: at.status };
      const s = F.cbt_exam_sessions.find(x => x.id === at.session_id);
      if (Date.now() > new Date(new Date(at.started_at).getTime() + s.duration_minutes * 60000).getTime()) {
        at.status = 'timeout'; this.grade(at);
        return { ok: false, finished: true, status: 'timeout' };
      }
      if (!at.question_ids.includes(a.p_question_id)) throw new Error('Soal tidak termasuk dalam sesi ujian ini.');
      const opt = a.p_option_id && F.cbt_options.find(o => o.id === a.p_option_id);
      if (a.p_option_id && (!opt || opt.question_id !== a.p_question_id)) throw new Error('Pilihan jawaban tidak valid untuk soal ini.');
      let ans = F.cbt_answers.find(x => x.attempt_id === at.id && x.question_id === a.p_question_id);
      if (ans) { ans.option_id = a.p_option_id; ans.is_flagged = !!a.p_flagged; }
      else F.cbt_answers.push({ id: this.id(), attempt_id: at.id, question_id: a.p_question_id, option_id: a.p_option_id, is_flagged: !!a.p_flagged, answered_at: this.now() });
      return { ok: true, saved_at: this.now() };
    }
    grade(at) {
      const F = FIXTURE;
      const s = F.cbt_exam_sessions.find(x => x.id === at.session_id);
      let correct = 0, wrong = 0, blank = 0, wSum = 0, wCor = 0;
      at.question_ids.forEach(qid => {
        const q = F.cbt_questions.find(x => x.id === qid);
        const ans = F.cbt_answers.find(x => x.attempt_id === at.id && x.question_id === qid);
        const opt = ans && F.cbt_options.find(o => o.id === ans.option_id);
        wSum += (q.weight || 1);
        if (!ans || !opt) blank++;
        else if (opt.is_correct) { correct++; wCor += (q.weight || 1); }
        else wrong++;
      });
      const score = wSum ? Math.round(100 * wCor / wSum * 100) / 100 : 0;
      const result = { id: this.id(), attempt_id: at.id, application_id: at.application_id, session_id: at.session_id, applicant_user_id: at.applicant_user_id, question_count: at.question_ids.length, correct_count: correct, wrong_count: wrong, blank_count: blank, score, is_passed: s.passing_grade > 0 ? score >= s.passing_grade : null, graded_at: this.now(), published_at: null };
      const idx = F.cbt_results.findIndex(r => r.attempt_id === at.id);
      if (idx >= 0) F.cbt_results[idx] = result; else F.cbt_results.push(result);
      return result;
    }
    rpcFinish(a) {
      const F = FIXTURE;
      const at = F.cbt_attempts.find(x => x.id === a.p_attempt_id);
      if (!at) throw new Error('Percobaan tidak ditemukan.');
      if (at.applicant_user_id !== this.ctx.uid && !this.ctx.roles.includes('superadmin')) throw new Error('Akses ditolak.');
      if (at.status === 'berlangsung') {
        const s = F.cbt_exam_sessions.find(x => x.id === at.session_id);
        at.status = Date.now() > new Date(new Date(at.started_at).getTime() + s.duration_minutes * 60000).getTime() ? 'timeout' : 'selesai';
        this.grade(at);
      }
      const res = F.cbt_results.find(r => r.attempt_id === at.id) || {};
      const { attempt_id, application_id, session_id, applicant_user_id, question_count, correct_count, wrong_count, blank_count, score, is_passed } = res;
      return { attempt_id, application_id, session_id, applicant_user_id, question_count, correct_count, wrong_count, blank_count, score, is_passed };
    }
  }

  window.E2EMock = {
    createBackend: () => {
      const b = new E2EMockBackend();
      // Pada harness, operasi dokumen disimulasikan lokal (tidak memanggil Worker R2).
      // Produksi tidak terpengaruh: override hanya aktif di bawah ?e2e=1.
      DB.uploadDocument = async (applicationId, docTypeId, file) => {
        const dt = FIXTURE.document_types.find(t => t.id === docTypeId);
        if (!(dt.allowed_mime || []).includes(file.type)) throw new Error('Tipe file tidak diizinkan untuk ' + dt.name);
        if (file.size > dt.max_size_mb * 1024 * 1024) throw new Error('Ukuran melebihi batas ' + dt.max_size_mb + ' MB');
        const row = await b.insert('application_documents', {
          application_id: applicationId, document_type_id: docTypeId, applicant_user_id: b.ctx?.uid,
          object_key: 'fixture://' + b.id(), file_name: file.name, mime_type: file.type,
          size_bytes: file.size, status: 'menunggu', version: 1,
        });
        b.files[row.id] = URL.createObjectURL(file);
        return JSON.parse(JSON.stringify(row));
      };
      DB.replaceDocument = async (docId, applicationId, docTypeId, file) => {
        const dt = FIXTURE.document_types.find(t => t.id === docTypeId);
        if (!(dt.allowed_mime || []).includes(file.type)) throw new Error('Tipe file tidak diizinkan untuk ' + dt.name);
        const row = await b.update('application_documents', docId, {
          object_key: 'fixture://' + b.id(), file_name: file.name, mime_type: file.type,
          size_bytes: file.size, version: 2, status: 'menunggu',
        });
        b.files[docId] = URL.createObjectURL(file);
        return row;
      };
      DB.deleteDocument = async (docId) => { await b.remove('application_documents', docId); return true; };
      // Simulasi trigger fn_verification_after (produksi: trigger database — teruji di tests/pg)
      DB.saveVerification = async (data) => {
        const cur = FIXTURE.verification_results.find(x => x.application_id === data.application_id);
        let row;
        if (cur) row = await b.update('verification_results', cur.id, data);
        else row = await b.insert('verification_results', { ...data, verifier_id: b.ctx?.uid });
        const app = FIXTURE.applications.find(a => a.id === data.application_id);
        if (app && ['ms', 'tms', 'perlu_perbaikan'].includes(data.status)) {
          app.status = data.status === 'ms' ? 'verifikasi_ms' : data.status === 'tms' ? 'verifikasi_tms' : 'need_fix';
          FIXTURE.selection_participants.push({
            id: b.id(), application_id: data.application_id, stage_id: 1,
            status: data.status === 'ms' ? 'ms' : data.status === 'tms' ? 'tms' : 'perlu_perbaikan',
            gate_status: data.status, created_at: b.now(),
          });
          FIXTURE.notifications.push({
            id: b.id(), user_id: app.applicant_user_id, application_id: data.application_id,
            kind: 'verifikasi', title: 'Status verifikasi diperbarui', body: data.notes || '',
            is_read: false, created_at: b.now(),
          });
        }
        return row;
      };
      DB.docPreviewUrl = async (docId) => b.files[docId] || null;
      return b;
    },
    /** API pengintip khusus pengujian (bukan bagian aplikasi) */
    peek: {
      answers: (attemptId) => FIXTURE.cbt_answers.filter(a => a.attempt_id === attemptId).length,
      appStatus: (appId) => (FIXTURE.applications.find(a => a.id === appId) || {}).status,
      table: (name) => FIXTURE[name] || [],
    },
  };
})();
