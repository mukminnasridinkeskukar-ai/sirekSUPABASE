// ============================================================
// SIREK — Data layer.
// Satu antarmuka (window.DB) dengan dua backend:
//  1) SupabaseBackend  — Supabase PostgreSQL + Auth + RLS (produksi).
//  2) DemoBackend      — data contoh DI MEMORI, berlabel DEMO, tidak persisten.
// localStorage TIDAK digunakan sebagai database utama.
// ============================================================
(function () {
  const CFG = window.SIREK_CONFIG;
  const isPlaceholder = (v) => !v || String(v).includes('_PLACEHOLDER');

  const DB = { mode: null, backend: null, user: null, profile: null, roles: [] };

  // ---------- Helper Supabase ----------
  class SupabaseBackend {
    constructor(client) { this.sb = client; }

    // --- auth ---
    async signUp(email, password, fullName) {
      const { data, error } = await this.sb.auth.signUp({
        email, password,
        options: { data: { full_name: fullName } },
      });
      if (error) throw error;
      return data;
    }
    async signIn(email, password) {
      const { data, error } = await this.sb.auth.signInWithPassword({ email, password });
      if (error) throw error;
      return data;
    }
    async signOut() { const { error } = await this.sb.auth.signOut(); if (error) throw error; }
    async resetPassword(email) {
      const { error } = await this.sb.auth.resetPasswordForEmail(email);
      if (error) throw error;
    }
    async loadContext() {
      const { data: sess } = await this.sb.auth.getSession();
      const uid = sess?.session?.user?.id;
      if (!uid) return null;
      const sb = this.sb;
      const [profRes, roleRes] = await Promise.all([
        sb.from('profiles').select('*').eq('id', uid).single(),
        sb.from('user_roles').select('role_id, roles(key,label)').eq('user_id', uid),
      ]);
      if (profRes.error) throw profRes.error;
      const roles = (roleRes.data || []).map(r => r.roles?.key).filter(Boolean);
      // aktifkan tambahan: apakah memiliki profil pelamar
      const apRes = await sb.from('applicants').select('id').eq('user_id', uid).maybeSingle();
      return {
        uid,
        email: sess.session.user.email,
        profile: profRes.data,
        roles,
        applicantId: apRes.data?.id || null,
      };
    }

    // --- generic helpers ---
    async list(table, { eq = {}, in: inMap = {}, order, limit, offset = 0, select = '*', or } = {}) {
      let q = this.sb.from(table).select(select);
      Object.entries(eq).forEach(([k, v]) => { if (v !== undefined && v !== null && v !== '') q = q.eq(k, v); });
      Object.entries(inMap).forEach(([k, v]) => { if (v) q = q.in(k, v); });
      if (or) q = q.or(or);
      if (order) q = q.order(order.col, { ascending: order.asc !== false });
      if (limit !== undefined) q = q.range(offset, offset + limit - 1);
      const { data, error, count } = await q;
      if (error) throw error;
      return { rows: data || [], count };
    }
    async insert(table, row) {
      const { data, error } = await this.sb.from(table).insert(row).select().single();
      if (error) throw error;
      return data;
    }
    async insertMany(table, rows) {
      const { data, error } = await this.sb.from(table).insert(rows).select();
      if (error) throw error;
      return data;
    }
    async update(table, id, patch) {
      const { data, error } = await this.sb.from(table).update(patch).eq('id', id).select().single();
      if (error) throw error;
      return data;
    }
    async remove(table, id) {
      const { error } = await this.sb.from(table).delete().eq('id', id);
      if (error) throw error;
      return true;
    }
    async rpc(fn, args) {
      const { data, error } = await this.sb.rpc(fn, args || {});
      if (error) throw error;
      return data;
    }
  }

  // ---------- Helper Demo ----------
  class DemoBackend {
    constructor() {
      this.d = JSON.parse(JSON.stringify(window.DEMO_DATA));
      this.files = {}; // docId -> {blobUrl, name}
      this.cbt = { attempts: [], answers: [] };
      this.ctx = null;
      this.nextId = 1000;
    }
    // pemetaan nama tabel Supabase → kunci dataset demo
    t(table) {
      const map = {
        recruitment_periods: 'periods', healthcare_units: 'units', healthcare_professions: 'professions',
        job_vacancies: 'vacancies', cbt_question_banks: 'banks', cbt_questions: 'questions',
        cbt_exam_sessions: 'sessions', selection_schedules: 'schedules', skill_instruments: 'instruments',
        system_settings: 'settings', assessment_weights: 'weights',
      };
      return map[table] || table;
    }
    id() { return 'demo-' + (++this.nextId); }
    async signUp() { throw new Error('Mode Demo tidak membuat akun baru. Gunakan tombol akun demo, atau aktifkan kredensial Supabase untuk registrasi nyata.'); }
    async signIn(email) {
      const key = Object.keys(window.DEMO_DATA.demoAccounts).find(k => window.DEMO_DATA.demoAccounts[k].email === email);
      if (!key) throw new Error('Akun demo tidak dikenal. Gunakan tombol akun demo yang tersedia.');
      const acc = window.DEMO_DATA.demoAccounts[key];
      const roleKey = key === 'admin' ? 'superadmin' : key;
      this.ctx = {
        uid: 'user-demo-' + key, email: acc.email,
        profile: { id: 'user-demo-' + key, full_name: acc.name, email: acc.email, is_active: true },
        roles: roleKey === 'superadmin' ? ['superadmin'] : [roleKey],
        applicantId: key === 'applicant' ? 'ap-demo-1' : null,
      };
      return { demo: true };
    }
    async signOut() { this.ctx = null; }
    async resetPassword() { throw new Error('Reset password tersedia di mode produksi (Supabase Auth).'); }
    async loadContext() { return this.ctx; }

    // -- generic (dibatasi konteks demo) --
    async list(table, { eq = {}, order, limit, offset = 0 } = {}) {
      let rows = (this.d[this.t(table)] || []).filter(r =>
        Object.entries(eq).every(([k, v]) => v === undefined || v === null || v === '' || r[k] === v));
      if (order) {
        const { col, asc = true } = order;
        rows = rows.slice().sort((a, b) => (a[col] > b[col] ? (asc ? 1 : -1) : a[col] < b[col] ? (asc ? -1 : 1) : 0));
      }
      const total = rows.length;
      if (limit !== undefined) rows = rows.slice(offset, offset + limit);
      return { rows, count: total };
    }
    async insert(table, row) { const r = { id: this.id(), created_at: new Date().toISOString(), ...row }; (this.d[this.t(table)] = this.d[this.t(table)] || []).push(r); return r; }
    async insertMany(table, rows) { return Promise.all(rows.map(r => this.insert(table, r))); }
    async update(table, id, patch) {
      const r = (this.d[this.t(table)] || []).find(x => x.id === id);
      if (!r) throw new Error('Data tidak ditemukan');
      Object.assign(r, patch, { updated_at: new Date().toISOString() });
      return r;
    }
    async remove(table, id) { this.d[this.t(table)] = (this.d[this.t(table)] || []).filter(x => x.id !== id); return true; }
    async rpc(fn, args) { return this.demoRpc(fn, args || {}); }

    // -- logika demo yang meniru fungsi database --
    demoRpc(fn, a) {
      const d = this.d;
      switch (fn) {
        case 'start_cbt_attempt': {
          const s = d.sessions.find(x => x.id === a.p_session_id);
          if (!s) throw new Error('Sesi ujian tidak ditemukan.');
          if (String(a.p_token || '').toLowerCase() !== String(s.token).toLowerCase()) throw new Error('Token ujian tidak valid.');
          const ctxApp = 'ap-demo-1';
          const app = d.applications.find(x => x.id === 'app-demo-1' && x.status === 'verifikasi_ms');
          if (!app) throw new Error('Anda bukan peserta sesi ujian ini atau belum MS administrasi.');
          let at = this.cbt.attempts.find(x => x.session_id === s.id && x.application_id === app.id && x.status === 'berlangsung');
          if (!at) {
            if (this.cbt.attempts.some(x => x.session_id === s.id && x.application_id === app.id && ['selesai','timeout'].includes(x.status)))
              throw new Error('Anda telah menyelesaikan ujian ini.');
            const pool = d.questions.filter(q => s.bank_ids.includes(q.bank_id) && q.is_active);
            if (pool.length < s.question_count) throw new Error('Bank soal tidak mencukupi.');
            const picked = pool.slice().sort(() => Math.random() - .5).slice(0, s.question_count);
            at = { id: this.id(), session_id: s.id, application_id: app.id, started_at: new Date().toISOString(), status: 'berlangsung', questions: picked.map(q => q.id) };
            this.cbt.attempts.push(at);
          }
          const deadline = new Date(new Date(at.started_at).getTime() + s.duration_minutes * 60000);
          return {
            attempt_id: at.id, started_at: at.started_at, deadline: deadline.toISOString(),
            title: s.title, duration_minutes: s.duration_minutes, shuffle_answers: s.shuffle_answers,
            questions: at.questions.map((qid, i) => {
              const q = d.questions.find(x => x.id === qid);
              return { order_no: i + 1, id: q.id, text: q.question_text, image_key: null,
                options: q.options.slice().sort(() => Math.random() - .5).map(o => ({ id: o.id, label: o.label, text: o.option_text, image_key: null })) };
            }),
          };
        }
        case 'save_cbt_answer': {
          const at = this.cbt.attempts.find(x => x.id === a.p_attempt_id);
          if (!at || at.status !== 'berlangsung') return { ok: false, finished: true, status: at ? at.status : 'selesai' };
          const s = d.sessions.find(x => x.id === at.session_id);
          if (Date.now() > new Date(new Date(at.started_at).getTime() + s.duration_minutes * 60000).getTime()) {
            at.status = 'timeout';
            this.gradeDemo(at);
            return { ok: false, finished: true, status: 'timeout' };
          }
          let ans = this.cbt.answers.find(x => x.attempt_id === at.id && x.question_id === a.p_question_id);
          if (ans) { ans.option_id = a.p_option_id; ans.is_flagged = !!a.p_flagged; ans.answered_at = new Date().toISOString(); }
          else this.cbt.answers.push({ attempt_id: at.id, question_id: a.p_question_id, option_id: a.p_option_id, is_flagged: !!a.p_flagged, answered_at: new Date().toISOString() });
          return { ok: true, saved_at: new Date().toISOString() };
        }
        case 'finish_cbt_attempt': {
          const at = this.cbt.attempts.find(x => x.id === a.p_attempt_id);
          if (!at) throw new Error('Percobaan tidak ditemukan.');
          const s = d.sessions.find(x => x.id === at.session_id);
          if (at.status === 'berlangsung') {
            at.status = Date.now() > new Date(new Date(at.started_at).getTime() + s.duration_minutes * 60000).getTime() ? 'timeout' : 'selesai';
            this.gradeDemo(at, s);
          }
          const res = this.d.cbt_results?.find?.(x => x.attempt_id === at.id) || this._lastResult || {};
          return res;
        }
        default:
          throw new Error('RPC ' + fn + ' tidak tersedia di mode demo.');
      }
    }
    gradeDemo(at, s) {
      const d = this.d;
      let correct = 0, wrong = 0, blank = 0, wSum = 0, wCor = 0;
      at.questions.forEach(qid => {
        const q = d.questions.find(x => x.id === qid);
        const a = this.cbt.answers.find(x => x.attempt_id === at.id && x.question_id === qid);
        wSum += (q.weight || 1);
        const opt = a && q.options.find(o => o.id === a.option_id);
        if (!a || !opt) blank++;
        else if (opt.is_correct) { correct++; wCor += (q.weight || 1); }
        else wrong++;
      });
      const score = wSum ? Math.round(100 * wCor / wSum * 100) / 100 : 0;
      this._lastResult = { status: at.status, question_count: at.questions.length, correct_count: correct, wrong_count: wrong, blank_count: blank, score, is_passed: s && s.passing_grade > 0 ? score >= s.passing_grade : null };
      this.d.cbt_results = this.d.cbt_results || [];
      this.d.cbt_results.push({ id: this.id(), attempt_id: at.id, application_id: at.application_id, ...this._lastResult, graded_at: new Date().toISOString(), published_at: null });
    }
  }

  // ============================================================
  // FASADE PUBLIK
  // ============================================================
  DB.mode = isPlaceholder(CFG.SUPABASE_URL) || isPlaceholder(CFG.SUPABASE_ANON_KEY) ? 'demo' : 'supabase';

  DB.init = async function () {
    if (DB.mode === 'supabase') {
      if (!window.supabase) throw new Error('Supabase JS gagal dimuat (periksa koneksi CDN).');
      DB.backend = new SupabaseBackend(window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY));
    } else {
      DB.backend = new DemoBackend();
    }
    return DB;
  };

  DB.logActivity = async function (action, entity, entityId, meta) {
    try {
      if (DB.mode === 'supabase') await DB.backend.rpc('log_activity', { p_action: action, p_entity: entity, p_entity_id: entityId, p_meta: meta || {} });
      else (DB.backend.d.activity_logs = DB.backend.d.activity_logs || []).push({ id: DB.backend.id(), user_id: DB.backend.ctx?.uid, role: DB.backend.ctx?.roles?.[0], action, entity, entity_id: entityId, meta, created_at: new Date().toISOString() });
    } catch (e) { console.warn('logActivity gagal', e.message); }
  };

  // ---------------- AUTH & PROFIL ----------------
  DB.signUp = (email, password, name) => DB.backend.signUp(email, password, name);
  DB.signIn = (email, password) => DB.backend.signIn(email, password);
  DB.signOut = () => DB.backend.signOut();
  DB.resetPassword = (email) => DB.backend.resetPassword(email);
  DB.refreshContext = async () => { DB.user = await DB.backend.loadContext(); DB.roles = DB.user?.roles || []; return DB.user; };
  DB.hasRole = (r) => DB.roles.includes(r);
  DB.isAdmin = () => DB.hasRole('superadmin');
  DB.isRecruiter = () => DB.hasRole('recruiter');
  DB.isApplicant = () => DB.hasRole('applicant');
  DB.getMyProfile = async () => (await DB.backend.list('profiles', { eq: { id: DB.user.uid } })).rows[0];
  DB.updateProfile = async (patch) => { const r = await DB.backend.update('profiles', DB.user.uid, patch); if (DB.user) DB.user.profile = r; return r; };

  // ---------------- DATA PELAMAR (milik sendiri) ----------------
  DB.getMyApplicant = async () => {
    if (DB.mode === 'demo') return (DB.backend.d.applicants.find(a => a.user_id === DB.backend.ctx?.uid) || null);
    const r = await DB.backend.list('applicants', { eq: { user_id: DB.user.uid } });
    return r.rows[0] || null;
  };
  DB.saveMyApplicant = async (data) => {
    if (DB.mode === 'demo') {
      const cur = await DB.getMyApplicant();
      if (cur) return DB.backend.update('applicants', cur.id, data);
      return DB.backend.insert('applicants', { user_id: DB.backend.ctx.uid, ...data });
    }
    const cur = await DB.getMyApplicant();
    if (cur) return DB.backend.update('applicants', cur.id, data);
    return DB.backend.insert('applicants', { user_id: DB.user.uid, ...data });
  };

  /** Sub-tabel milik pelamar: pendidikan, pengalaman, sertifikasi */
  const APPLICANT_SUBTABLES = ['applicant_educations', 'applicant_experiences', 'applicant_certifications'];
  DB.listApplicantSub = async function (applicantId) {
    const out = {};
    for (const t of APPLICANT_SUBTABLES) {
      const r = await DB.backend.list(t, { eq: { applicant_id: applicantId }, order: { col: 'created_at', asc: true } });
      out[t] = r.rows;
    }
    return out;
  };
  DB.createApplicantSub = (table, row) => DB.backend.insert(table, row);
  DB.updateApplicantSub = (table, id, patch) => DB.backend.update(table, id, patch);
  DB.removeApplicantSub = (table, id) => DB.backend.remove(table, id);

  // ---------------- PERIODE / LOWONGAN (publik) ----------------
  DB.listPeriodsPublic = async () => (await DB.backend.list('recruitment_periods', { order: { col: 'open_at', asc: false } })).rows;
  DB.listPeriodsAll = async () => {
    if (DB.mode === 'supabase') return (await DB.backend.list('recruitment_periods', { order: { col: 'created_at', asc: false } })).rows;
    return DB.backend.d.periods;
  };
  DB.listVacancies = async (periodId) => {
    const sel = 'id, period_id, unit_id, profession_id, formation_name, quota, reserve_quota, qualification, job_desc, status, healthcare_units(name,code,type), healthcare_professions(name,code), recruitment_periods(name,status,open_at,close_at)';
    if (DB.mode === 'supabase') {
      const r = await DB.backend.list('job_vacancies', periodId ? { eq: { period_id: periodId }, order: { col: 'formation_name', asc: true }, select: sel } : { order: { col: 'formation_name', asc: true }, select: sel });
      return r.rows;
    }
    return (DB.backend.d.vacancies || []).filter(v => !periodId || v.period_id === periodId).map(v => ({
      ...v, healthcare_units: { name: (DB.backend.d.units.find(u => u.id === v.unit_id) || {}).name },
      healthcare_professions: { name: (DB.backend.d.professions.find(p => p.id === v.profession_id) || {}).name },
      recruitment_periods: { name: (DB.backend.d.periods.find(p => p.id === v.period_id) || {}).name },
    }));
  };
  DB.getVacancy = async (id) => (await DB.listVacancies(null)).find(v => v.id === id) || null;
  DB.getRequirements = async (vacancyId) => (await DB.backend.list('vacancy_requirements', { eq: { vacancy_id: vacancyId }, order: { col: 'created_at', asc: true } })).rows;
  DB.listUnits = async () => (await DB.backend.list('healthcare_units', { order: { col: 'name', asc: true } })).rows;
  DB.listProfessions = async () => (await DB.backend.list('healthcare_professions', { order: { col: 'name', asc: true } })).rows;
  DB.listDocumentTypes = async () => (await DB.backend.list('document_types', { order: { col: 'code', asc: true } })).rows;
  DB.listAnnouncements = async () => (await DB.backend.list('announcements', { eq: {}, order: { col: 'published_at', asc: false } })).rows.filter(a => a.is_published && a.show_public);
  DB.listSchedulesPublic = async (periodId) => (await DB.backend.list('selection_schedules', { eq: periodId ? { period_id: periodId } : {}, order: { col: 'start_at', asc: true } })).rows.filter(s => s.is_published);

  // ---------------- LAMARAN ----------------
  DB.myApplications = async () => {
    const sel = 'id, status, submitted_at, notes_applicant, vacancy_id, period_id, job_vacancies(formation_name, quota, healthcare_units(name), healthcare_professions(name)), recruitment_periods(name, status)';
    if (DB.mode === 'demo') {
      return (DB.backend.d.applications || []).filter(a => a.applicant_user_id === DB.backend.ctx?.uid).map(a => ({
        ...a, job_vacancies: { formation_name: (DB.backend.d.vacancies.find(v => v.id === a.vacancy_id) || {}).formation_name,
          healthcare_units: { name: (DB.backend.d.units.find(u => u.id === (DB.backend.d.vacancies.find(v => v.id === a.vacancy_id) || {}).unit_id) || {}).name } },
        recruitment_periods: { name: (DB.backend.d.periods.find(p => p.id === a.period_id) || {}).name },
      }));
    }
    return (await DB.backend.list('applications', { order: { col: 'created_at', asc: false }, select: sel })).rows;
  };
  DB.createApplication = async (vacancyId) => {
    if (DB.mode === 'demo') {
      const v = DB.backend.d.vacancies.find(x => x.id === vacancyId);
      const ap = await DB.getMyApplicant();
      if (!ap) throw new Error('Lengkapi identitas terlebih dahulu.');
      return DB.backend.insert('applications', { applicant_id: ap.id, applicant_user_id: DB.backend.ctx.uid, vacancy_id: vacancyId, period_id: v.period_id, status: 'draft' });
    }
    return DB.backend.insert('applications', { vacancy_id: vacancyId, applicant_user_id: DB.user.uid });
  };
  DB.submitApplication = async (id) => {
    if (DB.mode === 'demo') return DB.backend.update('applications', id, { status: 'submitted', submitted_at: new Date().toISOString() });
    return DB.backend.update('applications', id, { status: 'submitted' });
  };
  DB.cancelApplication = async (id) => DB.backend.update('applications', id, { status: 'dibatalkan' });
  DB.updateApplicationNotes = async (id, notes) => DB.backend.update('applications', id, { notes_applicant: notes });

  // ---------------- DOKUMEN ----------------
  DB.listDocuments = async (applicationId) => (await DB.backend.list('application_documents', { eq: { application_id: applicationId }, order: { col: 'created_at', asc: true } })).rows;

  DB.uploadDocument = async function (applicationId, docTypeId, file) {
    if (DB.mode === 'demo') {
      const row = await DB.backend.insert('application_documents', {
        application_id: applicationId, document_type_id: docTypeId,
        object_key: 'demo://' + DB.backend.id(),
        file_name: file.name, mime_type: file.type || 'application/octet-stream',
        size_bytes: file.size, status: 'menunggu',
      });
      DB.backend.files[row.id] = URL.createObjectURL(file);
      return row;
    }
    // Produksi: file → Cloudflare Worker (R2); metadata → Supabase
    const fd = new FormData();
    fd.append('application_id', applicationId);
    fd.append('document_type_id', docTypeId);
    fd.append('file', file);
    const res = await fetch(CFG.WORKER_URL + '/upload', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + (await DB.backend.sb.auth.getSession()).data.session.access_token },
      body: fd,
    });
    if (!res.ok) {
      let msg = 'Gagal mengunggah dokumen (' + res.status + ')';
      try { msg = (await res.json()).error || msg; } catch (e) { /* abaikan */ }
      throw new Error(msg);
    }
    const up = await res.json(); // {object_key, checksum}
    return DB.backend.insert('application_documents', {
      application_id: applicationId, document_type_id: docTypeId,
      object_key: up.object_key, file_name: file.name,
      mime_type: file.type || 'application/pdf', size_bytes: file.size,
      checksum: up.checksum,
    });
  };
  DB.replaceDocument = async function (docId, applicationId, docTypeId, file) {
    if (DB.mode === 'demo') {
      const row = await DB.backend.update('application_documents', docId, {
        object_key: 'demo://' + DB.backend.id(), file_name: file.name, mime_type: file.type, size_bytes: file.size, status: 'menunggu', version: 2,
      });
      DB.backend.files[docId] = URL.createObjectURL(file);
      return row;
    }
    const fd = new FormData();
    fd.append('application_id', applicationId);
    fd.append('document_type_id', docTypeId);
    fd.append('replace_doc_id', docId);
    fd.append('file', file);
    const res = await fetch(CFG.WORKER_URL + '/upload', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + (await DB.backend.sb.auth.getSession()).data.session.access_token },
      body: fd,
    });
    if (!res.ok) throw new Error('Gagal mengunggah ulang dokumen (' + res.status + ')');
    const up = await res.json();
    return DB.backend.update('application_documents', docId, {
      object_key: up.object_key, file_name: file.name, mime_type: file.type || 'application/pdf',
      size_bytes: file.size, checksum: up.checksum, version: 2, status: 'menunggu',
    });
  };
  DB.deleteDocument = async (docId) => DB.backend.remove('application_documents', docId);
  DB.docPreviewUrl = async function (docId) {
    if (DB.mode === 'demo') return DB.backend.files[docId] || null;
    const res = await fetch(CFG.WORKER_URL + '/download/' + docId, {
      headers: { Authorization: 'Bearer ' + (await DB.backend.sb.auth.getSession()).data.session.access_token },
    });
    if (!res.ok) throw new Error('Gagal mengambil dokumen (' + res.status + ')');
    const j = await res.json();
    return j.url; // signed URL R2 berbatas waktu
  };

  // ---------------- VERIFIKASI (sisi tim) ----------------
  DB.listApplications = async function (filters = {}, page = 1) {
    const sel = `id, status, submitted_at, applicant_id, vacancy_id, period_id,
      applicants(full_name, nik, phone, birth_date), job_vacancies(formation_name, quota, unit_id, healthcare_units(name), healthcare_professions(name)),
      verification_results(status, notes, verifier_id), selection_participants(status, gate_status, stage_id)`;
    const eq = {};
    if (filters.periodId) eq.period_id = filters.periodId;
    if (filters.status) eq.status = filters.status;
    if (filters.vacancyId) eq.vacancy_id = filters.vacancyId;
    if (DB.mode === 'demo') {
      let rows = (DB.backend.d.applications || []).map(a => {
        const ap = DB.backend.d.applicants.find(x => x.id === a.applicant_id) || {};
        const v = DB.backend.d.vacancies.find(x => x.id === a.vacancy_id) || {};
        const vf = (DB.backend.d.verification_results || []).find(x => x.application_id === a.id) || {};
        return { ...a, applicants: { full_name: ap.full_name, nik: ap.nik, phone: ap.phone, birth_date: ap.birth_date },
          job_vacancies: { formation_name: v.formation_name, quota: v.quota, unit_id: v.unit_id, healthcare_units: { name: (DB.backend.d.units.find(u => u.id === v.unit_id) || {}).name }, healthcare_professions: { name: (DB.backend.d.professions.find(p => p.id === v.profession_id) || {}).name } },
          verification_results: vf };
      });
      Object.entries(eq).forEach(([k, v]) => { if (v) rows = rows.filter(r => r[k] === v); });
      if (filters.unitId) rows = rows.filter(r => r.job_vacancies.unit_id === filters.unitId);
      if (filters.search) {
        const s = filters.search.toLowerCase();
        rows = rows.filter(r => (r.applicants.full_name || '').toLowerCase().includes(s) || (r.applicants.nik || '').includes(s));
      }
      const total = rows.length;
      const size = CFG.TABLE_PAGE_SIZE;
      return { rows: rows.slice((page - 1) * size, page * size), count: total };
    }
    const r = await DB.backend.list('applications', { eq, order: { col: 'submitted_at', asc: false }, select: sel, limit: CFG.TABLE_PAGE_SIZE, offset: (page - 1) * CFG.TABLE_PAGE_SIZE });
    let rows = r.rows;
    if (filters.unitId) rows = rows.filter(x => x.job_vacancies?.unit_id === filters.unitId);
    if (filters.search) {
      const s = filters.search.toLowerCase();
      rows = rows.filter(x => (x.applicants?.full_name || '').toLowerCase().includes(s) || (x.applicants?.nik || '').includes(s));
    }
    return { rows, count: r.count };
  };
  DB.getApplicationDetail = async function (appId) {
    if (DB.mode === 'demo') {
      const a = (await DB.listApplications({}, 1)).rows.find(x => x.id === appId) ||
        (DB.backend.d.applications || []).filter(x => x.id === appId).map(a2 => {
          const ap = DB.backend.d.applicants.find(x => x.id === a2.applicant_id) || {};
          const v = DB.backend.d.vacancies.find(x => x.id === a2.vacancy_id) || {};
          return { ...a2, applicants: ap, job_vacancies: { ...v, healthcare_units: { name: (DB.backend.d.units.find(u => u.id === v.unit_id) || {}).name }, healthcare_professions: { name: (DB.backend.d.professions.find(p => p.id === v.profession_id) || {}).name } } };
        })[0];
      if (!a) throw new Error('Lamaran tidak ditemukan.');
      const edu = DB.backend.d.educations.filter(x => x.applicant_id === a.applicant_id);
      const exp = DB.backend.d.experiences.filter(x => x.applicant_id === a.applicant_id);
      const cert = DB.backend.d.certifications.filter(x => x.applicant_id === a.applicant_id);
      const docs = DB.backend.d.application_documents.filter(x => x.application_id === appId).map(x => ({ ...x, document_types: DB.backend.d.document_types.find(t => t.id === x.document_type_id) }));
      const vf = DB.backend.d.verification_results.find(x => x.application_id === appId) || null;
      const vlogs = [];
      return { application: a, educations: edu, experiences: exp, certifications: cert, documents: docs, verification: vf, verification_logs: vlogs };
    }
    const appRes = await DB.backend.list('applications', { eq: { id: appId }, select: sel });
    const a = appRes.rows[0];
    if (!a) throw new Error('Lamaran tidak ditemukan atau di luar kewenangan Anda.');
    const [edu, exp, cert, docs, vf, vlogs] = await Promise.all([
      DB.backend.list('applicant_educations', { eq: { applicant_id: a.applicant_id } }),
      DB.backend.list('applicant_experiences', { eq: { applicant_id: a.applicant_id } }),
      DB.backend.list('applicant_certifications', { eq: { applicant_id: a.applicant_id } }),
      DB.backend.list('application_documents', { eq: { application_id: appId }, select: '*, document_types(name,code,max_size_mb,allowed_mime)' }),
      DB.backend.list('verification_results', { eq: { application_id: appId } }),
      DB.backend.list('verification_logs', { eq: { application_id: appId }, order: { col: 'created_at', asc: true } }),
    ]);
    return { application: a, educations: edu.rows, experiences: exp.rows, certifications: cert.rows, documents: docs.rows, verification: vf.rows[0] || null, verification_logs: vlogs.rows };
  };
  DB.saveVerification = async function (data) {
    // data: {application_id, status, notes, checklist}
    if (DB.mode === 'demo') {
      const syncApp = () => {
        const app = DB.backend.d.applications.find(x => x.id === data.application_id);
        if (app) app.status = data.status === 'ms' ? 'verifikasi_ms' : data.status === 'tms' ? 'verifikasi_tms' : data.status === 'perlu_perbaikan' ? 'need_fix' : app.status;
      };
      const cur = (DB.backend.d.verification_results || []).find(x => x.application_id === data.application_id);
      if (cur) {
        const r = DB.backend.update('verification_results', cur.id, data);
        syncApp();
        return r;
      }
      syncApp();
      return DB.backend.insert('verification_results', data);
    }
    const cur = (await DB.backend.list('verification_results', { eq: { application_id: data.application_id } })).rows[0];
    if (cur) return DB.backend.update('verification_results', cur.id, data);
    return DB.backend.insert('verification_results', data);
  };

  // ---------------- JADWAL & PESERTA ----------------
  DB.listSchedules = async (periodId) => {
    const sel = 'id, period_id, stage_id, unit_id, vacancy_id, title, location, start_at, end_at, notes, is_published, selection_stages(code,name), healthcare_units(name)';
    if (DB.mode === 'demo') return (DB.backend.d.schedules || []).filter(s => !periodId || s.period_id === periodId).map(s => ({ ...s, selection_stages: { code: s.stage, name: s.stage } }));
    return (await DB.backend.list('selection_schedules', periodId ? { eq: { period_id: periodId }, order: { col: 'start_at', asc: true }, select: sel } : { order: { col: 'start_at', asc: true }, select: sel })).rows;
  };
  DB.createSchedule = (row) => DB.backend.insert('selection_schedules', row);
  DB.updateSchedule = (id, patch) => DB.backend.update('selection_schedules', id, patch);
  DB.removeSchedule = (id) => DB.backend.remove('selection_schedules', id);
  DB.listParticipants = async function (filters = {}) {
    const sel = 'id, application_id, stage_id, schedule_id, status, gate_status, applications(applicants(full_name), job_vacancies(formation_name)), selection_stages(code,name), selection_schedules(title)';
    if (DB.mode === 'demo') return (DB.backend.d.participants || []);
    return (await DB.backend.list('selection_participants', { eq: filters.scheduleId ? { schedule_id: filters.scheduleId } : {}, select: sel, order: { col: 'created_at', asc: true } })).rows;
  };
  DB.upsertParticipant = async function (row) {
    if (DB.mode === 'demo') {
      (DB.backend.d.participants = DB.backend.d.participants || []).push({ id: DB.backend.id(), ...row });
      return;
    }
    await DB.backend.insert('selection_participants', row);
  };
  DB.inviteToSchedule = async function (scheduleId, applicationIds) {
    for (const appId of applicationIds) {
      if (DB.mode === 'demo') { (DB.backend.d.participants = DB.backend.d.participants || []).push({ id: DB.backend.id(), application_id: appId, schedule_id: scheduleId, status: 'diundang' }); continue; }
      // cari stage dari schedule
      const sched = (await DB.backend.list('selection_schedules', { eq: { id: scheduleId } })).rows[0];
      await DB.backend.insert('selection_participants', { application_id: appId, stage_id: sched.stage_id, schedule_id: scheduleId, status: 'diundang' });
    }
  };

  // ---------------- SKILL / WAWANCARA / KESEHATAN ----------------
  DB.listInstruments = () => DB.backend.list('skill_instruments', { order: { col: 'name', asc: true } }).then(r => r.rows);
  DB.saveInstrument = function (id, patch) { return id ? DB.backend.update('skill_instruments', id, patch) : DB.backend.insert('skill_instruments', patch); };
  DB.listSkillAssessments = async (periodId) => (await DB.backend.list('skill_assessments', periodId ? { eq: { period_id: periodId } } : {}, {})).rows;
  DB.saveSkillAssessment = function (id, patch) { return id ? DB.backend.update('skill_assessments', id, patch) : DB.backend.insert('skill_assessments', patch); };
  DB.listSkillScores = async (assessmentId) => (await DB.backend.list('skill_scores', { eq: { assessment_id: assessmentId } })).rows;
  DB.saveSkillScore = async function (data) {
    const cur = (await DB.backend.list('skill_scores', { eq: { assessment_id: data.assessment_id, application_id: data.application_id } })).rows
      .find(x => x.assessor_id === data.assessor_id);
    if (cur) return DB.backend.update('skill_scores', cur.id, data);
    return DB.backend.insert('skill_scores', data);
  };
  DB.listInterviewAssessments = async (periodId) => (await DB.backend.list('interview_assessments', periodId ? { eq: { period_id: periodId } } : {})).rows;
  DB.saveInterviewAssessment = function (id, patch) { return id ? DB.backend.update('interview_assessments', id, patch) : DB.backend.insert('interview_assessments', patch); };
  DB.listInterviewScores = async (assessmentId) => (await DB.backend.list('interview_scores', { eq: { assessment_id: assessmentId } })).rows;
  DB.saveInterviewScore = async function (data) {
    const cur = (await DB.backend.list('interview_scores', { eq: { assessment_id: data.assessment_id, application_id: data.application_id } })).rows
      .find(x => x.interviewer_id === data.interviewer_id);
    if (cur) return DB.backend.update('interview_scores', cur.id, data);
    return DB.backend.insert('interview_scores', data);
  };
  DB.listMedicalExams = async (periodId) => (await DB.backend.list('medical_examinations', periodId ? { eq: { period_id: periodId } } : {})).rows;
  DB.saveMedicalExam = function (id, patch) { return id ? DB.backend.update('medical_examinations', id, patch) : DB.backend.insert('medical_examinations', patch); };
  DB.listMedicalResults = async (examId) => (await DB.backend.list('medical_results', { eq: { examination_id: examId }, select: '*, applications(applicants(full_name), job_vacancies(formation_name))' })).rows;
  DB.saveMedicalResult = async function (data) {
    const cur = (await DB.backend.list('medical_results', { eq: { examination_id: data.examination_id } })).rows.find(x => x.application_id === data.application_id);
    if (cur) return DB.backend.update('medical_results', cur.id, data);
    return DB.backend.insert('medical_results', data);
  };

  // ---------------- CBT ADMIN ----------------
  DB.listBanks = async () => (await DB.backend.list('cbt_question_banks', { order: { col: 'created_at', asc: false } })).rows;
  DB.saveBank = function (id, patch) { return id ? DB.backend.update('cbt_question_banks', id, patch) : DB.backend.insert('cbt_question_banks', patch); };
  DB.listQuestions = async function (bankId, page = 1) {
    const r = await DB.backend.list('cbt_questions', { eq: { bank_id: bankId }, order: { col: 'created_at', asc: true }, limit: CFG.TABLE_PAGE_SIZE, offset: (page - 1) * CFG.TABLE_PAGE_SIZE, select: '*, cbt_options(id,option_label,option_text,is_correct)' });
    if (DB.mode === 'demo') {
      const qs = DB.backend.d.questions.filter(q => q.bank_id === bankId);
      return { rows: qs.slice((page - 1) * CFG.TABLE_PAGE_SIZE, page * CFG.TABLE_PAGE_SIZE), count: qs.length };
    }
    return r;
  };
  DB.saveQuestion = async function (data) {
    // data: {bank_id, question_text, difficulty, topic, weight, explanation, is_active, options:[{label,text,is_correct}]}
    if (data.id) {
      const q = DB.backend.update('cbt_questions', data.id, { bank_id: data.bank_id, question_text: data.question_text, difficulty: data.difficulty, topic: data.topic, weight: data.weight, explanation: data.explanation, is_active: data.is_active });
      return q;
    }
    const q = await DB.backend.insert('cbt_questions', { bank_id: data.bank_id, question_text: data.question_text, difficulty: data.difficulty, topic: data.topic, weight: data.weight || 1, explanation: data.explanation, is_active: data.is_active !== false });
    const opts = data.options.filter(o => o.text).map(o => ({ question_id: q.id, option_label: o.label, option_text: o.text, is_correct: !!o.is_correct }));
    if (opts.length) await DB.backend.insertMany('cbt_options', opts);
    return q;
  };
  DB.deactivateQuestion = (id) => DB.backend.update('cbt_questions', id, { is_active: false });
  DB.importQuestions = async function (bankId, csvRows) {
    // csvRows: array {text, a,b,c,d|e, correct:'A'..'E', difficulty, topic, weight}
    let n = 0;
    for (const r of csvRows) {
      const labels = ['A', 'B', 'C', 'D', 'E'].slice(0, ['a', 'b', 'c', 'd', 'e'].filter(k => r[k]).length);
      const opts = labels.map((L, i) => ({ label: L, text: r[['a', 'b', 'c', 'd', 'e'][i]], is_correct: String(r.correct || '').trim().toUpperCase() === L }));
      if (!r.text || !opts.some(o => o.is_correct)) continue;
      await DB.saveQuestion({ bank_id: bankId, question_text: r.text, difficulty: r.difficulty || 'sedang', topic: r.topic || '', weight: Number(r.weight) || 1, options: opts });
      n++;
    }
    return n;
  };
  DB.listSessions = async (periodId) => {
    if (DB.mode === 'demo') return DB.backend.d.sessions.filter(s => !periodId || s.period_id === periodId);
    return (await DB.backend.list('cbt_exam_sessions', periodId ? { eq: { period_id: periodId }, order: { col: 'start_at', asc: false } } : { order: { col: 'start_at', asc: false } })).rows;
  };
  DB.saveSession = function (id, patch) { return id ? DB.backend.update('cbt_exam_sessions', id, patch) : DB.backend.insert('cbt_exam_sessions', patch); };
  DB.publishCbtResults = async (sessionId) => {
    if (DB.mode === 'demo') {
      const res = (DB.backend.d.cbt_results || []).filter(x => x.session_id === sessionId || true); // demo: tandai semua
      res.forEach(x => x.published_at = new Date().toISOString());
      return res.length;
    }
    return DB.backend.rpc('publish_cbt_results', { p_session_id: sessionId });
  };

  // ---------------- FINALISASI ----------------
  DB.getWeights = async (periodId) => {
    if (DB.mode === 'demo') return DB.backend.d.weights[periodId] || null;
    return (await DB.backend.list('assessment_weights', { eq: { period_id: periodId } })).rows[0] || null;
  };
  DB.saveWeights = async function (patch) {
    if (DB.mode === 'demo') { DB.backend.d.weights[patch.period_id] = { ...DB.backend.d.weights[patch.period_id], ...patch }; return DB.backend.d.weights[patch.period_id]; }
    const cur = (await DB.backend.list('assessment_weights', { eq: { period_id: patch.period_id } })).rows[0];
    if (cur) return DB.backend.update('assessment_weights', cur.id, patch);
    return DB.backend.insert('assessment_weights', patch);
  };
  DB.recompute = (periodId) => DB.backend.rpc('recompute_final_scores', { p_period_id: periodId });
  DB.finalize = (periodId) => DB.backend.rpc('finalize_period_results', { p_period_id: periodId });
  DB.applyRecommendations = (periodId) => DB.backend.rpc('apply_period_recommendations', { p_period_id: periodId });
  DB.publishDecisions = (periodId) => DB.backend.rpc('publish_period_decisions', { p_period_id: periodId });
  DB.listRankings = async (periodId) => {
    const sel = 'id, application_id, vacancy_id, rank, final_score, cbt_score, skill_score, interview_score, admin_status, medical_status, recommendation, status, is_locked, applications(applicants(full_name,nik), job_vacancies(formation_name, quota, reserve_quota, healthcare_units(name), healthcare_professions(name)))';
    if (DB.mode === 'demo') return DB.backend.d.rankings.filter(r => r.period_id === periodId);
    return (await DB.backend.list('final_rankings', { eq: { period_id: periodId }, order: { col: 'rank', asc: true }, select: sel })).rows;
  };
  DB.listDecisions = async (periodId) => {
    const sel = 'id, application_id, decision, final_score, rank, reason, published, published_at, locked, applications(applicants(full_name), job_vacancies(formation_name))';
    if (DB.mode === 'demo') return DB.backend.d.decisions.filter(x => x.period_id === periodId);
    return (await DB.backend.list('final_decisions', { eq: { period_id: periodId }, order: { col: 'created_at', asc: false }, select: sel })).rows;
  };

  // ---------------- PENGUMUMAN / NOTIFIKASI / LOG ----------------
  DB.listAllAnnouncements = () => DB.backend.list('announcements', { order: { col: 'created_at', asc: false } }).then(r => r.rows);
  DB.saveAnnouncement = function (id, patch) { return id ? DB.backend.update('announcements', id, patch) : DB.backend.insert('announcements', patch); };
  DB.removeAnnouncement = (id) => DB.backend.remove('announcements', id);
  DB.listMyNotifications = async () => (await DB.backend.list('notifications', { order: { col: 'created_at', asc: false } })).rows;
  DB.markNotificationRead = async (id) => DB.backend.update('notifications', id, { is_read: true });
  DB.markAllNotificationsRead = async function () {
    const rows = (await DB.listMyNotifications()).filter(n => !n.is_read);
    for (const n of rows) await DB.markNotificationRead(n.id);
    return rows.length;
  };
  DB.listAuditLogs = async function (filters = {}, page = 1) {
    if (DB.mode === 'demo') {
      let rows = DB.backend.d.audit_logs || [];
      if (filters.entity) rows = rows.filter(r => r.entity === filters.entity);
      const total = rows.length;
      return { rows: rows.slice((page - 1) * CFG.TABLE_PAGE_SIZE, page * CFG.TABLE_PAGE_SIZE), count: total };
    }
    const eq = {}; if (filters.entity) eq.entity = filters.entity;
    return DB.backend.list('audit_logs', { eq, order: { col: 'created_at', asc: false }, limit: CFG.TABLE_PAGE_SIZE, offset: (page - 1) * CFG.TABLE_PAGE_SIZE });
  };
  DB.listActivityLogs = async function (filters = {}, page = 1) {
    if (DB.mode === 'demo') {
      let rows = DB.backend.d.activity_logs || [];
      if (filters.action) rows = rows.filter(r => r.action === filters.action);
      return { rows: rows.slice((page - 1) * CFG.TABLE_PAGE_SIZE, page * CFG.TABLE_PAGE_SIZE), count: rows.length };
    }
    const eq = {}; if (filters.action) eq.action = filters.action;
    return DB.backend.list('activity_logs', { eq, order: { col: 'created_at', asc: false }, limit: CFG.TABLE_PAGE_SIZE, offset: (page - 1) * CFG.TABLE_PAGE_SIZE });
  };
  DB.getSettings = async function () {
    if (DB.mode === 'demo') return DB.backend.d.settings;
    const r = (await DB.backend.list('system_settings')).rows;
    return Object.fromEntries(r.map(x => [x.key, x.value]));
  };
  DB.saveSetting = function (key, value) {
    if (DB.mode === 'demo') { DB.backend.d.settings[key] = value; return; }
    return DB.backend.sb.from('system_settings').upsert({ key, value, updated_by: DB.user.uid }, { onConflict: 'key' });
  };

  // ---------------- PENGGUNA & PENUGASAN (admin) ----------------
  DB.listProfiles = async function (search = '', page = 1) {
    const sel = 'id, full_name, email, phone, is_active, user_roles(role_id, roles(key,label))';
    if (DB.mode === 'demo') {
      const users = [
        { id: 'user-demo-ap1', full_name: 'Dewi Ananda (Demo)', email: 'pelamar.demo@sirek.local', is_active: true, user_roles: [{ roles: { key: 'applicant', label: 'Pelamar' } }] },
        { id: 'user-demo-ap2', full_name: 'Rahmat Hidayat (Demo)', email: 'rahmat.demo@sirek.local', is_active: true, user_roles: [{ roles: { key: 'applicant', label: 'Pelamar' } }] },
        { id: 'user-demo-ap3', full_name: 'Siti Aminah (Demo)', email: 'siti.demo@sirek.local', is_active: true, user_roles: [{ roles: { key: 'applicant', label: 'Pelamar' } }] },
        { id: 'user-demo-rec1', full_name: 'Verifikator Unit A (Demo)', email: 'verifikator.demo@sirek.local', is_active: true, user_roles: [{ roles: { key: 'recruiter', label: 'Tim Rekrutmen' } }] },
        { id: 'user-demo-admin', full_name: 'Superadmin (Demo)', email: 'superadmin.demo@sirek.local', is_active: true, user_roles: [{ roles: { key: 'superadmin', label: 'Superadmin' } }] },
      ];
      const s = search.toLowerCase();
      const rows = users.filter(u => !s || u.full_name.toLowerCase().includes(s) || u.email.includes(s));
      return { rows: rows.slice((page - 1) * CFG.TABLE_PAGE_SIZE, page * CFG.TABLE_PAGE_SIZE), count: rows.length };
    }
    const r = await DB.backend.list('profiles', { order: { col: 'created_at', asc: false }, select: sel, limit: CFG.TABLE_PAGE_SIZE, offset: (page - 1) * CFG.TABLE_PAGE_SIZE });
    let rows = r.rows;
    if (search) {
      const s = search.toLowerCase();
      rows = rows.filter(u => (u.full_name || '').toLowerCase().includes(s) || (u.email || '').includes(s));
    }
    return { rows, count: r.count };
  };
  DB.setUserActive = (uid, active) => DB.backend.update('profiles', uid, { is_active: active });
  DB.addRole = async function (uid, roleKey) {
    if (DB.mode === 'demo') return;
    const role = (await DB.backend.list('roles', { eq: { key: roleKey } })).rows[0];
    if (!role) throw new Error('Peran tidak dikenal.');
    await DB.backend.insert('user_roles', { user_id: uid, role_id: role.id });
  };
  DB.removeRole = function (userRoleId) { return DB.backend.remove('user_roles', userRoleId); };
  DB.listAssignments = async function (userId) {
    const sel = 'id, user_id, period_id, unit_id, stage_scope, can_verify, can_score, profiles(full_name), recruitment_periods(name), healthcare_units(name)';
    if (DB.mode === 'demo') return DB.backend.d.assignments || [];
    return (await DB.backend.list('recruiter_assignments', userId ? { eq: { user_id: userId } } : {}, { select: sel })).rows;
  };
  DB.saveAssignment = function (id, patch) { return id ? DB.backend.update('recruiter_assignments', id, patch) : DB.backend.insert('recruiter_assignments', patch); };
  DB.removeAssignment = (id) => DB.backend.remove('recruiter_assignments', id);

  // ---------------- SANGGAHAN & BERITA ACARA ----------------
  DB.submitAppeal = (applicationId, stageCode, reason) => DB.backend.insert('selection_appeals', { application_id: applicationId, stage_code: stageCode, reason });
  DB.listAppeals = async () => {
    const sel = 'id, application_id, stage_code, reason, status, response, responded_at, applications(applicants(full_name), job_vacancies(formation_name))';
    if (DB.mode === 'demo') return DB.backend.d.appeals || [];
    return (await DB.backend.list('selection_appeals', { order: { col: 'created_at', asc: false }, select: sel })).rows;
  };
  DB.resolveAppeal = (id, patch) => DB.backend.update('selection_appeals', id, patch);
  DB.listBeritaAcara = async (periodId) => {
    if (DB.mode === 'demo') return (DB.backend.d.ba || []).filter(x => !periodId || x.period_id === periodId);
    return (await DB.backend.list('berita_acara', periodId ? { eq: { period_id: periodId }, order: { col: 'created_at', asc: false } } : { order: { col: 'created_at', asc: false } })).rows;
  };
  DB.saveBeritaAcara = function (id, patch) { return id ? DB.backend.update('berita_acara', id, patch) : DB.backend.insert('berita_acara', patch); };
  DB.removeBeritaAcara = (id) => DB.backend.remove('berita_acara', id);

  // ---------------- CBT (peserta) ----------------
  DB.findMyCbtSession = async function (application) {
    const sessions = await DB.listSessions(application.period_id);
    return sessions.find(s => s.is_published && ['aktif', 'berlangsung'].includes(s.status) &&
      (!s.vacancy_id || s.vacancy_id === application.vacancy_id)) || null;
  };
  DB.myCbtResults = async function (applicationId) {
    if (DB.mode === 'demo') return (DB.backend.d.cbt_results || []).filter(x => x.application_id === applicationId);
    return (await DB.backend.list('cbt_results', { eq: { application_id: applicationId } })).rows;
  };
  DB.myMedicalStatus = async function (applicationId) {
    if (DB.mode === 'demo') return (DB.backend.d.medical_results || []).filter(x => x.application_id === applicationId);
    return (await DB.backend.list('medical_results', { eq: { application_id: applicationId }, select: 'id, status, examination_id, created_at, medical_examinations(scheduled_at, facility)' })).rows;
  };

  // ---------------- STATISTIK DASHBOARD ----------------
  DB.adminStats = async function (periodId) {
    if (DB.mode === 'demo') {
      const apps = (DB.backend.d.applications || []).filter(a => !periodId || a.period_id === periodId);
      const byUnit = {};
      apps.forEach(a => {
        const v = DB.backend.d.vacancies.find(x => x.id === a.vacancy_id) || {};
        const u = DB.backend.d.units.find(x => x.id === v.unit_id) || {};
        byUnit[u.name || '?'] = (byUnit[u.name || '?'] || 0) + 1;
      });
      const byStatus = {};
      apps.forEach(a => byStatus[a.status] = (byStatus[a.status] || 0) + 1);
      const docs = DB.backend.d.application_documents || [];
      return {
        applicants: new Set(apps.map(a => a.applicant_id)).size,
        applications: apps.length,
        byUnit, byStatus,
        documents: docs.length,
        storageBytes: docs.reduce((s, x) => s + (x.size_bytes || 0), 0),
        cbtDone: 0, skillDone: 0, interviewDone: 0, medicalDone: 0,
      };
    }
    const eq = periodId ? { period_id: periodId } : {};
    const [apps, docs] = await Promise.all([
      DB.backend.list('applications', { eq, select: 'id, status, applicant_id, vacancy_id, job_vacancies(unit_id, healthcare_units(name))' }),
      DB.backend.list('application_documents', { eq: {}, select: 'size_bytes' }),
    ]);
    const rows = apps.rows;
    const byUnit = {}, byStatus = {};
    rows.forEach(a => {
      const name = a.job_vacancies?.healthcare_units?.name || '?';
      byUnit[name] = (byUnit[name] || 0) + 1;
      byStatus[a.status] = (byStatus[a.status] || 0) + 1;
    });
    return {
      applicants: new Set(rows.map(a => a.applicant_id)).size,
      applications: rows.length,
      byUnit, byStatus,
      documents: docs.rows.length,
      storageBytes: docs.rows.reduce((s, x) => s + (x.size_bytes || 0), 0),
    };
  };

  window.DB = DB;
})();
