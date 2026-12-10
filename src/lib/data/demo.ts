/**
 * Adapter data MODE DEMO SIREK.
 * Seluruh data tersimpan di browser (localStorage) dan file dokumen di IndexedDB.
 * Adapter ini aktif otomatis HANYA bila environment variable Supabase tidak diisi.
 * Untuk produksi, gunakan adapter supabase.ts dengan RLS di sisi server.
 */
import type {
  AdminStats, Announcement, ApplicantDashboard, Application, ApplicationDocument, AuditLog,
  DocumentType, ExamParticipant, ExamQuestion, ExamResult, ExamSchedule,
  ExamScheduleInput, ExaminerStats, HeadStats, HealthTestResult, Institution, InterviewAssessment,
  InterviewParticipant, InterviewSchedule, ListQuery, Notification, Objection, ObjectionResponse,
  Paged, QuestionBank, RecruitmentPeriod, RecapRow, SelectionResult, SelectionStage, SystemSetting,
  UserAccount, Vacancy, VerifierStats, InterviewerStats, VerificationLog,
} from '../types';
import type { BroadcastInput, DemoAccountInfo, DataSource, DocumentAccess, ObjectionInput, UploadDocumentInput } from './types';
import { buildDemoDB, demoPlaceholderPdf, DEMO_PASSWORD, type DemoDB, type DemoUser } from './demo-seed';
import { STAGE_LABELS } from '../stages';

const DB_KEY = 'sirek_demo_db_v1';
const SESSION_KEY = 'sirek_demo_session';
const FILES_DB = 'sirek_demo_files';

/* ---------- IndexedDB untuk berkas (mensimulasikan Cloudflare R2) ---------- */
function openFilesDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(FILES_DB, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('files')) db.createObjectStore('files');
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
async function idbPut(key: string, blob: Blob): Promise<void> {
  const db = await openFilesDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction('files', 'readwrite');
    tx.objectStore('files').put(blob, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}
async function idbGet(key: string): Promise<Blob | undefined> {
  const db = await openFilesDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('files', 'readonly');
    const rq = tx.objectStore('files').get(key);
    rq.onsuccess = () => resolve(rq.result as Blob | undefined);
    rq.onerror = () => reject(rq.error);
  });
}
async function idbDelete(key: string): Promise<void> {
  try {
    const db = await openFilesDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction('files', 'readwrite');
      tx.objectStore('files').delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    /* abaikan */
  }
}

/* ---------- Utilitas ---------- */
function nowIso(): string {
  return new Date().toISOString();
}
function uid(prefix: string): string {
  const rnd = crypto.randomUUID ? crypto.randomUUID().slice(0, 8) : Math.random().toString(36).slice(2, 10);
  return `${prefix}-${Date.now().toString(36)}${rnd}`;
}
function strip(u: DemoUser): UserAccount {
  const { password: _pw, ...rest } = u;
  return rest;
}
function paginate<T>(rows: T[], q?: ListQuery): Paged<T> {
  const page = q?.page ?? 1;
  const pageSize = q?.pageSize ?? 20;
  const start = (page - 1) * pageSize;
  return { rows: rows.slice(start, start + pageSize), total: rows.length, page, pageSize };
}
function searchMatch(fields: (string | undefined)[], search?: string): boolean {
  if (!search) return true;
  const s = search.toLowerCase();
  return fields.some((f) => f && f.toLowerCase().includes(s));
}
function csvBlob(headers: string[], rows: (string | number | boolean | undefined)[][]): Blob {
  const esc = (v: string | number | boolean | undefined) => {
    const s = v === undefined || v === null ? '' : String(v);
    return `"${s.replace(/"/g, '""')}"`;
  };
  const csv = '\uFEFF' + [headers.map(esc).join(';'), ...rows.map((r) => r.map(esc).join(';'))].join('\r\n');
  return new Blob([csv], { type: 'text/csv;charset=utf-8' });
}

/* ---------- State modul ---------- */
let db: DemoDB | null = null;
const authListeners: ((u: UserAccount | null) => void)[] = [];
const blobUrlCache = new Map<string, string>();

function loadDb(): DemoDB {
  if (db) return db;
  const raw = localStorage.getItem(DB_KEY);
  if (raw) {
    try {
      db = JSON.parse(raw) as DemoDB;
      if (db.version === 1) return db;
    } catch {
      /* seed ulang */
    }
  }
  db = buildDemoDB();
  localStorage.setItem(DB_KEY, JSON.stringify(db));
  return db;
}
function saveDb(): void {
  if (db) localStorage.setItem(DB_KEY, JSON.stringify(db));
}
function currentUserId(): string | null {
  return localStorage.getItem(SESSION_KEY);
}
function me(): DemoUser | null {
  const id = currentUserId();
  if (!id) return null;
  const u = loadDb().users.find((x) => x.id === id);
  return u && u.isActive ? u : null;
}
function requireMe(): DemoUser {
  const u = me();
  if (!u) throw new Error('Sesi berakhir. Silakan masuk kembali.');
  return u;
}
function audit(action: string, entity: string, entityId: string, summary: string, before?: Record<string, unknown>, after?: Record<string, unknown>): void {
  const d = loadDb();
  const u = me();
  d.auditLogs.unshift({
    id: uid('al'), actorId: u?.id ?? 'anonim', actorName: u?.fullName ?? 'Anonim',
    actorRole: u?.roles?.[0] ?? '-', action, entity, entityId, summary,
    before, after, ip: 'demo', createdAt: nowIso(),
  });
  if (d.auditLogs.length > 500) d.auditLogs.length = 500;
  saveDb();
}
function notify(userId: string, title: string, body: string, link?: string): void {
  const d = loadDb();
  d.notifications.unshift({ id: uid('n'), userId, title, body, link, read: false, createdAt: nowIso() });
  saveDb();
}
function notifyRoles(roles: string[], title: string, body: string, link?: string): void {
  const d = loadDb();
  for (const u of d.users) {
    if (u.roles.some((r) => roles.includes(r))) notify(u.id, title, body, link);
  }
}
function activePeriod(d: DemoDB): RecruitmentPeriod {
  return d.periods.find((p) => p.status === 'active') ?? d.periods[0];
}
function settingValue(key: string, fallback: string): string {
  const s = loadDb().settings.find((x) => x.key === key);
  return s ? s.value : fallback;
}
function vacancyOf(d: DemoDB, app: Application) {
  return d.vacancies.find((v) => v.id === app.vacancyId);
}
/** Tipe dokumen yang wajib untuk sebuah lowongan (dasar + STR/PKD sesuai persyaratan) */
function requiredTypeIds(d: DemoDB, vac: Vacancy | undefined): Set<string> {
  const ids = new Set(d.documentTypes.filter((t) => t.required).map((t) => t.id));
  if (vac?.requiresStr) ids.add('dt-str');
  if (vac?.requiresPkd) ids.add('dt-pkd');
  return ids;
}
/** Hitung ulang status tahap verifikasi setelah perubahan dokumen */
function recomputeVerification(appId: string): void {
  const d = loadDb();
  const app = d.applications.find((a) => a.id === appId);
  if (!app || app.stage === 'published') return;
  const vac = vacancyOf(d, app);
  const reqIds = requiredTypeIds(d, vac);
  const docs = d.documents.filter((x) => x.applicationId === appId);
  const relevant = docs.filter((x) => reqIds.has(x.typeId));
  const before = app.stageStatus;
  if (relevant.length < reqIds.size) {
    app.stageStatus = 'in_review';
  } else if (relevant.some((x) => x.status === 'rejected')) {
    app.stageStatus = 'failed';
    app.overallStatus = 'failed';
  } else if (relevant.some((x) => x.status === 'fix_required')) {
    app.stageStatus = 'fix_required';
  } else if (relevant.every((x) => x.status === 'verified')) {
    app.stageStatus = 'passed';
  }
  if (before !== app.stageStatus) {
    saveDb();
    const labels: Record<string, string> = {
      passed: 'Verifikasi berkas selesai: seluruh dokumen terverifikasi.',
      failed: 'Verifikasi berkas: dinyatakan tidak memenuhi persyaratan administrasi.',
      fix_required: 'Dokumen perlu diperbaiki sesuai catatan verifikator.',
      in_review: 'Berkas sedang dalam proses verifikasi.',
    };
    notify(app.applicantId, 'Status verifikasi diperbarui', labels[app.stageStatus] ?? 'Status berkas diperbarui.', '/app/verification');
  } else {
    saveDb();
  }
}
function upsertSelectionResult(app: Application, stage: SelectionResult['stage'], score: number, passed: boolean): void {
  const d = loadDb();
  const existing = d.selectionResults.find((r) => r.applicationId === app.id && r.stage === stage);
  if (existing) {
    existing.score = score;
    existing.passed = passed;
  } else {
    d.selectionResults.push({
      id: uid('sr'), applicationId: app.id, applicantName: app.applicantName,
      registrationNumber: app.registrationNumber, stage, score, passed, createdAt: nowIso(),
    });
  }
  saveDb();
}

