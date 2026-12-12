// ============================================================
// SIREK v2 — supabase.js: lapisan data (satu-satunya sumber data).
// - SupabaseBackend: Supabase PostgreSQL + Auth + RLS (produksi).
// - Jika ?e2e=1 & harness tersedia → E2EMockBackend (fixture uji,
//   lihat e2e-mock.js — tidak pernah aktif di produksi).
// - TIDAK ADA jalur data dummy: config placeholder → layar penyiapan.
// - localStorage tidak digunakan sebagai penyimpanan data.
// ============================================================
(function () {
  const CFG = window.SIREK_CONFIG;
  const isPlaceholder = (v) => !v || String(v).includes('_PLACEHOLDER');

  const DB = { mode: null, backend: null, user: null, profile: null, roles: [], configError: null };
  DB.hasValidConfig = () => !isPlaceholder(CFG.SUPABASE_URL) && !isPlaceholder(CFG.SUPABASE_ANON_KEY);

  // ---------- SupabaseBackend ----------
  class SupabaseBackend {
    constructor(client) { this.sb = client; }

    // --- auth ---
    async signUp(email, password, fullName) {
      const { data, error } = await this.sb.auth.signUp({
        email, password,
        options: { data: { full_name: fullName }, emailRedirectTo: CFG.PROD_URL },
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
      const { error } = await this.sb.auth.resetPasswordForEmail(email, { redirectTo: CFG.PROD_URL });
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
      const apRes = await sb.from('applicants').select('id').eq('user_id', uid).maybeSingle();
      return {
        uid,
        email: sess.session.user.email,
        profile: profRes.data,
        roles,
        applicantId: apRes.data?.id || null,
      };
    }

    // --- helper generik (pagination server-side, kolom spesifik) ---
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

  // ---------- Fasad publik ----------
  DB.init = async function () {
    if (window.location.search.includes('e2e=1') && window.E2EMock) {
      DB.mode = 'e2e';
      DB.backend = window.E2EMock.createBackend();
      return DB;
    }
    if (!DB.hasValidConfig()) {
      DB.mode = 'unconfigured';
      DB.configError = 'Konfigurasi belum diisi.';
      return DB;
    }
    if (!window.supabase) {
      DB.mode = 'unconfigured';
      DB.configError = 'Pustaka Supabase gagal dimuat (periksa koneksi jaringan/CDN).';
      return DB;
    }
    DB.mode = 'supabase';
    DB.backend = new SupabaseBackend(window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY));
    return DB;
  };

  DB.isConfigured = () => DB.mode === 'supabase' || DB.mode === 'e2e';

  DB.logActivity = async function (action, entity, entityId, meta) {
    try {
      if (DB.mode === 'e2e') { DB.backend.pushLog(action, entity, entityId, meta); return; }
      await DB.backend.rpc('log_activity', { p_action: action, p_entity: entity, p_entity_id: entityId, p_meta: meta || {} });
    } catch (e) { console.warn('logActivity gagal (tidak fatal):', e.message); }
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
    const r = await DB.backend.list('applicants', { eq: { user_id: DB.user.uid } });
    return r.rows[0] || null;
  };
  DB.saveMyApplicant = async (data) => {
    const cur = await DB.getMyApplicant();
    if (cur) return DB.backend.update('applicants', cur.id, data);
    return DB.backend.insert('applicants', { user_id: DB.user.uid, ...data });
  };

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

  // ---------------- PERIODE / LOWONGAN / MASTER (publik) ----------------
  DB.listPeriodsPublic = async () => (await DB.backend.list('recruitment_periods', { order: { col: 'open_at', asc: false } })).rows;
  DB.listPeriodsAll = async () => (await DB.backend.list('recruitment_periods', { order: { col: 'created_at', asc: false } })).rows;
  DB.listVacancies = async (periodId) => {
    const sel = 'id, period_id, unit_id, profession_id, formation_name, quota, reserve_quota, qualification, job_desc, status, healthcare_units(name,code,type), healthcare_professions(name,code), recruitment_periods(name,status,open_at,close_at)';
    const r = await DB.backend.list('job_vacancies', periodId
      ? { eq: { period_id: periodId }, order: { col: 'formation_name', asc: true }, select: sel }
      : { order: { col: 'formation_name', asc: true }, select: sel });
    return r.rows;
  };
  DB.getVacancy = async (id) => (await DB.listVacancies(null)).find(v => v.id === id) || null;
  DB.getRequirements = async (vacancyId) => (await DB.backend.list('vacancy_requirements', { eq: { vacancy_id: vacancyId }, order: { col: 'created_at', asc: true } })).rows;
  DB.listUnits = async () => (await DB.backend.list('healthcare_units', { order: { col: 'name', asc: true } })).rows;
  DB.listProfessions = async () => (await DB.backend.list('healthcare_professions', { order: { col: 'name', asc: true } })).rows;
  DB.listDocumentTypes = async () => (await DB.backend.list('document_types', { order: { col: 'code', asc: true } })).rows;
  DB.listAnnouncements = async () => (await DB.backend.list('announcements', { order: { col: 'published_at', asc: false } })).rows.filter(a => a.is_published && a.show_public);
  DB.listSchedulesPublic = async (periodId) => (await DB.backend.list('selection_schedules', { eq: periodId ? { period_id: periodId } : {}, order: { col: 'start_at', asc: true } })).rows.filter(s => s.is_published);

  // ---------------- LAMARAN ----------------
  DB.myApplications = async () => {
    const sel = 'id, status, submitted_at, notes_applicant, vacancy_id, period_id, job_vacancies(formation_name, quota, healthcare_units(name), healthcare_professions(name)), recruitment_periods(name, status)';
    return (await DB.backend.list('applications', { order: { col: 'created_at', asc: false }, select: sel })).rows;
  };
  DB.createApplication = async (vacancyId) => DB.backend.insert('applications', { vacancy_id: vacancyId, applicant_user_id: DB.user.uid, status: 'draft' });
  DB.submitApplication = async (id) => DB.backend.update('applications', id, { status: 'submitted' });
  DB.cancelApplication = async (id) => DB.backend.update('applications', id, { status: 'dibatalkan' });
  DB.updateApplicationNotes = async (id, notes) => DB.backend.update('applications', id, { notes_applicant: notes });

  // ---------------- DOKUMEN (metadata; file di R2 via Worker) ----------------
  DB.listDocuments = async (applicationId) => (await DB.backend.list('application_documents', { eq: { application_id: applicationId }, order: { col: 'created_at', asc: true } })).rows;

  DB._authToken = async function () {
    const s = (await DB.backend.sb.auth.getSession()).data.session;
    return s ? s.access_token : null;
  };
  DB._workerCall = async function (method, path, body, isForm) {
    const token = await DB._authToken();
    if (!token) throw new Error('Sesi berakhir. Silakan masuk kembali.');
    const res = await fetch(CFG.WORKER_URL + path, {
      method,
      headers: { Authorization: 'Bearer ' + token, ...(isForm ? {} : { 'Content-Type': 'application/json' }) },
      body: isForm ? body : (body ? JSON.stringify(body) : undefined),
    });
    if (!res.ok) {
      let msg = 'Operasi dokumen gagal (' + res.status + ')';
      try { msg = (await res.json()).error || msg; } catch (e) { /* biarkan pesan default */ }
      throw new Error(msg);
    }
    return res.json();
  };

  DB.uploadDocument = async function (applicationId, docTypeId, file) {
    const fd = new FormData();
    fd.append('application_id', applicationId);
    fd.append('document_type_id', docTypeId);
    fd.append('file', file);
    const up = await DB._workerCall('POST', '/upload', fd, true);
    return DB.backend.insert('application_documents', {
      application_id: applicationId, document_type_id: docTypeId,
      object_key: up.object_key, file_name: file.name,
      mime_type: file.type || 'application/pdf', size_bytes: file.size,
      checksum: up.checksum,
    });
  };
  DB.replaceDocument = async function (docId, applicationId, docTypeId, file) {
    const fd = new FormData();
    fd.append('application_id', applicationId);
    fd.append('document_type_id', docTypeId);
    fd.append('replace_doc_id', docId);
    fd.append('file', file);
    const up = await DB._workerCall('POST', '/upload', fd, true);
    return DB.backend.update('application_documents', docId, {
      object_key: up.object_key, file_name: file.name, mime_type: file.type || 'application/pdf',
      size_bytes: file.size, checksum: up.checksum, version: 2, status: 'menunggu',
    });
  };
  DB.deleteDocument = async function (docId, objectKey) {
    try { await DB._workerCall('DELETE', '/delete/' + docId); }
    catch (e) { if (!/404/.test(String(e.message))) throw e; }
    return DB.backend.remove('application_documents', docId);
  };
  DB.docPreviewUrl = async function (docId) {
    const j = await DB._workerCall('GET', '/download/' + docId);
    return j.url; // signed URL R2 berumur pendek
  };

  // ---------------- VERIFIKASI (sisi tim) ----------------
  const APP_LIST_SEL = `id, status, submitted_at, applicant_id, vacancy_id, period_id,
      applicants(full_name, nik, phone, birth_date), job_vacancies(formation_name, quota, unit_id, healthcare_units(name), healthcare_professions(name)),
      verification_results(status, notes, verifier_id), selection_participants(status, gate_status, stage_id)`;
  DB.listApplications = async function (filters = {}, page = 1) {
    const eq = {};
    if (filters.periodId) eq.period_id = filters.periodId;
    if (filters.status) eq.status = filters.status;
    if (filters.vacancyId) eq.vacancy_id = filters.vacancyId;
    const r = await DB.backend.list('applications', {
      eq, order: { col: 'submitted_at', asc: false }, select: APP_LIST_SEL,
      limit: CFG.TABLE_PAGE_SIZE, offset: (page - 1) * CFG.TABLE_PAGE_SIZE,
    });
    let rows = r.rows;
    if (filters.unitId) rows = rows.filter(x => x.job_vacancies?.unit_id === filters.unitId);
    if (filters.search) {
      const s = filters.search.toLowerCase();
      rows = rows.filter(x => (x.applicants?.full_name || '').toLowerCase().includes(s) || (x.applicants?.nik || '').includes(s));
    }
    return { rows, count: r.count };
  };
  DB.getApplicationDetail = async function (appId) {
    const appRes = await DB.backend.list('applications', { eq: { id: appId }, select: APP_LIST_SEL });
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
    const cur = (await DB.backend.list('verification_results', { eq: { application_id: data.application_id } })).rows[0];
    if (cur) return DB.backend.update('verification_results', cur.id, data);
    return DB.backend.insert('verification_results', data);
  };

  // ---------------- JADWAL & PESERTA ----------------
  DB.listSchedules = async (periodId) => {
    const sel = 'id, period_id, stage_id, unit_id, vacancy_id, title, location, start_at, end_at, notes, is_published, selection_stages(code,name), healthcare_units(name)';
    return (await DB.backend.list('selection_schedules', periodId
      ? { eq: { period_id: periodId }, order: { col: 'start_at', asc: true }, select: sel }
      : { order: { col: 'start_at', asc: true }, select: sel })).rows;
  };
  DB.createSchedule = (row) => DB.backend.insert('selection_schedules', row);
  DB.updateSchedule = (id, patch) => DB.backend.update('selection_schedules', id, patch);
  DB.removeSchedule = (id) => DB.backend.remove('selection_schedules', id);
  DB.listParticipants = async function (filters = {}) {
    const sel = 'id, application_id, stage_id, schedule_id, status, gate_status, applications(applicants(full_name), job_vacancies(formation_name)), selection_stages(code,name), selection_schedules(title)';
    return (await DB.backend.list('selection_participants', { eq: filters.scheduleId ? { schedule_id: filters.scheduleId } : {}, select: sel, order: { col: 'created_at', asc: true } })).rows;
  };
  DB.inviteToSchedule = async function (scheduleId, applicationIds) {
    const sched = (await DB.backend.list('selection_schedules', { eq: { id: scheduleId } })).rows[0];
    const rows = applicationIds.map(appId => ({
      application_id: appId, stage_id: sched.stage_id, schedule_id: scheduleId, status: 'diundang',
    }));
    return DB.backend.insertMany('selection_participants', rows);
  };

  // ---------------- SKILL / WAWANCARA / KESEHATAN ----------------
  DB.listInstruments = async () => (await DB.backend.list('skill_instruments', { order: { col: 'name', asc: true } })).rows;
  DB.saveInstrument = function (id, patch) { return id ? DB.backend.update('skill_instruments', id, patch) : DB.backend.insert('skill_instruments', patch); };
  DB.listSkillAssessments = async (periodId) => (await DB.backend.list('skill_assessments', periodId ? { eq: { period_id: periodId } } : {})).rows;
  DB.saveSkillAssessment = function (id, patch) { return id ? DB.backend.update('skill_assessments', id, patch) : DB.backend.insert('skill_assessments', patch); };
  DB.listSkillScores = async (assessmentId) => (await DB.backend.list('skill_scores', { eq: { assessment_id: assessmentId } })).rows;
  DB.saveSkillScore = async function (data) {
    const rows = (await DB.backend.list('skill_scores', { eq: { assessment_id: data.assessment_id, application_id: data.application_id } })).rows;
    const cur = rows.find(x => x.assessor_id === data.assessor_id);
    if (cur) return DB.backend.update('skill_scores', cur.id, data);
    return DB.backend.insert('skill_scores', data);
  };
  DB.listInterviewAssessments = async (periodId) => (await DB.backend.list('interview_assessments', periodId ? { eq: { period_id: periodId } } : {})).rows;
  DB.saveInterviewAssessment = function (id, patch) { return id ? DB.backend.update('interview_assessments', id, patch) : DB.backend.insert('interview_assessments', patch); };
  DB.listInterviewScores = async (assessmentId) => (await DB.backend.list('interview_scores', { eq: { assessment_id: assessmentId } })).rows;
  DB.saveInterviewScore = async function (data) {
    const rows = (await DB.backend.list('interview_scores', { eq: { assessment_id: data.assessment_id, application_id: data.application_id } })).rows;
    const cur = rows.find(x => x.interviewer_id === data.interviewer_id);
    if (cur) return DB.backend.update('interview_scores', cur.id, data);
    return DB.backend.insert('interview_scores', data);
  };
  DB.listMedicalExams = async (periodId) => (await DB.backend.list('medical_examinations', periodId ? { eq: { period_id: periodId } } : {})).rows;
  DB.saveMedicalExam = function (id, patch) { return id ? DB.backend.update('medical_examinations', id, patch) : DB.backend.insert('medical_examinations', patch); };
  DB.listMedicalResults = async (examId) => (await DB.backend.list('medical_results', { eq: { examination_id: examId }, select: '*, applications(applicants(full_name), job_vacancies(formation_name))' })).rows;
  DB.saveMedicalResult = async function (data) {
    const rows = (await DB.backend.list('medical_results', { eq: { examination_id: data.examination_id } })).rows;
    const cur = rows.find(x => x.application_id === data.application_id);
    if (cur) return DB.backend.update('medical_results', cur.id, data);
    return DB.backend.insert('medical_results', data);
  };

  // ---------------- CBT ADMIN ----------------
  DB.listBanks = async () => (await DB.backend.list('cbt_question_banks', { order: { col: 'created_at', asc: false } })).rows;
  DB.saveBank = function (id, patch) { return id ? DB.backend.update('cbt_question_banks', id, patch) : DB.backend.insert('cbt_question_banks', patch); };
  DB.listQuestions = async function (bankId, page = 1) {
    return DB.backend.list('cbt_questions', {
      eq: { bank_id: bankId }, order: { col: 'created_at', asc: true },
      limit: CFG.TABLE_PAGE_SIZE, offset: (page - 1) * CFG.TABLE_PAGE_SIZE,
      select: '*, cbt_options(id,option_label,option_text,is_correct)',
    });
  };
  DB.saveQuestion = async function (data) {
    if (data.id) {
      return DB.backend.update('cbt_questions', data.id, {
        bank_id: data.bank_id, question_text: data.question_text, difficulty: data.difficulty,
        topic: data.topic, weight: data.weight, explanation: data.explanation, is_active: data.is_active,
      });
    }
    const q = await DB.backend.insert('cbt_questions', {
      bank_id: data.bank_id, question_text: data.question_text, difficulty: data.difficulty,
      topic: data.topic, weight: data.weight || 1, explanation: data.explanation,
      is_active: data.is_active !== false,
    });
    const opts = data.options.filter(o => o.text).map(o => ({ question_id: q.id, option_label: o.label, option_text: o.text, is_correct: !!o.is_correct }));
    if (opts.length) await DB.backend.insertMany('cbt_options', opts);
    return q;
  };
  DB.deactivateQuestion = (id) => DB.backend.update('cbt_questions', id, { is_active: false });
  DB.importQuestions = async function (bankId, csvRows) {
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
  DB.listSessions = async (periodId) => (await DB.backend.list('cbt_exam_sessions', periodId ? { eq: { period_id: periodId }, order: { col: 'start_at', asc: false } } : { order: { col: 'start_at', asc: false } })).rows;
  DB.saveSession = function (id, patch) { return id ? DB.backend.update('cbt_exam_sessions', id, patch) : DB.backend.insert('cbt_exam_sessions', patch); };
  DB.publishCbtResults = async (sessionId) => DB.backend.rpc('publish_cbt_results', { p_session_id: sessionId });

  // ---------------- FINALISASI & HASIL ----------------
  DB.getWeights = async (periodId) => (await DB.backend.list('assessment_weights', { eq: { period_id: periodId } })).rows[0] || null;
  DB.saveWeights = async function (patch) {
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
    return (await DB.backend.list('final_rankings', { eq: { period_id: periodId }, order: { col: 'rank', asc: true }, select: sel })).rows;
  };
  DB.listDecisions = async (periodId) => {
    const sel = 'id, application_id, decision, final_score, rank, reason, published, published_at, locked, applications(applicants(full_name), job_vacancies(formation_name))';
    return (await DB.backend.list('final_decisions', { eq: { period_id: periodId }, order: { col: 'created_at', asc: false }, select: sel })).rows;
  };

  // ---------------- PENGUMUMAN / NOTIFIKASI / LOG / SETTINGS ----------------
  DB.listAllAnnouncements = async () => (await DB.backend.list('announcements', { order: { col: 'created_at', asc: false } })).rows;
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
    const eq = {}; if (filters.entity) eq.entity = filters.entity;
    return DB.backend.list('audit_logs', { eq, order: { col: 'created_at', asc: false }, limit: CFG.TABLE_PAGE_SIZE, offset: (page - 1) * CFG.TABLE_PAGE_SIZE });
  };
  DB.listActivityLogs = async function (filters = {}, page = 1) {
    const eq = {}; if (filters.action) eq.action = filters.action;
    return DB.backend.list('activity_logs', { eq, order: { col: 'created_at', asc: false }, limit: CFG.TABLE_PAGE_SIZE, offset: (page - 1) * CFG.TABLE_PAGE_SIZE });
  };
  DB.getSettings = async function () {
    const r = (await DB.backend.list('system_settings')).rows;
    return Object.fromEntries(r.map(x => [x.key, x.value]));
  };
  DB.saveSetting = function (key, value) {
    return DB.backend.sb.from('system_settings').upsert({ key, value, updated_by: DB.user.uid }, { onConflict: 'key' });
  };

  // ---------------- PENGGUNA & PENUGASAN (admin) ----------------
  DB.listProfiles = async function (search = '', page = 1) {
    const sel = 'id, full_name, email, phone, is_active, user_roles(role_id, roles(key,label))';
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
    const role = (await DB.backend.list('roles', { eq: { key: roleKey } })).rows[0];
    if (!role) throw new Error('Peran tidak dikenal.');
    return DB.backend.insert('user_roles', { user_id: uid, role_id: role.id });
  };
  DB.removeRole = function (userRoleId) { return DB.backend.remove('user_roles', userRoleId); };
  DB.listAssignments = async function (userId) {
    const sel = 'id, user_id, period_id, unit_id, stage_scope, can_verify, can_score, profiles(full_name), recruitment_periods(name), healthcare_units(name)';
    return (await DB.backend.list('recruiter_assignments', userId ? { eq: { user_id: userId } } : {}, { select: sel })).rows;
  };
  DB.saveAssignment = function (id, patch) { return id ? DB.backend.update('recruiter_assignments', id, patch) : DB.backend.insert('recruiter_assignments', patch); };
  DB.removeAssignment = (id) => DB.backend.remove('recruiter_assignments', id);

  // ---------------- SANGGAHAN & BERITA ACARA ----------------
  DB.submitAppeal = (applicationId, stageCode, reason) => DB.backend.insert('selection_appeals', { application_id: applicationId, stage_code: stageCode, reason });
  DB.listAppeals = async () => {
    const sel = 'id, application_id, stage_code, reason, status, response, responded_at, applications(applicants(full_name), job_vacancies(formation_name))';
    return (await DB.backend.list('selection_appeals', { order: { col: 'created_at', asc: false }, select: sel })).rows;
  };
  DB.resolveAppeal = (id, patch) => DB.backend.update('selection_appeals', id, patch);
  DB.listBeritaAcara = async (periodId) => (await DB.backend.list('berita_acara', periodId ? { eq: { period_id: periodId }, order: { col: 'created_at', asc: false } } : { order: { col: 'created_at', asc: false } })).rows;
  DB.saveBeritaAcara = function (id, patch) { return id ? DB.backend.update('berita_acara', id, patch) : DB.backend.insert('berita_acara', patch); };
  DB.removeBeritaAcara = (id) => DB.backend.remove('berita_acara', id);

  // ---------------- CBT PESERTA ----------------
  DB.findMyCbtSession = async function (application) {
    const sessions = await DB.listSessions(application.period_id);
    return sessions.find(s => s.is_published && ['aktif', 'berlangsung'].includes(s.status) &&
      (!s.vacancy_id || s.vacancy_id === application.vacancy_id)) || null;
  };
  DB.myCbtResults = async function (applicationId) {
    return (await DB.backend.list('cbt_results', { eq: { application_id: applicationId } })).rows;
  };
  DB.myMedicalStatus = async function (applicationId) {
    return (await DB.backend.list('medical_results', { eq: { application_id: applicationId }, select: 'id, status, examination_id, created_at, medical_examinations(scheduled_at, facility)' })).rows;
  };

  // ---------------- STATISTIK DASHBOARD ----------------
  DB.adminStats = async function (periodId) {
    const eq = periodId ? { period_id: periodId } : {};
    const [apps, docs] = await Promise.all([
      DB.backend.list('applications', { eq, select: 'id, status, applicant_id, vacancy_id, job_vacancies(unit_id, healthcare_units(name), healthcare_professions(name))' }),
      DB.backend.list('application_documents', { select: 'size_bytes' }),
    ]);
    const rows = apps.rows;
    const byUnit = {}, byProfession = {}, byStatus = {};
    rows.forEach(a => {
      const name = a.job_vacancies?.healthcare_units?.name || '?';
      byUnit[name] = (byUnit[name] || 0) + 1;
      const prof = a.job_vacancies?.healthcare_professions?.name || '?';
      byProfession[prof] = (byProfession[prof] || 0) + 1;
      byStatus[a.status] = (byStatus[a.status] || 0) + 1;
    });
    return {
      applicants: new Set(rows.map(a => a.applicant_id)).size,
      applications: rows.length,
      byUnit, byProfession, byStatus,
      documents: docs.rows.length,
      storageBytes: docs.rows.reduce((s, x) => s + (x.size_bytes || 0), 0),
    };
  };

  window.DB = DB;
})();