/* ---------- Adapter ---------- */
export const demoSource: DataSource = {
  mode: 'demo',

  /* Autentikasi */
  async signIn(email, password) {
    const d = loadDb();
    const u = d.users.find((x) => x.email.toLowerCase() === email.trim().toLowerCase());
    if (!u || u.password !== password) throw new Error('Email atau kata sandi salah.');
    if (!u.isActive) throw new Error('Akun Anda dinonaktifkan. Hubungi administrator.');
    u.lastLoginAt = nowIso();
    localStorage.setItem(SESSION_KEY, u.id);
    saveDb();
    audit('login', 'auth', u.id, 'Masuk ke sistem');
    const acc = strip(u);
    authListeners.forEach((cb) => cb(acc));
    return acc;
  },
  async signUp(email, password, fullName) {
    const d = loadDb();
    if (password.length < 8) throw new Error('Kata sandi minimal 8 karakter.');
    if (d.users.some((x) => x.email.toLowerCase() === email.trim().toLowerCase())) {
      throw new Error('Email sudah terdaftar. Silakan masuk atau gunakan email lain.');
    }
    const u: DemoUser = {
      id: uid('u'), email: email.trim().toLowerCase(), fullName: fullName.trim(), phone: '',
      roles: ['applicant'], isActive: true, createdAt: nowIso(),
      password,
      applicant: {
        nik: '', placeOfBirth: '', dateOfBirth: '', gender: 'L', religion: '', maritalStatus: '',
        address: '', city: '', province: '', education: '', university: '', major: '',
        graduationYear: new Date().getFullYear(), workExperienceYears: 0,
      },
    };
    d.users.push(u);
    saveDb();
    audit('create_account', 'user', u.id, `Registrasi akun baru: ${u.fullName}`);
    localStorage.setItem(SESSION_KEY, u.id);
    const acc = strip(u);
    authListeners.forEach((cb) => cb(acc));
    return acc;
  },
  async signOut() {
    const u = me();
    if (u) audit('logout', 'auth', u.id, 'Keluar dari sistem');
    localStorage.removeItem(SESSION_KEY);
    authListeners.forEach((cb) => cb(null));
  },
  async getSession() {
    return me() ? strip(me()!) : null;
  },
  onAuthChange(cb) {
    authListeners.push(cb);
    return () => {
      const i = authListeners.indexOf(cb);
      if (i >= 0) authListeners.splice(i, 1);
    };
  },
  listDemoAccounts() {
    const d = loadDb();
    const staff = d.users.filter((u) => !u.roles.includes('applicant'));
    const samples = d.users.filter((u) => u.roles.includes('applicant')).slice(0, 3);
    return [...staff, ...samples].map((u) => ({
      email: u.email,
      fullName: u.fullName,
      roles: u.roles,
      roleLabel: u.roles.map((r) => ({ applicant: 'Pelamar', verifier: 'Verifikator', examiner: 'Tim Penguji', interviewer: 'Pewawancara', head: 'Kepala Dinas', admin: 'Super Admin' })[r]).join(', '),
    }));
  },
  async demoReset() {
    localStorage.removeItem(DB_KEY);
    localStorage.removeItem(SESSION_KEY);
    db = null;
    try {
      const dbs = await indexedDB.databases?.();
      if (dbs?.some((x) => x.name === FILES_DB)) {
        await new Promise<void>((resolve) => {
          const rq = indexedDB.deleteDatabase(FILES_DB);
          rq.onsuccess = rq.onerror = () => resolve();
        });
      }
    } catch {
      /* abaikan */
    }
    loadDb();
  },

  /* Akun */
  async updateMyProfile(patch) {
    const u = requireMe();
    if (patch.fullName !== undefined) u.fullName = patch.fullName;
    if (patch.phone !== undefined) u.phone = patch.phone;
    if (patch.applicant && u.applicant) Object.assign(u.applicant, patch.applicant);
    saveDb();
    audit('update', 'user', u.id, 'Memperbarui profil akun');
    return strip(u);
  },
  async changeMyPassword(currentPassword, newPassword) {
    const u = requireMe();
    if (u.password !== currentPassword) throw new Error('Kata sandi saat ini salah.');
    if (newPassword.length < 8) throw new Error('Kata sandi baru minimal 8 karakter.');
    u.password = newPassword;
    saveDb();
    audit('update', 'user', u.id, 'Mengubah kata sandi');
  },

  /* Notifikasi */
  async listMyNotifications(q) {
    const u = requireMe();
    const rows = loadDb().notifications.filter((n) => n.userId === u.id);
    return paginate(rows, q);
  },
  async unreadNotificationCount() {
    const u = me();
    if (!u) return 0;
    return loadDb().notifications.filter((n) => n.userId === u.id && !n.read).length;
  },
  async markNotificationRead(id) {
    const d = loadDb();
    const n = d.notifications.find((x) => x.id === id);
    if (n) n.read = true;
    saveDb();
  },
  async markAllNotificationsRead() {
    const u = requireMe();
    for (const n of loadDb().notifications) if (n.userId === u.id) n.read = true;
    saveDb();
  },
  async broadcastNotification(input) {
    requireMe();
    const d = loadDb();
    let targets: string[] = [];
    if (input.audience === 'individual') targets = input.targetUserIds ?? [];
    else if (input.audience === 'all') targets = d.users.map((u) => u.id);
    else if (input.audience === 'applicants') targets = d.users.filter((u) => u.roles.includes('applicant')).map((u) => u.id);
    else if (input.audience === 'staff') targets = d.users.filter((u) => !u.roles.includes('applicant')).map((u) => u.id);
    else if (input.audience === 'by_period') {
      const ids = new Set(d.applications.filter((a) => a.periodId === input.targetUserIds?.[0]).map((a) => a.applicantId));
      targets = [...ids];
    }
    for (const t of targets) notify(t, input.title, input.body, input.link);
    audit('broadcast', 'notification', '-', `Mengirim notifikasi ke ${targets.length} penerima: ${input.title}`);
  },

  /* Dashboard pelamar */
  async getApplicantDashboard() {
    const u = requireMe();
    const d = loadDb();
    const apps = d.applications.filter((a) => a.applicantId === u.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const app = apps[0];
    const docs = app ? d.documents.filter((x) => x.applicationId === app.id) : [];
    const stageOrder: Application['stage'][] = ['registration', 'verification', 'objection', 'cbt', 'health', 'interview', 'recap', 'approval', 'published'];
    const timeline: ApplicantDashboard['timeline'] = stageOrder.map((s) => {
      if (!app) return { stage: s, label: STAGE_LABELS[s], status: 'pending' as const };
      const idx = stageOrder.indexOf(s);
      const curIdx = stageOrder.indexOf(app.stage);
      let status: ApplicantDashboard['timeline'][number]['status'] = 'pending';
      if (idx < curIdx) status = 'passed';
      else if (idx === curIdx) status = app.stageStatus;
      return { stage: s, label: STAGE_LABELS[s], status, at: idx <= curIdx ? app.createdAt : undefined };
    });
    let upcoming: ApplicantDashboard['upcomingSchedule'] | undefined;
    if (app && app.stageStatus !== 'failed') {
      const myExams = d.examParticipants.filter((x) => x.applicationId === app.id && x.status !== 'completed');
      const myHealth = d.healthTests.filter((x) => x.applicationId === app.id);
      const myIv = d.interviewParticipants.filter((x) => x.applicationId === app.id && x.status !== 'done');
      if (myExams.length > 0) {
        const s = d.examSchedules.find((x) => x.id === myExams[0].scheduleId);
        if (s) upcoming = { type: 'cbt', title: s.name, at: s.startAt, location: s.location };
      } else if (myIv.length > 0) {
        const s = d.interviewSchedules.find((x) => x.id === myIv[0].scheduleId);
        if (s) upcoming = { type: 'interview', title: s.name, at: myIv[0].slotStart, location: s.location };
      } else if (app.stage === 'verification' && app.stageStatus === 'passed') {
        const ex = d.examSchedules.find((x) => x.status !== 'completed' && x.vacancyId === app.vacancyId);
        if (ex) upcoming = { type: 'cbt', title: ex.name, at: ex.startAt, location: ex.location };
      } else if (myHealth.length === 0 && app.stage === 'cbt' && app.stageStatus === 'passed') {
        upcoming = { type: 'health', title: 'Tes Kesehatan (akan dijadwalkan)', at: '', location: 'Akan diumumkan' };
      }
    }
    const unread = d.notifications.filter((n) => n.userId === u.id && !n.read).length;
    const anns = d.announcements
      .filter((a) => a.status === 'published' && (a.audience.length === 0 || a.audience.some((r) => u.roles.includes(r))))
      .sort((a, b) => (b.publishedAt ?? '').localeCompare(a.publishedAt ?? ''))
      .slice(0, 3);
    return {
      hasApplication: Boolean(app),
      application: app,
      documentSummary: {
        total: docs.length,
        verified: docs.filter((x) => x.status === 'verified').length,
        rejected: docs.filter((x) => x.status === 'rejected').length,
        fixRequired: docs.filter((x) => x.status === 'fix_required').length,
        uploaded: docs.filter((x) => x.status === 'uploaded').length,
      },
      timeline,
      upcomingSchedule: upcoming,
      unreadNotifications: unread,
      announcements: anns,
    };
  },

  /* Statistik staf */
  async getVerifierStats() {
    loadDb();
    const pending = db!.documents.filter((x) => x.status === 'uploaded');
    const today = nowIso().slice(0, 10);
    const byVacancy = new Map<string, number>();
    for (const doc of pending) {
      const app = db!.applications.find((a) => a.id === doc.applicationId);
      const label = app?.vacancyCode ?? '-';
      byVacancy.set(label, (byVacancy.get(label) ?? 0) + 1);
    }
    return {
      pendingQueue: pending.length,
      reviewedToday: db!.verificationLogs.filter((v) => v.createdAt.slice(0, 10) === today).length,
      approvedDocs: db!.documents.filter((x) => x.status === 'verified').length,
      rejectedDocs: db!.documents.filter((x) => x.status === 'rejected').length,
      fixRequiredDocs: db!.documents.filter((x) => x.status === 'fix_required').length,
      objectionsOpen: db!.objections.filter((o) => o.status === 'submitted' || o.status === 'in_review').length,
      queueByVacancy: [...byVacancy.entries()].map(([label, value]) => ({ label, value })),
    };
  },
  async getExaminerStats() {
    loadDb();
    const scored = db!.examResults;
    return {
      totalBanks: db!.banks.length,
      totalQuestions: db!.questions.length,
      activeSchedules: db!.examSchedules.filter((s) => s.status === 'scheduled' || s.status === 'ongoing').length,
      completedSchedules: db!.examSchedules.filter((s) => s.status === 'completed').length,
      participantsTotal: db!.examParticipants.length,
      participantsPassed: scored.filter((r) => r.passed).length,
      avgScore: scored.length ? Math.round(scored.reduce((s, r) => s + r.totalScore, 0) / scored.length) : 0,
      scheduleRecap: db!.examSchedules.map((s) => ({
        label: s.name,
        passed: db!.examResults.filter((r) => r.scheduleName === s.name && r.passed).length,
        failed: db!.examResults.filter((r) => r.scheduleName === s.name && !r.passed).length,
      })),
    };
  },
  async getInterviewerStats() {
    const u = requireMe();
    const d = loadDb();
    const mySchedules = d.interviewSchedules.filter((s) => s.panelMembers.includes(u.fullName));
    const ids = new Set(mySchedules.map((s) => s.id));
    const myParts = d.interviewParticipants.filter((p) => ids.has(p.scheduleId));
    const mine = d.interviewAssessments.filter((a) => a.interviewerId === u.id);
    return {
      upcomingSchedules: mySchedules.filter((s) => s.status === 'scheduled' || s.status === 'ongoing').length,
      assignedParticipants: myParts.length,
      assessedByMe: mine.length,
      pendingAssessment: myParts.filter((p) => p.status === 'waiting').length,
      avgScore: mine.length ? Math.round(mine.reduce((s, a) => s + a.totalScore, 0) / mine.length) : 0,
    };
  },
  async getHeadStats() {
    loadDb();
    const per = activePeriod(db!);
    const apps = db!.applications.filter((a) => a.periodId === per.id);
    const examPassed = db!.examResults.filter((r) => r.passed).length;
    const healthPassed = db!.healthTests.filter((h) => h.passed).length;
    const interviewDone = apps.filter((a) => a.stage === 'interview' || ['recap', 'approval', 'published'].includes(a.stage)).length;
    const finalPassed = apps.filter((a) => a.overallStatus === 'passed' || a.overallStatus === 'published').length;
    const published = apps.filter((a) => a.overallStatus === 'published').length;
    const quotaTotal = db!.vacancies.filter((v) => v.periodId === per.id).reduce((s, v) => s + v.quota, 0);
    const funnel = [
      { label: 'Pendaftar', value: apps.length },
      { label: 'Lolos Verifikasi', value: apps.filter((a) => a.stage !== 'registration' && a.stageStatus !== 'failed' && a.stage !== 'verification').length + apps.filter((a) => a.stage === 'verification' && a.stageStatus === 'passed').length },
      { label: 'Peserta CBT', value: db!.examParticipants.length },
      { label: 'Tes Kesehatan', value: db!.healthTests.length },
      { label: 'Wawancara', value: interviewDone },
      { label: 'Final', value: finalPassed },
      { label: 'Publikasi', value: published },
    ];
    return {
      totalApplicants: apps.length,
      totalVacancies: db!.vacancies.filter((v) => v.periodId === per.id).length,
      quotaTotal,
      passedVerification: funnel[1].value,
      examParticipants: db!.examParticipants.length,
      examPassed,
      interviewParticipants: db!.interviewParticipants.length,
      healthPassed,
      finalPassed,
      publishedCount: published,
      graduationRate: apps.length ? Math.round((finalPassed / apps.length) * 100) : 0,
      stageFunnel: funnel,
      vacancyRecap: db!.vacancies.filter((v) => v.periodId === per.id).map((v) => ({
        label: `${v.code} ${v.title}`,
        applicants: v.applicantCount,
        quota: v.quota,
      })),
    };
  },
  async getAdminStats() {
    loadDb();
    const recent = db!.auditLogs.slice(0, 8);
    const byVac = new Map<string, number>();
    for (const a of db!.applications) byVac.set(a.vacancyCode, (byVac.get(a.vacancyCode) ?? 0) + 1);
    const funnel = [
      { label: 'Pendaftar', value: db!.applications.length },
      { label: 'Verifikasi', value: db!.applications.filter((a) => a.stage !== 'registration').length },
      { label: 'CBT', value: db!.examParticipants.length },
      { label: 'Wawancara', value: db!.interviewParticipants.length },
      { label: 'Final', value: db!.applications.filter((a) => a.overallStatus === 'passed' || a.overallStatus === 'published').length },
    ];
    return {
      totalApplicants: db!.users.filter((u) => u.roles.includes('applicant')).length,
      totalVacancies: db!.vacancies.length,
      totalUsers: db!.users.length,
      totalDocuments: db!.documents.length,
      pendingDocuments: db!.documents.filter((x) => x.status === 'uploaded').length,
      passedVerification: db!.applications.filter((a) => a.stage === 'verification' && a.stageStatus === 'passed').length + db!.applications.filter((a) => !['registration', 'verification'].includes(a.stage)).length,
      examParticipants: db!.examParticipants.length,
      interviewParticipants: db!.interviewParticipants.length,
      graduationRate: db!.applications.length
        ? Math.round((db!.applications.filter((a) => a.overallStatus === 'passed' || a.overallStatus === 'published').length / db!.applications.length) * 100)
        : 0,
      vacanciesTop: [...byVac.entries()].map(([label, value]) => ({ label, value })),
      stageFunnel: funnel,
      recentActivity: recent,
    };
  },

  /* Pengguna (admin) */
  async listUsers(q) {
    const d = loadDb();
    let rows = [...d.users];
    const role = q?.filters?.role as string | undefined;
    if (role && role !== 'all') rows = rows.filter((u) => u.roles.includes(role as UserAccount['roles'][number]));
    const status = q?.filters?.isActive as string | undefined;
    if (status === 'active') rows = rows.filter((u) => u.isActive);
    if (status === 'inactive') rows = rows.filter((u) => !u.isActive);
    rows = rows.filter((u) => searchMatch([u.fullName, u.email, u.phone], q?.search));
    rows.sort((a, b) => a.fullName.localeCompare(b.fullName));
    return paginate(rows, q);
  },
  async createUserAccount(input) {
    requireMe();
    const d = loadDb();
    if (d.users.some((u) => u.email.toLowerCase() === input.email.toLowerCase())) throw new Error('Email sudah digunakan.');
    const u: DemoUser = {
      id: uid('u'), email: input.email.toLowerCase().trim(), fullName: input.fullName,
      phone: input.phone ?? '', roles: input.roles as UserAccount['roles'], isActive: true,
      createdAt: nowIso(), password: input.password,
    };
    d.users.push(u);
    saveDb();
    audit('create', 'user', u.id, `Menambahkan pengguna ${u.fullName} (${u.roles.join(', ')})`);
    return strip(u);
  },
  async updateUserAccount(id, patch) {
    requireMe();
    const d = loadDb();
    const u = d.users.find((x) => x.id === id);
    if (!u) throw new Error('Pengguna tidak ditemukan.');
    const before = { fullName: u.fullName, roles: [...u.roles], isActive: u.isActive };
    if (patch.fullName !== undefined) u.fullName = patch.fullName;
    if (patch.phone !== undefined) u.phone = patch.phone;
    if (patch.roles !== undefined) u.roles = patch.roles as UserAccount['roles'];
    if (patch.isActive !== undefined) u.isActive = patch.isActive;
    saveDb();
    audit('update', 'user', u.id, `Memperbarui pengguna ${u.fullName}`, before, { fullName: u.fullName, roles: u.roles, isActive: u.isActive });
    return strip(u);
  },
  async deleteUserAccount(id) {
    const cur = requireMe();
    if (cur.id === id) throw new Error('Tidak dapat menghapus akun sendiri.');
    const d = loadDb();
    const u = d.users.find((x) => x.id === id);
    if (!u) throw new Error('Pengguna tidak ditemukan.');
    d.users = d.users.filter((x) => x.id !== id);
    d.notifications = d.notifications.filter((n) => n.userId !== id);
    saveDb();
    audit('delete', 'user', id, `Menghapus pengguna ${u.fullName}`);
  },

  /* Instansi */
  async listInstitutions(q) {
    const d = loadDb();
    const rows = d.institutions.filter((i) => searchMatch([i.name, i.code, i.type], q?.search));
    return paginate(rows, q);
  },
  async saveInstitution(input) {
    requireMe();
    const d = loadDb();
    if (input.id) {
      const inst = d.institutions.find((i) => i.id === input.id);
      if (!inst) throw new Error('Instansi tidak ditemukan.');
      Object.assign(inst, input);
      saveDb();
      audit('update', 'institution', inst.id, `Memperbarui instansi ${inst.name}`);
      return inst;
    }
    const inst: Institution = {
      id: uid('ins'), code: input.code ?? '', name: input.name, type: input.type ?? 'Dinas',
      address: input.address ?? '', phone: input.phone, createdAt: nowIso(),
    };
    d.institutions.push(inst);
    saveDb();
    audit('create', 'institution', inst.id, `Menambahkan instansi ${inst.name}`);
    return inst;
  },
  async deleteInstitution(id) {
    requireMe();
    const d = loadDb();
    if (d.vacancies.some((v) => v.institutionId === id)) throw new Error('Instansi masih memiliki lowongan aktif dan tidak dapat dihapus.');
    const inst = d.institutions.find((i) => i.id === id);
    d.institutions = d.institutions.filter((i) => i.id !== id);
    saveDb();
    audit('delete', 'institution', id, `Menghapus instansi ${inst?.name ?? id}`);
  },

  /* Periode & tahapan */
  async listPeriods(q) {
    const d = loadDb();
    const rows = d.periods.filter((p) => searchMatch([p.name], q?.search));
    rows.sort((a, b) => b.startDate.localeCompare(a.startDate));
    return paginate(rows, q);
  },
  async savePeriod(input) {
    requireMe();
    const d = loadDb();
    if (input.id) {
      const per = d.periods.find((x) => x.id === input.id);
      if (!per) throw new Error('Periode tidak ditemukan.');
      Object.assign(per, input);
      saveDb();
      audit('update', 'period', per.id, `Memperbarui periode ${per.name}`);
      return per;
    }
    const per: RecruitmentPeriod = {
      id: uid('per'), name: input.name, startDate: input.startDate ?? '', endDate: input.endDate ?? '',
      objectionDeadline: input.objectionDeadline ?? '', status: input.status ?? 'draft', createdAt: nowIso(),
    };
    d.periods.push(per);
    saveDb();
    audit('create', 'period', per.id, `Menambahkan periode ${per.name}`);
    return per;
  },
  async deletePeriod(id) {
    requireMe();
    const d = loadDb();
    if (d.vacancies.some((v) => v.periodId === id)) throw new Error('Periode masih memiliki lowongan dan tidak dapat dihapus.');
    const per = d.periods.find((x) => x.id === id);
    d.periods = d.periods.filter((x) => x.id !== id);
    d.stages = d.stages.filter((s) => s.periodId !== id);
    saveDb();
    audit('delete', 'period', id, `Menghapus periode ${per?.name ?? id}`);
  },
  async activatePeriod(id) {
    requireMe();
    const d = loadDb();
    for (const p of d.periods) p.status = p.id === id ? 'active' : p.status === 'active' ? 'closed' : p.status;
    saveDb();
    audit('update', 'period', id, `Mengaktifkan periode rekrutmen`);
  },
  async listStages(periodId) {
    return loadDb().stages.filter((s) => s.periodId === periodId).sort((a, b) => a.order - b.order);
  },
  async saveStage(input) {
    requireMe();
    const d = loadDb();
    if (input.id) {
      const st = d.stages.find((s) => s.id === input.id);
      if (!st) throw new Error('Tahapan tidak ditemukan.');
      Object.assign(st, input);
      saveDb();
      audit('update', 'selection_stage', st.id, `Memperbarui tahapan ${st.name}`);
      return st;
    }
    const st: SelectionStage = {
      id: uid('st'), periodId: input.periodId, order: input.order ?? d.stages.filter((s) => s.periodId === input.periodId).length + 1,
      code: input.code ?? uid('code'), name: input.name, enabled: input.enabled ?? true, weight: input.weight ?? 0,
    };
    d.stages.push(st);
    saveDb();
    audit('create', 'selection_stage', st.id, `Menambahkan tahapan ${st.name}`);
    return st;
  },
  async deleteStage(id) {
    requireMe();
    const d = loadDb();
    d.stages = d.stages.filter((s) => s.id !== id);
    saveDb();
    audit('delete', 'selection_stage', id, 'Menghapus tahapan seleksi');
  },

  /* Lowongan */
  async listVacancies(q) {
    const d = loadDb();
    let rows = [...d.vacancies];
    const f = q?.filters ?? {};
    if (f.periodId && f.periodId !== 'all') rows = rows.filter((v) => v.periodId === f.periodId);
    if (f.institutionId && f.institutionId !== 'all') rows = rows.filter((v) => v.institutionId === f.institutionId);
    if (f.status && f.status !== 'all') rows = rows.filter((v) => v.status === f.status);
    if (f.assignmentType && f.assignmentType !== 'all') rows = rows.filter((v) => v.assignmentType === f.assignmentType);
    rows = rows.filter((v) => searchMatch([v.title, v.code, v.institutionName], q?.search));
    rows.sort((a, b) => a.code.localeCompare(b.code));
    return paginate(rows, q);
  },
  async getVacancy(id) {
    const v = loadDb().vacancies.find((x) => x.id === id);
    if (!v) throw new Error('Lowongan tidak ditemukan.');
    return v;
  },
  async saveVacancy(input) {
    requireMe();
    const d = loadDb();
    const inst = d.institutions.find((i) => i.id === input.institutionId);
    const per = d.periods.find((p) => p.id === input.periodId);
    if (!inst || !per) throw new Error('Instansi atau periode tidak valid.');
    if (input.id) {
      const vac = d.vacancies.find((v) => v.id === input.id);
      if (!vac) throw new Error('Lowongan tidak ditemukan.');
      const before = { status: vac.status, quota: vac.quota, closeDate: vac.closeDate };
      Object.assign(vac, input, {
        institutionName: inst.name, institutionCode: inst.code, periodName: per.name,
      });
      saveDb();
      audit('update', 'vacancy', vac.id, `Memperbarui lowongan ${vac.code} - ${vac.title}`, before, { status: vac.status, quota: vac.quota, closeDate: vac.closeDate });
      return vac;
    }
    const vac: Vacancy = {
      id: uid('vac'), code: input.code ?? `VAC-${new Date().getFullYear()}-${String(d.vacancies.length + 1).padStart(2, '0')}`,
      title: input.title, description: input.description ?? '', institutionId: inst.id, institutionName: inst.name,
      institutionCode: inst.code, periodId: per.id, periodName: per.name,
      assignmentType: input.assignmentType ?? 'umum', quota: input.quota, applicantCount: 0,
      requiresStr: input.requiresStr ?? false, requiresPkd: input.requiresPkd ?? false,
      educationLevel: input.educationLevel ?? '', status: input.status ?? 'draft',
      openDate: input.openDate ?? '', closeDate: input.closeDate ?? '', createdAt: nowIso(),
    };
    d.vacancies.push(vac);
    saveDb();
    audit('create', 'vacancy', vac.id, `Membuat lowongan ${vac.code} - ${vac.title}`);
    return vac;
  },
  async deleteVacancy(id) {
    requireMe();
    const d = loadDb();
    if (d.applications.some((a) => a.vacancyId === id)) throw new Error('Lowongan sudah memiliki pendaftar dan tidak dapat dihapus.');
    const vac = d.vacancies.find((v) => v.id === id);
    d.vacancies = d.vacancies.filter((v) => v.id !== id);
    saveDb();
    audit('delete', 'vacancy', id, `Menghapus lowongan ${vac?.title ?? id}`);
  },

  /* Pendaftaran pelamar */
  async listOpenVacancies(q) {
    const d = loadDb();
    let rows = d.vacancies.filter((v) => v.status === 'open' && v.periodId === activePeriod(d).id);
    rows = rows.filter((v) => searchMatch([v.title, v.code, v.institutionName], q?.search));
    const f = q?.filters ?? {};
    if (f.assignmentType && f.assignmentType !== 'all') rows = rows.filter((v) => v.assignmentType === f.assignmentType);
    rows.sort((a, b) => a.closeDate.localeCompare(b.closeDate));
    return paginate(rows, q);
  },
  async applyToVacancy(vacancyId) {
    const u = requireMe();
    const d = loadDb();
    const vac = d.vacancies.find((v) => v.id === vacancyId);
    if (!vac) throw new Error('Lowongan tidak ditemukan.');
    if (vac.status !== 'open') throw new Error('Lowongan sudah ditutup.');
    const per = d.periods.find((p) => p.id === vac.periodId);
    if (!per || per.status !== 'active') throw new Error('Periode rekrutmen tidak aktif.');
    if (new Date() > new Date(vac.closeDate + 'T23:59:59')) throw new Error('Masa pendaftaran lowongan ini telah berakhir.');
    if (vac.requiresStr && !(u.applicant?.strNumber)) {
      throw new Error('Lowongan ini mensyaratkan STR. Lengkapi nomor STR pada biodata terlebih dahulu.');
    }
    if (d.applications.some((a) => a.applicantId === u.id && a.vacancyId === vacancyId)) {
      throw new Error('Anda sudah terdaftar pada lowongan ini.');
    }
    const app: Application = {
      id: uid('app'), registrationNumber: `REG-${new Date().getFullYear()}-${String(d.applications.length + 1).padStart(4, '0')}`,
      applicantId: u.id, applicantName: u.fullName, applicantEmail: u.email,
      vacancyId: vac.id, vacancyCode: vac.code, vacancyTitle: vac.title, assignmentType: vac.assignmentType,
      institutionId: vac.institutionId, institutionName: vac.institutionName, institutionCode: vac.institutionCode,
      periodId: vac.periodId, periodName: vac.periodName, stage: 'registration', stageStatus: 'in_review',
      overallStatus: 'in_process', submittedAt: nowIso(), createdAt: nowIso(),
    };
    d.applications.push(app);
    vac.applicantCount += 1;
    saveDb();
    audit('create', 'application', app.id, `Mendaftar lowongan ${vac.title}`);
    notify(u.id, 'Pendaftaran diterima', `Pendaftaran Anda pada lowongan ${vac.title} telah diterima dengan nomor ${app.registrationNumber}. Lengkapi dokumen persyaratan.`, '/app/documents');
    notifyRoles(['verifier'], 'Pendaftar baru', `${u.fullName} mendaftar pada lowongan ${vac.title}.`, '/verify/applicants');
    return app;
  },
  async listMyApplications() {
    const u = requireMe();
    return loadDb().applications.filter((a) => a.applicantId === u.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },
  async getMyApplication(applicationId) {
    const u = requireMe();
    const app = loadDb().applications.find((a) => a.id === applicationId && a.applicantId === u.id);
    if (!app) throw new Error('Pendaftaran tidak ditemukan.');
    return app;
  },

  /* Dokumen */
  async listDocumentTypes() {
    return loadDb().documentTypes;
  },
  async uploadDocument({ applicationId, typeId, file }) {
    const u = requireMe();
    const d = loadDb();
    const app = d.applications.find((a) => a.id === applicationId && a.applicantId === u.id);
    if (!app) throw new Error('Pendaftaran tidak ditemukan.');
    if (!['registration', 'verification'].includes(app.stage) && !(app.stage === 'verification')) {
      throw new Error('Anda tidak dapat mengunggah dokumen pada tahap ini.');
    }
    const type = d.documentTypes.find((t) => t.id === typeId);
    if (!type) throw new Error('Jenis dokumen tidak valid.');
    if (!type.allowedMimes.includes(file.type)) {
      throw new Error(`Format berkas tidak didukung. Gunakan: ${type.allowedMimes.join(', ')}.`);
    }
    if (file.size > type.maxSizeMb * 1024 * 1024) {
      throw new Error(`Ukuran berkas melebihi batas ${type.maxSizeMb} MB.`);
    }
    const objectKey = `demo/${app.id}/${type.code.toLowerCase()}/${uid('f')}.${file.name.split('.').pop() ?? 'bin'}`;
    await idbPut(objectKey, file);
    const doc: ApplicationDocument = {
      id: uid('doc'), applicationId: app.id, applicantId: u.id, applicantName: u.fullName,
      typeId: type.id, typeName: type.name, objectKey, fileName: file.name, mimeType: file.type,
      sizeBytes: file.size, status: 'uploaded', uploadedAt: nowIso(),
    };
    d.documents.push(doc);
    if (app.stage === 'registration') {
      app.stage = 'verification';
      app.stageStatus = 'in_review';
    }
    saveDb();
    audit('upload', 'document', doc.id, `Mengunggah dokumen ${type.name} (${app.registrationNumber})`);
    notify(u.id, 'Dokumen diunggah', `${type.name} berhasil diunggah dan menunggu verifikasi.`, '/app/verification');
    return doc;
  },
  async replaceDocument(documentId, file) {
    const u = requireMe();
    const d = loadDb();
    const doc = d.documents.find((x) => x.id === documentId);
    if (!doc || doc.applicantId !== u.id) throw new Error('Dokumen tidak ditemukan.');
    if (doc.status === 'verified') throw new Error('Dokumen yang sudah terverifikasi tidak dapat diganti. Hubungi verifikator.');
    const type = d.documentTypes.find((t) => t.id === doc.typeId);
    if (type && !type.allowedMimes.includes(file.type)) throw new Error(`Format berkas tidak didukung. Gunakan: ${type.allowedMimes.join(', ')}.`);
    if (type && file.size > type.maxSizeMb * 1024 * 1024) throw new Error(`Ukuran berkas melebihi batas ${type.maxSizeMb} MB.`);
    const oldKey = doc.objectKey;
    doc.objectKey = `demo/${doc.applicationId}/${doc.typeId.toLowerCase()}/${uid('f')}.${file.name.split('.').pop() ?? 'bin'}`;
    doc.fileName = file.name;
    doc.mimeType = file.type;
    doc.sizeBytes = file.size;
    doc.status = 'uploaded';
    doc.notes = undefined;
    doc.verifiedAt = undefined;
    doc.verifiedByName = undefined;
    doc.uploadedAt = nowIso();
    await idbPut(doc.objectKey, file);
    if (oldKey.startsWith('demo/')) await idbDelete(oldKey);
    blobUrlCache.delete(oldKey);
    saveDb();
    audit('upload', 'document', doc.id, `Mengganti dokumen ${doc.typeName} (${doc.applicantName})`);
    recomputeVerification(doc.applicationId);
    notify(u.id, 'Dokumen diperbarui', `${doc.typeName} berhasil diperbarui dan menunggu verifikasi ulang.`, '/app/verification');
    return doc;
  },
  async deleteDocument(documentId) {
    const u = requireMe();
    const d = loadDb();
    const doc = d.documents.find((x) => x.id === documentId);
    if (!doc || doc.applicantId !== u.id) throw new Error('Dokumen tidak ditemukan.');
    if (doc.status === 'verified') throw new Error('Dokumen terverifikasi tidak dapat dihapus.');
    if (doc.objectKey.startsWith('demo/')) await idbDelete(doc.objectKey);
    d.documents = d.documents.filter((x) => x.id !== documentId);
    saveDb();
    audit('delete', 'document', documentId, `Menghapus dokumen ${doc.typeName}`);
    recomputeVerification(doc.applicationId);
  },
  async getDocumentAccess(documentId) {
    const u = requireMe();
    const d = loadDb();
    const doc = d.documents.find((x) => x.id === documentId);
    if (!doc) throw new Error('Dokumen tidak ditemukan.');
    const isOwner = doc.applicantId === u.id;
    const isStaff = !u.roles.includes('applicant');
    if (!isOwner && !isStaff) throw new Error('Anda tidak berwenang mengakses dokumen ini.');
    audit('access_document', 'document', doc.id, `Mengakses dokumen ${doc.typeName} (${doc.applicantName})`);
    const blob = await idbGet(doc.objectKey);
    if (blob) {
      let url = blobUrlCache.get(doc.id);
      if (!url) {
        url = URL.createObjectURL(blob);
        blobUrlCache.set(doc.id, url);
      }
      return { url, kind: 'demo' };
    }
    const placeholder = demoPlaceholderPdf(`${doc.typeName} - ${doc.applicantName}`);
    const url = URL.createObjectURL(placeholder);
    blobUrlCache.set(doc.id, url);
    return { url, kind: 'demo' };
  },
  async listMyDocuments(applicationId) {
    const u = requireMe();
    return loadDb().documents.filter((x) => x.applicationId === applicationId && x.applicantId === u.id);
  },
  async listAllDocuments(q) {
    const d = loadDb();
    let rows = [...d.documents];
    const f = q?.filters ?? {};
    if (f.typeId && f.typeId !== 'all') rows = rows.filter((x) => x.typeId === f.typeId);
    if (f.status && f.status !== 'all') rows = rows.filter((x) => x.status === f.status);
    if (f.applicationId) rows = rows.filter((x) => x.applicationId === f.applicationId);
    rows = rows.filter((x) => searchMatch([x.applicantName, x.typeName, x.fileName], q?.search));
    rows.sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt));
    return paginate(rows, q);
  },
  async verifyDocument(documentId, action, notes) {
    const u = requireMe();
    const d = loadDb();
    const doc = d.documents.find((x) => x.id === documentId);
    if (!doc) throw new Error('Dokumen tidak ditemukan.');
    const before = doc.status;
    doc.status = action;
    doc.notes = notes || undefined;
    doc.verifiedAt = nowIso();
    doc.verifiedByName = u.fullName;
    d.verificationLogs.unshift({
      id: uid('vl'), documentId: doc.id, documentTypeName: doc.typeName, applicationId: doc.applicationId,
      applicantName: doc.applicantName, verifierId: u.id, verifierName: u.fullName, action, notes, createdAt: nowIso(),
    });
    saveDb();
    const actLabel = { verified: 'Menyetujui', rejected: 'Menolak', fix_required: 'Meminta perbaikan' }[action];
    audit('verify', 'document', doc.id, `${actLabel} dokumen ${doc.typeName} (${doc.applicantName})`, { status: before }, { status: action, notes });
    const verb = { verified: 'disetujui', rejected: 'ditolak', fix_required: 'perlu diperbaiki' }[action];
    notify(doc.applicantId, `Dokumen ${verb}`, `${doc.typeName} ${verb}${notes ? `: ${notes}` : '.'}`, '/app/verification');
    recomputeVerification(doc.applicationId);
    return doc;
  },
  async listVerificationHistory(q) {
    const d = loadDb();
    let rows = [...d.verificationLogs];
    const f = q?.filters ?? {};
    if (f.action && f.action !== 'all') rows = rows.filter((x) => x.action === f.action);
    rows = rows.filter((x) => searchMatch([x.applicantName, x.documentTypeName, x.verifierName], q?.search));
    rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return paginate(rows, q);
  },

  /* Daftar aplikasi (staf) */
  async listApplications(q) {
    const d = loadDb();
    let rows = [...d.applications];
    const f = q?.filters ?? {};
    if (f.periodId && f.periodId !== 'all') rows = rows.filter((a) => a.periodId === f.periodId);
    if (f.institutionId && f.institutionId !== 'all') rows = rows.filter((a) => a.institutionId === f.institutionId);
    if (f.vacancyId && f.vacancyId !== 'all') rows = rows.filter((a) => a.vacancyId === f.vacancyId);
    if (f.stage && f.stage !== 'all') rows = rows.filter((a) => a.stage === f.stage);
    if (f.stageStatus && f.stageStatus !== 'all') rows = rows.filter((a) => a.stageStatus === f.stageStatus);
    if (f.overallStatus && f.overallStatus !== 'all') rows = rows.filter((a) => a.overallStatus === f.overallStatus);
    if (f.assignedVerifierId && f.assignedVerifierId !== 'all') rows = rows.filter((a) => a.assignedVerifierId === f.assignedVerifierId);
    if (f.assignmentType && f.assignmentType !== 'all') rows = rows.filter((a) => a.assignmentType === f.assignmentType);
    rows = rows.filter((a) => searchMatch([a.applicantName, a.registrationNumber, a.vacancyTitle], q?.search));
    rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return paginate(rows, q);
  },
  async assignVerifier(applicationId, verifierId) {
    requireMe();
    const d = loadDb();
    const app = d.applications.find((a) => a.id === applicationId);
    const ver = d.users.find((x) => x.id === verifierId && x.roles.includes('verifier'));
    if (!app || !ver) throw new Error('Aplikasi atau verifikator tidak ditemukan.');
    app.assignedVerifierId = ver.id;
    app.assignedVerifierName = ver.fullName;
    saveDb();
    audit('assign', 'application', app.id, `Menugaskan ${ver.fullName} memverifikasi berkas ${app.applicantName}`);
    notify(ver.id, 'Distribusi berkas', `Anda ditugaskan memverifikasi berkas ${app.applicantName} (${app.registrationNumber}).`, '/verify/applicants');
  },
  async updateApplicationStage(applicationId, stage, status) {
    requireMe();
    const d = loadDb();
    const app = d.applications.find((a) => a.id === applicationId);
    if (!app) throw new Error('Aplikasi tidak ditemukan.');
    const before = { stage: app.stage, stageStatus: app.stageStatus };
    app.stage = stage;
    app.stageStatus = status;
    saveDb();
    audit('update', 'application', app.id, `Mengubah tahap ${app.applicantName}: ${STAGE_LABELS[stage]} (${status})`, before, { stage, status });
    notify(app.applicantId, 'Status seleksi diperbarui', `Tahapan pendaftaran Anda diperbarui menjadi: ${STAGE_LABELS[stage]}.`, '/app/dashboard');
  },

  /* Sanggah */
  async createObjection(input) {
    const u = requireMe();
    const d = loadDb();
    const app = d.applications.find((a) => a.id === input.applicationId && a.applicantId === u.id);
    if (!app) throw new Error('Pendaftaran tidak ditemukan.');
    const per = d.periods.find((p) => p.id === app.periodId);
    if (per && new Date() > new Date(per.objectionDeadline + 'T23:59:59')) {
      throw new Error('Masa sanggah telah berakhir.');
    }
    const obj: Objection = {
      id: uid('obj'), applicationId: app.id, applicantId: u.id, applicantName: u.fullName,
      periodId: app.periodId, stage: input.stage, subject: input.subject, message: input.message,
      status: 'submitted', createdAt: nowIso(),
    };
    d.objections.unshift(obj);
    saveDb();
    audit('create', 'objection', obj.id, `Mengajukan sanggah: ${obj.subject}`);
    notifyRoles(['verifier'], 'Sanggah baru', `${u.fullName} mengajukan sanggah: ${obj.subject}.`, '/verify/objections');
    return obj;
  },
  async listMyObjections() {
    const u = requireMe();
    return loadDb().objections.filter((o) => o.applicantId === u.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },
  async listObjections(q) {
    const d = loadDb();
    let rows = [...d.objections];
    const f = q?.filters ?? {};
    if (f.status && f.status !== 'all') rows = rows.filter((o) => o.status === f.status);
    if (f.stage && f.stage !== 'all') rows = rows.filter((o) => o.stage === f.stage);
    rows = rows.filter((o) => searchMatch([o.applicantName, o.subject], q?.search));
    rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return paginate(rows, q);
  },
  async respondObjection(objectionId, message, decision) {
    const u = requireMe();
    const d = loadDb();
    const obj = d.objections.find((o) => o.id === objectionId);
    if (!obj) throw new Error('Sanggahan tidak ditemukan.');
    const res: ObjectionResponse = {
      id: uid('obr'), objectionId: obj.id, responderId: u.id, responderName: u.fullName, message, createdAt: nowIso(),
    };
    d.objectionResponses.push(res);
    obj.status = decision;
    obj.respondedAt = nowIso();
    obj.assignedToName = u.fullName;
    const app = d.applications.find((a) => a.id === obj.applicationId);
    if (app && decision === 'accepted' && app.stage === 'verification') {
      app.stage = 'verification';
      app.stageStatus = 'fix_required';
    }
    saveDb();
    audit('objection', 'objection', obj.id, `${decision === 'accepted' ? 'Menerima' : 'Menolak'} sanggahan ${obj.applicantName}`);
    notify(obj.applicantId, 'Tanggapan sanggahan', `Sanggahan Anda ${decision === 'accepted' ? 'diterima' : 'ditolak'}: ${message}`, decision === 'accepted' ? '/app/documents' : '/app/objection');
    if (app && decision === 'accepted') recomputeVerification(app.id);
    return res;
  },

  /* Bank soal */
  async listBanks(q) {
    const d = loadDb();
    const rows = d.banks.filter((b) => searchMatch([b.name, b.subject], q?.search));
    return paginate(rows, q);
  },
  async saveBank(input) {
    requireMe();
    const d = loadDb();
    if (input.id) {
      const bank = d.banks.find((b) => b.id === input.id);
      if (!bank) throw new Error('Bank soal tidak ditemukan.');
      Object.assign(bank, input);
      saveDb();
      audit('update', 'question_bank', bank.id, `Memperbarui bank soal ${bank.name}`);
      return bank;
    }
    const bank: QuestionBank = {
      id: uid('bank'), name: input.name, subject: input.subject ?? '', description: input.description ?? '',
      status: input.status ?? 'draft', questionCount: 0, createdByName: me()?.fullName ?? '-', createdAt: nowIso(),
    };
    d.banks.push(bank);
    saveDb();
    audit('create', 'question_bank', bank.id, `Membuat bank soal ${bank.name}`);
    return bank;
  },
  async deleteBank(id) {
    requireMe();
    const d = loadDb();
    if (d.examSchedules.some((s) => s.bankId === id)) throw new Error('Bank soal dipakai pada jadwal CBT dan tidak dapat dihapus.');
    const bank = d.banks.find((b) => b.id === id);
    d.banks = d.banks.filter((b) => b.id !== id);
    d.questions = d.questions.filter((x) => x.bankId !== id);
    saveDb();
    audit('delete', 'question_bank', id, `Menghapus bank soal ${bank?.name ?? id}`);
  },
  async listQuestions(bankId, q) {
    const d = loadDb();
    const rows = d.questions.filter((x) => x.bankId === bankId).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    return paginate(rows, q);
  },
  async saveQuestion(input) {
    requireMe();
    const d = loadDb();
    const bank = d.banks.find((b) => b.id === input.bankId);
    if (!bank) throw new Error('Bank soal tidak ditemukan.');
    if (input.id) {
      const qs = d.questions.find((x) => x.id === input.id);
      if (!qs) throw new Error('Soal tidak ditemukan.');
      Object.assign(qs, input);
      saveDb();
      audit('update', 'exam_question', qs.id, `Memperbarui soal pada ${bank.name}`);
      return qs;
    }
    const qs: ExamQuestion = {
      id: uid('q'), bankId: bank.id, type: input.type ?? 'multiple_choice', text: input.text,
      options: input.options ?? [], answerKey: input.answerKey ?? '', score: input.score ?? 10,
      difficulty: input.difficulty ?? 'easy', createdAt: nowIso(),
    };
    d.questions.push(qs);
    bank.questionCount = d.questions.filter((x) => x.bankId === bank.id).length;
    saveDb();
    audit('create', 'exam_question', qs.id, `Menambahkan soal pada ${bank.name}`);
    return qs;
  },
  async deleteQuestion(id) {
    requireMe();
    const d = loadDb();
    const qs = d.questions.find((x) => x.id === id);
    d.questions = d.questions.filter((x) => x.id !== id);
    if (qs) {
      const bank = d.banks.find((b) => b.id === qs.bankId);
      if (bank) bank.questionCount = d.questions.filter((x) => x.bankId === bank.id).length;
    }
    saveDb();
    audit('delete', 'exam_question', id, 'Menghapus soal');
  },

  /* Jadwal CBT */
  async listExamSchedules(q) {
    const d = loadDb();
    let rows = [...d.examSchedules];
    const f = q?.filters ?? {};
    if (f.status && f.status !== 'all') rows = rows.filter((s) => s.status === f.status);
    rows = rows.filter((s) => searchMatch([s.name, s.vacancyTitle], q?.search));
    rows.sort((a, b) => a.startAt.localeCompare(b.startAt));
    return paginate(rows, q);
  },
  async saveExamSchedule(input) {
    requireMe();
    const d = loadDb();
    const per = d.periods.find((p) => p.id === input.periodId);
    const bank = d.banks.find((b) => b.id === input.bankId);
    const vac = d.vacancies.find((v) => v.id === input.vacancyId);
    if (!per || !bank || !vac) throw new Error('Periode, bank soal, atau lowongan tidak valid.');
    if (input.endAt <= input.startAt) throw new Error('Waktu selesai harus setelah waktu mulai.');
    const status = input.status ?? 'scheduled';
    if (input.id) {
      const s = d.examSchedules.find((x) => x.id === input.id);
      if (!s) throw new Error('Jadwal tidak ditemukan.');
      Object.assign(s, input, { bankName: bank.name, vacancyTitle: vac.title, periodName: per.name, status });
      saveDb();
      audit('update', 'exam_schedule', s.id, `Memperbarui jadwal CBT ${s.name}`);
      return s;
    }
    const s: ExamSchedule = {
      id: uid('ex'), name: input.name, periodId: per.id, periodName: per.name, bankId: bank.id, bankName: bank.name,
      vacancyId: vac.id, vacancyTitle: vac.title, startAt: input.startAt, endAt: input.endAt,
      durationMinutes: input.durationMinutes, location: input.location, quota: input.quota,
      participantCount: 0, status, createdAt: nowIso(),
    };
    d.examSchedules.push(s);
    saveDb();
    audit('create', 'exam_schedule', s.id, `Membuat jadwal CBT ${s.name}`);
    return s;
  },
  async deleteExamSchedule(id) {
    requireMe();
    const d = loadDb();
    if (d.examParticipants.some((p) => p.scheduleId === id)) throw new Error('Jadwal sudah memiliki peserta dan tidak dapat dihapus.');
    const s = d.examSchedules.find((x) => x.id === id);
    d.examSchedules = d.examSchedules.filter((x) => x.id !== id);
    saveDb();
    audit('delete', 'exam_schedule', id, `Menghapus jadwal CBT ${s?.name ?? id}`);
  },
  async listExamParticipants(scheduleId, q) {
    const d = loadDb();
    const rows = d.examParticipants.filter((p) => p.scheduleId === scheduleId).sort((a, b) => a.seatNumber.localeCompare(b.seatNumber));
    return paginate(rows, q);
  },
  async addExamParticipants(scheduleId, applicationIds) {
    requireMe();
    const d = loadDb();
    const s = d.examSchedules.find((x) => x.id === scheduleId);
    if (!s) throw new Error('Jadwal tidak ditemukan.');
    let added = 0;
    const existing = d.examParticipants.filter((p) => p.scheduleId === scheduleId);
    if (existing.length + applicationIds.length > s.quota) {
      throw new Error(`Kuota peserta (${s.quota}) tidak mencukupi. Tersedia ${Math.max(0, s.quota - existing.length)} slot.`);
    }
    for (const appId of applicationIds) {
      const app = d.applications.find((a) => a.id === appId);
      if (!app || d.examParticipants.some((p) => p.scheduleId === scheduleId && p.applicationId === appId)) continue;
      const n = existing.length + added + 1;
      d.examParticipants.push({
        id: uid('exp'), scheduleId, applicationId: app.id, applicantName: app.applicantName,
        registrationNumber: app.registrationNumber, seatNumber: `${s.name.slice(0, 1).toUpperCase()}-${String(n).padStart(2, '0')}`,
        status: 'invited',
      });
      added += 1;
      notify(app.applicantId, 'Undangan CBT', `Anda diundang mengikuti ${s.name} pada ${new Date(s.startAt).toLocaleString('id-ID')}. Lokasi: ${s.location}.`, '/app/cbt');
    }
    s.participantCount = d.examParticipants.filter((p) => p.scheduleId === scheduleId).length;
    saveDb();
    if (added > 0) audit('update', 'exam_schedule', s.id, `Menambahkan ${added} peserta pada ${s.name}`);
  },
  async removeExamParticipant(participantId) {
    requireMe();
    const d = loadDb();
    const p = d.examParticipants.find((x) => x.id === participantId);
    if (!p) throw new Error('Peserta tidak ditemukan.');
    d.examParticipants = d.examParticipants.filter((x) => x.id !== participantId);
    const s = d.examSchedules.find((x) => x.id === p.scheduleId);
    if (s) s.participantCount = d.examParticipants.filter((x) => x.scheduleId === s.id).length;
    saveDb();
    audit('delete', 'exam_participant', participantId, `Menghapus peserta ${p.applicantName}`);
  },
  async setExamPresence(participantId, status) {
    requireMe();
    const d = loadDb();
    const p = d.examParticipants.find((x) => x.id === participantId);
    if (!p) throw new Error('Peserta tidak ditemukan.');
    p.status = status;
    saveDb();
    audit('update', 'exam_participant', participantId, `Mengubah kehadiran ${p.applicantName}: ${status}`);
  },
  async submitExamScores(participantId, score) {
    requireMe();
    const d = loadDb();
    const p = d.examParticipants.find((x) => x.id === participantId);
    if (!p) throw new Error('Peserta tidak ditemukan.');
    if (score < 0 || score > 100) throw new Error('Nilai harus dalam rentang 0-100.');
    const s = d.examSchedules.find((x) => x.id === p.scheduleId);
    const passing = Number(settingValue('exam_passing_grade', '60'));
    p.score = score;
    p.status = 'completed';
    const app = d.applications.find((a) => a.id === p.applicationId);
    const existing = d.examResults.find((r) => r.participantId === p.id);
    const passed = score >= passing;
    if (existing) {
      existing.totalScore = score;
      existing.passed = passed;
    } else {
      d.examResults.push({
        id: uid('er'), participantId: p.id, applicationId: p.applicationId, applicantName: p.applicantName,
        scheduleName: s?.name ?? '-', totalScore: score, maxScore: 100, passed, published: false, createdAt: nowIso(),
      });
    }
    if (app && ['cbt', 'verification'].includes(app.stage)) {
      app.stage = 'cbt';
      app.stageStatus = passed ? 'passed' : 'failed';
      if (!passed) app.overallStatus = 'failed';
    }
    if (app) upsertSelectionResult(app, 'cbt', score, passed);
    saveDb();
    audit('input_score', 'exam_participant', p.id, `Menginput nilai CBT ${p.applicantName}: ${score}`);
    if (app) {
      notify(app.applicantId, 'Hasil CBT diinput', `Nilai CBT Anda: ${score} (${passed ? 'LULUS' : 'TIDAK LULUS'}).`, '/app/cbt');
    }
  },
  async listExamResults(q) {
    const d = loadDb();
    let rows = [...d.examResults];
    const f = q?.filters ?? {};
    if (f.passed !== undefined && f.passed !== 'all') rows = rows.filter((r) => String(r.passed) === f.passed);
    rows = rows.filter((r) => searchMatch([r.applicantName, r.scheduleName], q?.search));
    rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return paginate(rows, q);
  },

  /* Tes kesehatan */
  async listHealthTests(q) {
    const d = loadDb();
    let rows = [...d.healthTests];
    rows = rows.filter((h) => searchMatch([h.applicantName], q?.search));
    const f = q?.filters ?? {};
    if (f.passed !== undefined && f.passed !== 'all') rows = rows.filter((h) => String(h.passed) === f.passed);
    rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return paginate(rows, q);
  },
  async saveHealthTest(input) {
    requireMe();
    const d = loadDb();
    const app = d.applications.find((a) => a.id === input.applicationId);
    if (!app) throw new Error('Pendaftaran tidak ditemukan.');
    const passed = input.conclusion !== 'unfit';
    if (input.id) {
      const h = d.healthTests.find((x) => x.id === input.id);
      if (!h) throw new Error('Data tidak ditemukan.');
      Object.assign(h, input, { passed, examinerName: me()?.fullName ?? '-' });
      saveDb();
      audit('update', 'health_test', h.id, `Memperbarui hasil tes kesehatan ${h.applicantName}`);
      return h;
    }
    const h: HealthTestResult = {
      id: uid('ht'), applicationId: app.id, applicantName: app.applicantName,
      examinerName: me()?.fullName ?? '-', scheduledAt: input.scheduledAt ?? nowIso(),
      heightCm: input.heightCm ?? 0, weightKg: input.weightKg ?? 0, bloodPressure: input.bloodPressure ?? '',
      vision: input.vision ?? 'Normal', conclusion: input.conclusion ?? 'fit', passed,
      notes: input.notes ?? '', createdAt: nowIso(),
    };
    d.healthTests.unshift(h);
    app.stage = 'health';
    app.stageStatus = passed ? 'passed' : 'failed';
    if (!passed) app.overallStatus = 'failed';
    upsertSelectionResult(app, 'health', 0, passed);
    saveDb();
    audit('input_score', 'health_test', h.id, `Menginput hasil tes kesehatan ${h.applicantName} (${h.conclusion})`);
    notify(app.applicantId, 'Hasil tes kesehatan', `Hasil tes kesehatan Anda: ${h.conclusion === 'fit' ? 'SEHAT' : h.conclusion === 'fit_with_notes' ? 'SEHAT DENGAN CATATAN' : 'TIDAK SEHAT'}.`, '/app/health');
    return h;
  },

  /* Wawancara */
  async listInterviewSchedules(q) {
    const d = loadDb();
    let rows = [...d.interviewSchedules];
    const f = q?.filters ?? {};
    if (f.status && f.status !== 'all') rows = rows.filter((s) => s.status === f.status);
    rows = rows.filter((s) => searchMatch([s.name, s.location], q?.search));
    rows.sort((a, b) => a.startAt.localeCompare(b.startAt));
    return paginate(rows, q);
  },
  async saveInterviewSchedule(input) {
    requireMe();
    const d = loadDb();
    const per = d.periods.find((p) => p.id === input.periodId);
    if (!per) throw new Error('Periode tidak valid.');
    if (input.endAt <= input.startAt) throw new Error('Waktu selesai harus setelah waktu mulai.');
    if (input.id) {
      const s = d.interviewSchedules.find((x) => x.id === input.id);
      if (!s) throw new Error('Jadwal tidak ditemukan.');
      Object.assign(s, input, { periodName: per.name });
      saveDb();
      audit('update', 'interview_schedule', s.id, `Memperbarui jadwal wawancara ${s.name}`);
      return s;
    }
    const s: InterviewSchedule = {
      id: uid('iv'), name: input.name, periodId: per.id, periodName: per.name,
      startAt: input.startAt, endAt: input.endAt, location: input.location,
      panelMembers: input.panelMembers ?? [], participantCount: 0, status: input.status ?? 'scheduled', createdAt: nowIso(),
    };
    d.interviewSchedules.push(s);
    saveDb();
    audit('create', 'interview_schedule', s.id, `Membuat jadwal wawancara ${s.name}`);
    return s;
  },
  async deleteInterviewSchedule(id) {
    requireMe();
    const d = loadDb();
    if (d.interviewParticipants.some((p) => p.scheduleId === id)) throw new Error('Jadwal sudah memiliki peserta dan tidak dapat dihapus.');
    const s = d.interviewSchedules.find((x) => x.id === id);
    d.interviewSchedules = d.interviewSchedules.filter((x) => x.id !== id);
    saveDb();
    audit('delete', 'interview_schedule', id, `Menghapus jadwal wawancara ${s?.name ?? id}`);
  },
  async listInterviewParticipants(scheduleId, q) {
    const d = loadDb();
    const rows = d.interviewParticipants.filter((p) => p.scheduleId === scheduleId).sort((a, b) => a.slotStart.localeCompare(b.slotStart));
    return paginate(rows, q);
  },
  async addInterviewParticipants(scheduleId, applicationIds) {
    requireMe();
    const d = loadDb();
    const s = d.interviewSchedules.find((x) => x.id === scheduleId);
    if (!s) throw new Error('Jadwal tidak ditemukan.');
    let added = 0;
    for (const appId of applicationIds) {
      const app = d.applications.find((a) => a.id === appId);
      if (!app || d.interviewParticipants.some((p) => p.scheduleId === scheduleId && p.applicationId === appId)) continue;
      const existing = d.interviewParticipants.filter((p) => p.scheduleId === scheduleId).length;
      const slot = new Date(new Date(s.startAt).getTime() + existing * 60 * 60 * 1000).toISOString();
      d.interviewParticipants.push({
        id: uid('ivp'), scheduleId, applicationId: app.id, applicantName: app.applicantName,
        registrationNumber: app.registrationNumber, slotStart: slot, status: 'waiting',
      });
      added += 1;
      notify(app.applicantId, 'Undangan wawancara', `Anda diundang mengikuti ${s.name} pada ${new Date(slot).toLocaleString('id-ID')}. Lokasi: ${s.location}.`, '/app/interview');
    }
    s.participantCount = d.interviewParticipants.filter((p) => p.scheduleId === scheduleId).length;
    saveDb();
    if (added > 0) audit('update', 'interview_schedule', s.id, `Menambahkan ${added} peserta wawancara`);
  },
  async listMyInterviewAssignments(q) {
    const u = requireMe();
    const d = loadDb();
    const isAdmin = u.roles.includes('admin');
    const myScheduleIds = new Set(
      d.interviewSchedules.filter((s) => isAdmin || s.panelMembers.includes(u.fullName)).map((s) => s.id),
    );
    const rows = d.interviewParticipants.filter((p) => myScheduleIds.has(p.scheduleId)).sort((a, b) => a.slotStart.localeCompare(b.slotStart));
    return paginate(rows, q);
  },
  async submitInterviewAssessment(input) {
    const u = requireMe();
    const d = loadDb();
    const app = d.applications.find((a) => a.id === input.applicationId);
    if (!app) throw new Error('Pendaftaran tidak ditemukan.');
    const vals = Object.values(input.scores).map((v) => Number(v || 0));
    const total = vals.reduce((s, v) => s + v, 0);
    if (vals.some((v) => v < 0 || v > 20)) {
      throw new Error('Setiap komponen nilai harus dalam rentang 0-20.');
    }
    const a: InterviewAssessment = {
      id: uid('ia'), scheduleId: input.scheduleId, applicationId: app.id, applicantName: app.applicantName,
      interviewerId: u.id, interviewerName: u.fullName, scores: input.scores, totalScore: total,
      notes: input.notes, recommendation: input.recommendation, createdAt: nowIso(),
    };
    d.interviewAssessments.unshift(a);
    const p = d.interviewParticipants.find((x) => x.applicationId === app.id && x.scheduleId === input.scheduleId);
    if (p) {
      p.status = 'done';
      p.assessed = true;
    }
    const passing = Number(settingValue('exam_passing_grade', '60'));
    const passed = total >= passing && input.recommendation !== 'not_recommended';
    app.stage = 'interview';
    app.stageStatus = passed ? 'passed' : 'failed';
    app.finalScore = total;
    if (!passed) app.overallStatus = 'failed';
    upsertSelectionResult(app, 'interview', total, passed);
    saveDb();
    audit('input_score', 'interview_assessment', a.id, `Menginput nilai wawancara ${app.applicantName}: ${total}`);
    notify(app.applicantId, 'Hasil wawancara diinput', `Nilai wawancara Anda: ${total} (${passed ? 'LULUS' : 'TIDAK LULUS'}).`, '/app/interview');
    return a;
  },
  async listMyAssessments(q) {
    const u = requireMe();
    const d = loadDb();
    const isAdmin = u.roles.includes('admin');
    const rows = d.interviewAssessments.filter((a) => isAdmin || a.interviewerId === u.id);
    const filtered = rows.filter((a) => searchMatch([a.applicantName], q?.search));
    filtered.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return paginate(filtered, q);
  },

  /* Rekapitulasi */
  async getRecapitulation(q) {
    const d = loadDb();
    let apps = [...d.applications];
    const f = q?.filters ?? {};
    if (f.periodId && f.periodId !== 'all') apps = apps.filter((a) => a.periodId === f.periodId);
    if (f.vacancyId && f.vacancyId !== 'all') apps = apps.filter((a) => a.vacancyId === f.vacancyId);
    if (f.institutionId && f.institutionId !== 'all') apps = apps.filter((a) => a.institutionId === f.institutionId);
    if (f.assignmentType && f.assignmentType !== 'all') apps = apps.filter((a) => a.assignmentType === f.assignmentType);
    apps = apps.filter((a) => searchMatch([a.applicantName, a.registrationNumber], q?.search));
    const stages = d.stages.filter((s) => s.periodId === activePeriod(d).id);
    const wCbt = stages.find((s) => s.code === 'cbt')?.weight ?? 50;
    const wIv = stages.find((s) => s.code === 'interview')?.weight ?? 50;
    const rows: RecapRow[] = apps.map((a) => {
      const exam = d.examResults.filter((r) => r.applicationId === a.id).sort((x, y) => y.createdAt.localeCompare(x.createdAt))[0];
      const health = d.healthTests.filter((h) => h.applicationId === a.id).sort((x, y) => y.createdAt.localeCompare(x.createdAt))[0];
      const ivs = d.interviewAssessments.filter((x) => x.applicationId === a.id);
      const ivScore = ivs.length ? Math.round(ivs.reduce((s, x) => s + x.totalScore, 0) / ivs.length) : undefined;
      let finalScore: number | undefined;
      if (exam && ivScore !== undefined && wCbt + wIv > 0) {
        finalScore = Math.round((exam.totalScore * wCbt + ivScore * wIv) / (wCbt + wIv) * 10) / 10;
      } else if (exam && ivScore === undefined) {
        finalScore = undefined;
      }
      const verificationPassed = a.stage !== 'registration' && (a.stage !== 'verification' || a.stageStatus === 'passed');
      return {
        applicationId: a.id, registrationNumber: a.registrationNumber, applicantName: a.applicantName,
        vacancyTitle: a.vacancyTitle, institutionName: a.institutionName, assignmentType: a.assignmentType,
        verificationPassed, examScore: exam?.totalScore, healthPassed: health?.passed,
        interviewScore: ivScore, finalScore: a.finalScore ?? finalScore,
        rank: a.rank, overallStatus: a.overallStatus,
        published: a.overallStatus === 'published',
      };
    });
    // Peringkat final di antara baris dengan finalScore dan lolos
    const ranked = rows.filter((r) => r.finalScore !== undefined && r.overallStatus !== 'failed').sort((a, b) => (b.finalScore ?? 0) - (a.finalScore ?? 0));
    ranked.forEach((r, i) => {
      r.rank = r.rank ?? i + 1;
    });
    rows.sort((a, b) => (a.rank ?? 999) - (b.rank ?? 999) || a.applicantName.localeCompare(b.applicantName));
    return paginate(rows, q);
  },
  async approveApplicationResult(applicationId) {
    const u = requireMe();
    const d = loadDb();
    const app = d.applications.find((a) => a.id === applicationId);
    if (!app) throw new Error('Pendaftaran tidak ditemukan.');
    const iv = d.interviewAssessments.some((x) => x.applicationId === app.id);
    if (!iv) throw new Error('Nilai wawancara belum diinput untuk pelamar ini.');
    app.overallStatus = app.stageStatus === 'failed' ? 'failed' : 'passed';
    app.stage = 'approval';
    saveDb();
    audit('approve', 'application', app.id, `Menyetujui hasil seleksi ${app.applicantName}`);
    notify(app.applicantId, 'Hasil disetujui', 'Hasil seleksi Anda telah disetujui dan menunggu publikasi.', '/app/result');
  },
  async approveAllResults(periodId) {
    const u = requireMe();
    const d = loadDb();
    let count = 0;
    for (const app of d.applications) {
      if (app.periodId !== periodId || app.overallStatus !== 'in_process') continue;
      if (app.stage === 'interview' || app.stage === 'recap') {
        app.overallStatus = app.stageStatus === 'failed' ? 'failed' : 'passed';
        app.stage = 'approval';
        count += 1;
        notify(app.applicantId, 'Hasil disetujui', 'Hasil seleksi Anda telah disetujui dan menunggu publikasi.', '/app/result');
      }
    }
    saveDb();
    audit('approve', 'period', periodId, `Menyetujui ${count} hasil seleksi secara massal`);
    return count;
  },
  async publishResults(periodId) {
    const u = requireMe();
    const d = loadDb();
    let count = 0;
    const at = nowIso();
    for (const app of d.applications) {
      if (app.periodId !== periodId || app.overallStatus === 'in_process' || app.overallStatus === 'published') continue;
      const isPass = app.stageStatus !== 'failed';
      app.overallStatus = 'published';
      app.stage = 'published';
      app.publishedAt = at;
      const rank = rowsRank(d, app);
      for (const r of d.selectionResults.filter((x) => x.applicationId === app.id)) r.publishedAt = at;
      const existing = d.selectionResults.find((x) => x.applicationId === app.id && x.stage === 'published');
      if (existing) {
        existing.publishedAt = at;
        existing.passed = isPass;
        existing.rank = rank;
      } else {
        d.selectionResults.push({
          id: uid('sr'), applicationId: app.id, applicantName: app.applicantName,
          registrationNumber: app.registrationNumber, stage: 'published', score: app.finalScore ?? 0,
          rank, passed: isPass, approvedByName: u.fullName, publishedAt: at, createdAt: at,
        });
      }
      count += 1;
      notify(
        app.applicantId, 'Hasil seleksi dipublikasikan',
        isPass
          ? 'Selamat! Hasil seleksi Anda telah dipublikasikan. Silakan lihat detail pada menu Hasil Seleksi.'
          : 'Hasil seleksi telah dipublikasikan. Silakan lihat detail pada menu Hasil Seleksi.',
        '/app/result',
      );
    }
    saveDb();
    audit('publish', 'period', periodId, `Mempublikasikan hasil seleksi (${count} pelamar)`);
    return count;
  },
  async listSelectionResults(q) {
    const d = loadDb();
    let rows = [...d.selectionResults];
    const f = q?.filters ?? {};
    if (f.stage && f.stage !== 'all') rows = rows.filter((r) => r.stage === f.stage);
    if (f.passed !== undefined && f.passed !== 'all') rows = rows.filter((r) => String(r.passed) === f.passed);
    rows = rows.filter((r) => searchMatch([r.applicantName, r.registrationNumber], q?.search));
    rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return paginate(rows, q);
  },
  async getMyResults() {
    const u = requireMe();
    const d = loadDb();
    const myApps = new Set(d.applications.filter((a) => a.applicantId === u.id).map((a) => a.id));
    return d.selectionResults.filter((r) => myApps.has(r.applicationId)).sort((a, b) => a.stage.localeCompare(b.stage));
  },

  /* Ekspor */
  async exportReport(kind, filters) {
    requireMe();
    const d = loadDb();
    if (kind === 'applicants') {
      const { rows } = await this.listApplications({ ...filters, pageSize: 10000 });
      return csvBlob(
        ['No. Registrasi', 'Nama', 'Email', 'Lowongan', 'Instansi', 'Tipe', 'Tahap', 'Status Tahap', 'Status Akhir', 'Nilai Final', 'Peringkat'],
        rows.map((r) => [r.registrationNumber, r.applicantName, r.applicantEmail, r.vacancyTitle, r.institutionName, r.assignmentType, STAGE_LABELS[r.stage], r.stageStatus, r.overallStatus, r.finalScore ?? '', r.rank ?? '']),
      );
    }
    if (kind === 'documents') {
      const { rows } = await this.listAllDocuments({ ...filters, pageSize: 10000 });
      return csvBlob(
        ['No. Registrasi', 'Pelamar', 'Jenis Dokumen', 'Nama Berkas', 'Ukuran (KB)', 'Status', 'Catatan', 'Diunggah'],
        rows.map((r) => {
          const app = d.applications.find((a) => a.id === r.applicationId);
          return [app?.registrationNumber ?? '', r.applicantName, r.typeName, r.fileName, Math.round(r.sizeBytes / 1024), r.status, r.notes ?? '', r.uploadedAt];
        }),
      );
    }
    if (kind === 'exam') {
      const { rows } = await this.listExamResults({ ...filters, pageSize: 10000 });
      return csvBlob(
        ['Pelamar', 'Jadwal', 'Nilai', 'Nilai Maks', 'Lulus', 'Dipublikasi'],
        rows.map((r) => [r.applicantName, r.scheduleName, r.totalScore, r.maxScore, r.passed ? 'Ya' : 'Tidak', r.published ? 'Ya' : 'Tidak']),
      );
    }
    if (kind === 'interview') {
      const { rows } = await this.listMyAssessments({ ...filters, pageSize: 10000 });
      return csvBlob(
        ['Pelamar', 'Pewawancara', 'Komunikasi', 'Motivasi', 'Pengetahuan', 'Etika', 'Penampilan', 'Total', 'Rekomendasi'],
        rows.map((r) => [r.applicantName, r.interviewerName, r.scores.communication, r.scores.motivation, r.scores.knowledge, r.scores.ethics, r.scores.appearance, r.totalScore, r.recommendation]),
      );
    }
    const { rows } = await this.getRecapitulation({ ...filters, pageSize: 10000 });
    return csvBlob(
      ['No. Registrasi', 'Nama', 'Lowongan', 'Instansi', 'Verifikasi', 'Nilai CBT', 'Tes Kesehatan', 'Nilai Wawancara', 'Nilai Final', 'Peringkat', 'Status'],
      rows.map((r) => [r.registrationNumber, r.applicantName, r.vacancyTitle, r.institutionName, r.verificationPassed ? 'Lulus' : '-', r.examScore ?? '', r.healthPassed === undefined ? '-' : r.healthPassed ? 'Lulus' : 'Tidak', r.interviewScore ?? '', r.finalScore ?? '', r.rank ?? '', r.overallStatus]),
    );
  },

  /* Pengumuman */
  async listAnnouncements(q) {
    const d = loadDb();
    const rows = d.announcements.filter((a) => searchMatch([a.title, a.body], q?.search)).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return paginate(rows, q);
  },
  async saveAnnouncement(input) {
    requireMe();
    const d = loadDb();
    if (input.id) {
      const a = d.announcements.find((x) => x.id === input.id);
      if (!a) throw new Error('Pengumuman tidak ditemukan.');
      Object.assign(a, input);
      saveDb();
      audit('update', 'announcement', a.id, `Memperbarui pengumuman ${a.title}`);
      return a;
    }
    const a: Announcement = {
      id: uid('an'), title: input.title, body: input.body, audience: input.audience ?? ['applicant'],
      status: input.status ?? 'draft', publishedAt: input.status === 'published' ? nowIso() : undefined,
      createdByName: me()?.fullName ?? '-', createdAt: nowIso(),
    };
    d.announcements.unshift(a);
    saveDb();
    audit('create', 'announcement', a.id, `Menambahkan pengumuman ${a.title}`);
    if (a.status === 'published') {
      const targets = d.users.filter((u) => a.audience.length === 0 || u.roles.some((r) => a.audience.includes(r)));
      for (const t of targets) notify(t.id, 'Pengumuman baru', a.title, '/app/dashboard');
    }
    return a;
  },
  async deleteAnnouncement(id) {
    requireMe();
    const d = loadDb();
    d.announcements = d.announcements.filter((a) => a.id !== id);
    saveDb();
    audit('delete', 'announcement', id, 'Menghapus pengumuman');
  },

  /* Audit log */
  async listAuditLogs(q) {
    const d = loadDb();
    let rows = [...d.auditLogs];
    const f = q?.filters ?? {};
    if (f.action && f.action !== 'all') rows = rows.filter((r) => r.action === f.action);
    if (f.entity && f.entity !== 'all') rows = rows.filter((r) => r.entity === f.entity);
    rows = rows.filter((r) => searchMatch([r.actorName, r.summary, r.actorRole], q?.search));
    return paginate(rows, q);
  },

  /* Pengaturan */
  async listSettings() {
    return loadDb().settings;
  },
  async updateSetting(key, value) {
    requireMe();
    const d = loadDb();
    const s = d.settings.find((x) => x.key === key);
    if (!s) throw new Error('Pengaturan tidak ditemukan.');
    const before = s.value;
    s.value = value;
    s.updatedAt = nowIso();
    saveDb();
    audit('update', 'setting', key, `Mengubah pengaturan ${s.label}: ${before} menjadi ${value}`, { value: before }, { value });
    return s;
  },
};

function rowsRank(d: DemoDB, app: Application): number | undefined {
  if (app.overallStatus !== 'passed' && app.stageStatus !== 'passed') return undefined;
  const same = d.applications
    .filter((a) => a.vacancyId === app.vacancyId && (a.overallStatus === 'passed' || (a.overallStatus === 'published' && a.stageStatus !== 'failed')))
    .map((a) => ({ id: a.id, score: a.finalScore ?? 0 }));
  same.sort((a, b) => b.score - a.score);
  const idx = same.findIndex((x) => x.id === app.id);
  return idx >= 0 ? idx + 1 : undefined;
}

export type { DemoDB };
