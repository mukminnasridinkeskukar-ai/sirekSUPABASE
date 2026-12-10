/**
 * Adapter data MODE PRODUKSI SIREK.
 * - Database & autentikasi: Supabase PostgreSQL + Supabase Auth (aman via RLS).
 * - Dokumen: Cloudflare R2 melalui Cloudflare Worker (signed URL, kredensial tetap di server).
 * - Hanya anon key yang dipakai di frontend; Service Role Key tidak pernah ada di sini.
 * Aktif otomatis bila VITE_SUPABASE_URL dan VITE_SUPABASE_ANON_KEY terisi.
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type {
  AdminStats, Announcement, ApplicantDashboard, Application, ApplicationDocument, AuditLog,
  DocumentType, ExamParticipant, ExamQuestion, ExamResult, ExamSchedule,
  ExamScheduleInput, ExaminerStats, HeadStats, HealthTestResult, Institution, InterviewAssessment,
  InterviewParticipant, InterviewSchedule, ListQuery, Notification, Objection, ObjectionResponse,
  Paged, QuestionBank, RecruitmentPeriod, RecapRow, SelectionResult, SelectionStage, SystemSetting,
  UserAccount, Vacancy, VerifierStats, InterviewerStats, VerificationLog,
} from '../types';
import type { BroadcastInput, DataSource, DocumentAccess, ObjectionInput, UploadDocumentInput } from './types';

const URL_ = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const ANON = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
const DOC_API = (import.meta.env.VITE_DOC_API_URL ?? '').replace(/\/$/, '');

if (!URL_ || !ANON) {
  throw new Error('Adapter Supabase dipakai tanpa konfigurasi. Isi VITE_SUPABASE_URL dan VITE_SUPABASE_ANON_KEY.');
}

const sb: SupabaseClient = createClient(URL_, ANON, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
});

/* ---------- Util ---------- */
function paginate<T>(rows: T[], total: number, q?: ListQuery): Paged<T> {
  const page = q?.page ?? 1;
  const pageSize = q?.pageSize ?? 20;
  return { rows, total, page, pageSize };
}
function range(q?: ListQuery) {
  const page = q?.page ?? 1;
  const pageSize = q?.pageSize ?? 20;
  return { from: (page - 1) * pageSize, to: (page - 1) * pageSize + pageSize - 1 };
}
/* Pembangun filter ilike lintas kolom. Tipe builder Postgrest sangat generik,
   sehingga helper ini menerima builder apa pun dan tetap aman karena nilai hanya
   berasal dari konstanta internal. */
/* eslint-disable @typescript-eslint/no-explicit-any */
function ilikeFilter(qb: any, cols: string[], search?: string): any {
  if (!search) return qb;
  return qb.or(cols.map((c) => `${c}.ilike.%${search}%`).join(','));
}
/* eslint-enable @typescript-eslint/no-explicit-any */
async function audit(action: string, entity: string, entityId: string, summary: string, before?: Record<string, unknown>, after?: Record<string, unknown>): Promise<void> {
  await sb.rpc('sirek_audit', {
    p_action: action, p_entity: entity, p_entity_id: entityId, p_summary: summary,
    p_before: before ?? null, p_after: after ?? null,
  });
}
async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const { data } = await sb.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error('Sesi berakhir. Silakan masuk kembali.');
  const res = await fetch(`${DOC_API}${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}`, ...(init?.headers ?? {}) },
  });
  const body = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
  if (!res.ok || body.ok === false) throw new Error(body.error ?? `Kesalahan API dokumen (${res.status}).`);
  return body as T;
}

/* ---------- Mapper ---------- */
type ProfileRow = {
  id: string; email: string; full_name: string; phone: string | null; avatar_url: string | null;
  is_active: boolean; created_at: string; last_login_at: string | null;
  user_roles: { role: string }[] | null;
  applicant_data: Record<string, unknown>[] | null;
};
function mapUser(r: ProfileRow): UserAccount {
  let applicant: UserAccount['applicant'] | undefined;
  const ad = r.applicant_data?.[0];
  if (ad) {
    applicant = {
      nik: (ad.nik as string) ?? '', placeOfBirth: (ad.place_of_birth as string) ?? '',
      dateOfBirth: (ad.date_of_birth as string) ?? '', gender: ((ad.gender as string) ?? 'L') as 'L' | 'P',
      religion: (ad.religion as string) ?? '', maritalStatus: (ad.marital_status as string) ?? '',
      address: (ad.address as string) ?? '', city: (ad.city as string) ?? '', province: (ad.province as string) ?? '',
      education: (ad.education as string) ?? '', university: (ad.university as string) ?? '',
      major: (ad.major as string) ?? '', graduationYear: (ad.graduation_year as number) ?? 0,
      gpa: (ad.gpa as number) ?? undefined, strNumber: (ad.str_number as string) ?? undefined,
      strExpiry: (ad.str_expiry as string) ?? undefined,
      workExperienceYears: (ad.work_experience_years as number) ?? 0,
      currentEmployer: (ad.current_employer as string) ?? '',
    };
  }
  return {
    id: r.id, email: r.email, fullName: r.full_name, phone: r.phone ?? '',
    roles: (r.user_roles ?? []).map((x) => x.role as UserAccount['roles'][number]),
    isActive: r.is_active, createdAt: r.created_at, lastLoginAt: r.last_login_at ?? undefined, applicant,
  };
}
const USER_SELECT = 'id,email,full_name,phone,avatar_url,is_active,created_at,last_login_at,user_roles(role),applicant_data(*)';

type VacancyRow = Record<string, unknown> & { applications?: { count: number }[] };
function mapVacancy(v: VacancyRow): Vacancy {
  return {
    id: v.id as string, code: v.code as string, title: v.title as string, description: (v.description as string) ?? '',
    institutionId: v.institution_id as string,
    institutionName: (v.institutions as { name?: string } | undefined)?.name ?? '',
    institutionCode: (v.institutions as { code?: string } | undefined)?.code ?? '',
    periodId: v.period_id as string,
    periodName: (v.recruitment_periods as { name?: string } | undefined)?.name ?? '',
    assignmentType: (v.assignment_type as string) as Vacancy['assignmentType'],
    quota: v.quota as number,
    applicantCount: v.applications?.[0]?.count ?? 0,
    requiresStr: v.requires_str as boolean, requiresPkd: v.requires_pkd as boolean,
    educationLevel: (v.education_level as string) ?? '', status: v.status as Vacancy['status'],
    openDate: v.open_date as string, closeDate: v.close_date as string, createdAt: v.created_at as string,
  };
}
const VACANCY_SELECT = 'id,code,title,description,institution_id,period_id,assignment_type,quota,requires_str,requires_pkd,education_level,status,open_date,close_date,created_at,institutions(name,code),recruitment_periods(name),applications(count)';

function mapApplication(a: Record<string, unknown>): Application {
  const inst = a.institutions as { name?: string; code?: string } | undefined;
  const vac = a.job_vacancies as { code?: string; title?: string; assignment_type?: string } | undefined;
  const per = a.recruitment_periods as { name?: string } | undefined;
  const prof = a.profiles as { full_name?: string; email?: string } | undefined;
  const ver = a.verifier as { full_name?: string } | undefined;
  return {
    id: a.id as string, registrationNumber: a.registration_number as string,
    applicantId: a.applicant_id as string, applicantName: prof?.full_name ?? '', applicantEmail: prof?.email ?? '',
    vacancyId: a.vacancy_id as string, vacancyCode: vac?.code ?? '', vacancyTitle: vac?.title ?? '',
    assignmentType: ((vac?.assignment_type ?? 'umum') as Vacancy['assignmentType']),
    institutionId: a.institution_id as string, institutionName: inst?.name ?? '', institutionCode: inst?.code ?? '',
    periodId: a.period_id as string, periodName: per?.name ?? '',
    stage: a.stage as Application['stage'], stageStatus: a.stage_status as Application['stageStatus'],
    overallStatus: a.overall_status as Application['overallStatus'],
    assignedVerifierId: (a.assigned_verifier_id as string) ?? undefined,
    assignedVerifierName: ver?.full_name,
    finalScore: (a.final_score as number) ?? undefined, rank: (a.rank as number) ?? undefined,
    submittedAt: (a.submitted_at as string) ?? undefined, createdAt: a.created_at as string,
  };
}
const APP_SELECT = 'id,registration_number,applicant_id,vacancy_id,institution_id,period_id,stage,stage_status,overall_status,assigned_verifier_id,final_score,rank,submitted_at,created_at,institutions(name,code),job_vacancies(code,title,assignment_type),recruitment_periods(name),profiles(full_name,email),verifier:profiles!applications_assigned_verifier_id_fkey(full_name)';

function mapDoc(d: Record<string, unknown>): ApplicationDocument {
  const t = d.document_types as { name?: string } | undefined;
  const prof = d.profiles as { full_name?: string } | undefined;
  const ver = d.verifier as { full_name?: string } | undefined;
  return {
    id: d.id as string, applicationId: d.application_id as string, applicantId: d.applicant_id as string,
    applicantName: prof?.full_name ?? '', typeId: d.type_id as string, typeName: t?.name ?? '',
    objectKey: d.object_key as string, fileName: d.file_name as string, mimeType: d.mime_type as string,
    sizeBytes: d.size_bytes as number, status: d.status as ApplicationDocument['status'],
    notes: (d.notes as string) ?? undefined, uploadedAt: d.uploaded_at as string,
    verifiedAt: (d.verified_at as string) ?? undefined, verifiedByName: ver?.full_name,
  };
}
const DOC_SELECT = 'id,application_id,applicant_id,type_id,object_key,file_name,mime_type,size_bytes,status,notes,uploaded_at,verified_at,document_types(name),profiles(full_name),verifier:profiles!application_documents_verified_by_fkey(full_name)';

function mapInstitution(i: Record<string, unknown>): Institution {
  return { id: i.id as string, code: i.code as string, name: i.name as string, type: i.type as string, address: (i.address as string) ?? '', phone: (i.phone as string) ?? undefined, createdAt: i.created_at as string };
}
function mapPeriod(p: Record<string, unknown>): RecruitmentPeriod {
  return { id: p.id as string, name: p.name as string, startDate: p.start_date as string, endDate: p.end_date as string, objectionDeadline: p.objection_deadline as string, status: p.status as RecruitmentPeriod['status'], createdAt: p.created_at as string };
}
function mapStage(s: Record<string, unknown>): SelectionStage {
  return { id: s.id as string, periodId: s.period_id as string, order: s.order_num as number, code: s.code as string, name: s.name as string, enabled: s.enabled as boolean, weight: s.weight as number };
}
function mapBank(b: Record<string, unknown>): QuestionBank {
  const qs = b.exam_questions as { count: number }[] | undefined;
  const prof = b.profiles as { full_name?: string } | undefined;
  return { id: b.id as string, name: b.name as string, subject: (b.subject as string) ?? '', description: (b.description as string) ?? '', status: b.status as QuestionBank['status'], questionCount: qs?.[0]?.count ?? 0, createdByName: prof?.full_name ?? '', createdAt: b.created_at as string };
}
const BANK_SELECT = 'id,name,subject,description,status,created_by,created_at,profiles(full_name),exam_questions(count)';
function mapQuestion(x: Record<string, unknown>): ExamQuestion {
  return { id: x.id as string, bankId: x.bank_id as string, type: x.type as ExamQuestion['type'], text: x.text as string, options: (x.options as string[]) ?? [], answerKey: (x.answer_key as string) ?? '', score: x.score as number, difficulty: (x.difficulty ?? 'easy') as ExamQuestion['difficulty'], createdAt: x.created_at as string };
}
function mapExamSchedule(s: Record<string, unknown>): ExamSchedule {
  const bank = s.exam_question_banks as { name?: string } | undefined;
  const vac = s.job_vacancies as { title?: string } | undefined;
  const per = s.recruitment_periods as { name?: string } | undefined;
  const parts = s.exam_participants as { count: number }[] | undefined;
  return {
    id: s.id as string, name: s.name as string, periodId: s.period_id as string, periodName: per?.name ?? '',
    bankId: s.bank_id as string, bankName: bank?.name ?? '', vacancyId: s.vacancy_id as string, vacancyTitle: vac?.title ?? '',
    startAt: s.start_at as string, endAt: s.end_at as string, durationMinutes: s.duration_minutes as number,
    location: (s.location as string) ?? '', quota: s.quota as number, participantCount: parts?.[0]?.count ?? 0,
    status: s.status as ExamSchedule['status'], createdAt: s.created_at as string,
  };
}
const EXAM_SELECT = 'id,name,period_id,bank_id,vacancy_id,start_at,end_at,duration_minutes,location,quota,status,created_at,exam_question_banks(name),job_vacancies(title),recruitment_periods(name),exam_participants(count)';
function mapExamParticipant(p: Record<string, unknown>): ExamParticipant {
  return {
    id: p.id as string, scheduleId: p.schedule_id as string, applicationId: p.application_id as string,
    applicantName: (p.applications as { profiles?: { full_name?: string } } | undefined)?.profiles?.full_name ?? '',
    registrationNumber: (p.applications as { registration_number?: string } | undefined)?.registration_number ?? '',
    seatNumber: (p.seat_number as string) ?? '', status: p.status as ExamParticipant['status'], score: (p.score as number) ?? undefined,
  };
}
function mapExamResult(r: Record<string, unknown>): ExamResult {
  return {
    id: r.id as string, participantId: r.participant_id as string, applicationId: (r.exam_participants as { application_id?: string } | undefined)?.application_id ?? '',
    applicantName: (r.exam_participants as { applications?: { profiles?: { full_name?: string } } } | undefined)?.applications?.profiles?.full_name ?? '',
    scheduleName: (r.exam_participants as { exam_schedules?: { name?: string } } | undefined)?.exam_schedules?.name ?? '',
    totalScore: r.total_score as number, maxScore: r.max_score as number, passed: r.passed as boolean,
    published: r.published as boolean, createdAt: r.created_at as string,
  };
}
function mapHealth(h: Record<string, unknown>): HealthTestResult {
  return {
    id: h.id as string, applicationId: h.application_id as string,
    applicantName: (h.applications as { profiles?: { full_name?: string } } | undefined)?.profiles?.full_name ?? '',
    examinerName: (h.examiner as { full_name?: string } | undefined)?.full_name ?? '',
    scheduledAt: (h.scheduled_at as string) ?? '', heightCm: (h.height_cm as number) ?? 0, weightKg: (h.weight_kg as number) ?? 0,
    bloodPressure: (h.blood_pressure as string) ?? '', vision: (h.vision as string) ?? '',
    conclusion: h.conclusion as HealthTestResult['conclusion'], passed: h.passed as boolean,
    notes: (h.notes as string) ?? '', createdAt: h.created_at as string,
  };
}
function mapInterviewSchedule(s: Record<string, unknown>): InterviewSchedule {
  const parts = s.interview_participants as { count: number }[] | undefined;
  return {
    id: s.id as string, name: s.name as string, periodId: s.period_id as string,
    periodName: (s.recruitment_periods as { name?: string } | undefined)?.name ?? '',
    startAt: s.start_at as string, endAt: s.end_at as string, location: (s.location as string) ?? '',
    panelMembers: (s.panel_members as string[]) ?? [], participantCount: parts?.[0]?.count ?? 0,
    status: s.status as InterviewSchedule['status'], createdAt: s.created_at as string,
  };
}
const IVAL_SELECT = 'id,name,period_id,start_at,end_at,location,panel_members,status,created_at,recruitment_periods(name),interview_participants(count)';
function mapInterviewAssessment(a: Record<string, unknown>): InterviewAssessment {
  return {
    id: a.id as string, scheduleId: a.schedule_id as string, applicationId: a.application_id as string,
    applicantName: (a.applications as { profiles?: { full_name?: string } } | undefined)?.profiles?.full_name ?? '',
    interviewerId: a.interviewer_id as string, interviewerName: (a.interviewer as { full_name?: string } | undefined)?.full_name ?? '',
    scores: (a.scores as InterviewAssessment['scores']) ?? { communication: 0, motivation: 0, knowledge: 0, ethics: 0, appearance: 0 },
    totalScore: a.total_score as number, notes: (a.notes as string) ?? '',
    recommendation: a.recommendation as InterviewAssessment['recommendation'], createdAt: a.created_at as string,
  };
}
function mapSelectionResult(r: Record<string, unknown>): SelectionResult {
  const prof = r.applications as { profiles?: { full_name?: string }; registration_number?: string } | undefined;
  return {
    id: r.id as string, applicationId: r.application_id as string, applicantName: prof?.profiles?.full_name ?? '',
    registrationNumber: prof?.registration_number ?? '', stage: r.stage as SelectionResult['stage'],
    score: (r.score as number) ?? 0, rank: (r.rank as number) ?? undefined, passed: r.passed as boolean,
    approvedByName: (r.approver as { full_name?: string } | undefined)?.full_name,
    publishedAt: (r.published_at as string) ?? undefined, createdAt: r.created_at as string,
  };
}
function mapAudit(a: Record<string, unknown>): AuditLog {
  return {
    id: a.id as string, actorId: a.actor_id as string, actorName: (a.profiles as { full_name?: string } | undefined)?.full_name ?? '',
    actorRole: (a.actor_role as string) ?? '', action: a.action as string, entity: a.entity as string,
    entityId: (a.entity_id as string) ?? '', summary: (a.summary as string) ?? '',
    before: (a.before_data as Record<string, unknown>) ?? undefined,
    after: (a.after_data as Record<string, unknown>) ?? undefined,
    ip: (a.ip_address as string) ?? '', createdAt: a.created_at as string,
  };
}
function mapNotification(n: Record<string, unknown>): Notification {
  return { id: n.id as string, userId: n.user_id as string, title: n.title as string, body: (n.body as string) ?? '', link: (n.link as string) ?? undefined, read: n.read as boolean, createdAt: n.created_at as string };
}
function mapObjection(o: Record<string, unknown>): Objection {
  const prof = o.applicant as { full_name?: string } | undefined;
  return {
    id: o.id as string, applicationId: o.application_id as string, applicantId: o.applicant_id as string,
    applicantName: prof?.full_name ?? '', periodId: (o.applications as { period_id?: string } | undefined)?.period_id ?? '',
    stage: o.stage as Objection['stage'], subject: o.subject as string, message: o.message as string,
    status: o.status as Objection['status'], assignedToName: (o.assigned_to as { full_name?: string } | undefined)?.full_name,
    createdAt: o.created_at as string, respondedAt: (o.responded_at as string) ?? undefined,
  };
}
/* objections memiliki dua FK ke profiles (applicant_id dan assigned_to);
   embed wajib memakai petunjuk FK eksplisit agar tidak ambigu. */
const OBJECTION_SELECT = 'id,application_id,applicant_id,stage,subject,message,status,created_at,responded_at,applications(period_id),applicant:profiles!objections_applicant_id_fkey(full_name),assigned_to:profiles!objections_assigned_to_fkey(full_name)';
function mapSetting(s: Record<string, unknown>): SystemSetting {
  return { key: s.key as string, value: (s.value as string) ?? '', label: (s.label as string) ?? '', category: (s.category as string) ?? 'Umum', updatedAt: (s.updated_at as string) ?? undefined };
}

/* ---------- Adapter ---------- */
async function currentUserId(): Promise<string> {
  const { data } = await sb.auth.getUser();
  if (!data.user) throw new Error('Sesi berakhir. Silakan masuk kembali.');
  return data.user.id;
}
async function fetchAccount(userId: string): Promise<UserAccount | null> {
  const { data, error } = await sb.from('profiles').select(USER_SELECT).eq('id', userId).maybeSingle();
  if (error) throw error;
  return data ? mapUser(data as ProfileRow) : null;
}

export const supabaseSource: DataSource = {
  mode: 'supabase',

  async signIn(email, password) {
    const { data, error } = await sb.auth.signInWithPassword({ email, password });
    if (error) throw new Error('Email atau kata sandi salah.');
    const acc = await fetchAccount(data.user.id);
    if (!acc) throw new Error('Profil pengguna tidak ditemukan.');
    await sb.from('profiles').update({ last_login_at: new Date().toISOString() }).eq('id', data.user.id);
    return acc;
  },
  async signUp(email, password, fullName) {
    const { data, error } = await sb.auth.signUp({ email, password, options: { data: { full_name: fullName } } });
    if (error) throw new Error(error.message.includes('registered') ? 'Email sudah terdaftar.' : error.message);
    if (!data.user) throw new Error('Registrasi berhasil. Silakan verifikasi email Anda sebelum masuk.');
    const acc = await fetchAccount(data.user.id);
    return acc ?? { id: data.user.id, email, fullName, phone: '', roles: ['applicant'], isActive: true, createdAt: new Date().toISOString() };
  },
  async signOut() {
    await sb.auth.signOut();
  },
  async getSession() {
    const { data } = await sb.auth.getSession();
    if (!data.session?.user) return null;
    return fetchAccount(data.session.user.id);
  },
  onAuthChange(cb) {
    const { data } = sb.auth.onAuthStateChange(async (event) => {
      if (event === 'SIGNED_OUT') cb(null);
      else if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') {
        const { data: s } = await sb.auth.getSession();
        if (s.session?.user) cb(await fetchAccount(s.session.user.id));
      }
    });
    return () => data.subscription.unsubscribe();
  },

  async updateMyProfile(patch) {
    const uid = await currentUserId();
    const upd: Record<string, unknown> = {};
    if (patch.fullName !== undefined) upd.full_name = patch.fullName;
    if (patch.phone !== undefined) upd.phone = patch.phone;
    if (Object.keys(upd).length > 0) {
      const { error } = await sb.from('profiles').update(upd).eq('id', uid);
      if (error) throw error;
    }
    if (patch.applicant) {
      const ad: Record<string, unknown> = {};
      const p = patch.applicant;
      if (p.nik !== undefined) ad.nik = p.nik;
      if (p.placeOfBirth !== undefined) ad.place_of_birth = p.placeOfBirth;
      if (p.dateOfBirth !== undefined) ad.date_of_birth = p.dateOfBirth;
      if (p.gender !== undefined) ad.gender = p.gender;
      if (p.religion !== undefined) ad.religion = p.religion;
      if (p.maritalStatus !== undefined) ad.marital_status = p.maritalStatus;
      if (p.address !== undefined) ad.address = p.address;
      if (p.city !== undefined) ad.city = p.city;
      if (p.province !== undefined) ad.province = p.province;
      if (p.education !== undefined) ad.education = p.education;
      if (p.university !== undefined) ad.university = p.university;
      if (p.major !== undefined) ad.major = p.major;
      if (p.graduationYear !== undefined) ad.graduation_year = p.graduationYear;
      if (p.gpa !== undefined) ad.gpa = p.gpa;
      if (p.strNumber !== undefined) ad.str_number = p.strNumber;
      if (p.strExpiry !== undefined) ad.str_expiry = p.strExpiry;
      if (p.workExperienceYears !== undefined) ad.work_experience_years = p.workExperienceYears;
      if (p.currentEmployer !== undefined) ad.current_employer = p.currentEmployer;
      if (Object.keys(ad).length > 0) {
        const { error } = await sb.from('applicant_data').upsert({ profile_id: uid, ...ad });
        if (error) throw error;
      }
    }
    await audit('update', 'user', uid, 'Memperbarui profil akun');
    const acc = await fetchAccount(uid);
    if (!acc) throw new Error('Profil tidak ditemukan.');
    return acc;
  },
  async changeMyPassword(currentPassword, newPassword) {
    const { data, error: err } = await sb.auth.signInWithPassword({
      email: (await sb.auth.getUser()).data.user?.email ?? '', password: currentPassword,
    });
    if (err || !data.session) throw new Error('Kata sandi saat ini salah.');
    const { error } = await sb.auth.updateUser({ password: newPassword });
    if (error) throw new Error(error.message);
  },

  async listMyNotifications(q) {
    const uid = await currentUserId();
    const r = range(q);
    let qb = sb.from('notifications').select('id,user_id,title,body,link,read,created_at', { count: 'exact' }).eq('user_id', uid);
    if (q?.filters?.unread === true) qb = qb.eq('read', false);
    qb = qb.order('created_at', { ascending: false }).range(r.from, r.to);
    const { data, error, count } = await qb;
    if (error) throw error;
    return paginate((data ?? []).map((n: Record<string, unknown>) => mapNotification(n)), count ?? 0, q);
  },
  async unreadNotificationCount() {
    const uid = await currentUserId();
    const { count, error } = await sb.from('notifications').select('id', { count: 'exact', head: true }).eq('user_id', uid).eq('read', false);
    if (error) throw error;
    return count ?? 0;
  },
  async markNotificationRead(id) {
    const { error } = await sb.from('notifications').update({ read: true }).eq('id', id);
    if (error) throw error;
  },
  async markAllNotificationsRead() {
    const uid = await currentUserId();
    const { error } = await sb.from('notifications').update({ read: true }).eq('user_id', uid).eq('read', false);
    if (error) throw error;
  },
  async broadcastNotification(input: BroadcastInput) {
    const { error } = await sb.rpc('sirek_broadcast', {
      p_title: input.title, p_body: input.body, p_link: input.link ?? null,
      p_audience: input.audience, p_target: input.targetUserIds ?? null,
    });
    if (error) throw error;
    await audit('broadcast', 'notification', '-', `Mengirim notifikasi: ${input.title}`);
  },

  async getApplicantDashboard() {
    const uid = await currentUserId();
    const { data: apps, error } = await sb.from('applications').select(APP_SELECT).eq('applicant_id', uid).order('created_at', { ascending: false }).limit(1);
    if (error) throw error;
    const app = apps?.[0] ? mapApplication(apps[0]) : undefined;
    let documentSummary = { total: 0, verified: 0, rejected: 0, fixRequired: 0, uploaded: 0 };
    if (app) {
      const { data: docs } = await sb.from('application_documents').select('status').eq('application_id', app.id);
      for (const d of docs ?? []) {
        documentSummary.total += 1;
        if (d.status === 'verified') documentSummary.verified += 1;
        else if (d.status === 'rejected') documentSummary.rejected += 1;
        else if (d.status === 'fix_required') documentSummary.fixRequired += 1;
        else documentSummary.uploaded += 1;
      }
    }
    const { data: unread } = await sb.from('notifications').select('id', { count: 'exact', head: true }).eq('user_id', uid).eq('read', false);
    const { data: anns } = await sb.from('announcements').select('id,title,body,audience,status,published_at,created_by,created_at').eq('status', 'published').order('published_at', { ascending: false }).limit(3);
    const stageOrder: Application['stage'][] = ['registration', 'verification', 'objection', 'cbt', 'health', 'interview', 'recap', 'approval', 'published'];
    const labels: Record<string, string> = { registration: 'Pendaftaran', verification: 'Verifikasi Berkas', objection: 'Sanggah', cbt: 'Computer Based Test', health: 'Tes Kesehatan', interview: 'Wawancara', recap: 'Rekapitulasi', approval: 'Persetujuan', published: 'Publikasi' };
    const cur = app ? stageOrder.indexOf(app.stage) : -1;
    return {
      hasApplication: Boolean(app),
      application: app,
      documentSummary,
      timeline: stageOrder.map((s, i) => ({
        stage: s, label: labels[s],
        status: !app ? ('pending' as const) : i < cur ? ('passed' as const) : i === cur ? app.stageStatus : ('pending' as const),
        at: app && i <= cur ? app.createdAt : undefined,
      })),
      unreadNotifications: unread?.length ?? 0,
      announcements: (anns ?? []) as unknown as ApplicantDashboard['announcements'],
    };
  },
  async getVerifierStats() {
    const one = async (status: string) => {
      const { count } = await sb.from('application_documents').select('id', { count: 'exact', head: true }).eq('status', status);
      return count ?? 0;
    };
    const { count: pending } = await sb.from('application_documents').select('id', { count: 'exact', head: true }).eq('status', 'uploaded');
    const { count: objections } = await sb.from('objections').select('id', { count: 'exact', head: true }).in('status', ['submitted', 'in_review']);
    const startOfDay = new Date(); startOfDay.setHours(0, 0, 0, 0);
    const { count: today } = await sb.from('document_verifications').select('id', { count: 'exact', head: true }).gte('created_at', startOfDay.toISOString());
    return {
      pendingQueue: pending ?? 0,
      reviewedToday: today ?? 0,
      approvedDocs: await one('verified'),
      rejectedDocs: await one('rejected'),
      fixRequiredDocs: await one('fix_required'),
      objectionsOpen: objections ?? 0,
      queueByVacancy: [],
    };
  },
  async getExaminerStats() {
    const count = async (table: string, col?: string, val?: string) => {
      let qb = sb.from(table).select('*', { count: 'exact', head: true });
      if (col && val !== undefined) qb = qb.eq(col, val);
      const { count } = await qb;
      return count ?? 0;
    };
    const { data: res } = await sb.from('exam_results').select('total_score,passed');
    const rows = res ?? [];
    return {
      totalBanks: await count('exam_question_banks'),
      totalQuestions: await count('exam_questions'),
      activeSchedules: await count('exam_schedules', 'status', 'scheduled') + (await count('exam_schedules', 'status', 'ongoing')),
      completedSchedules: await count('exam_schedules', 'status', 'completed'),
      participantsTotal: await count('exam_participants'),
      participantsPassed: rows.filter((r) => r.passed).length,
      avgScore: rows.length ? Math.round(rows.reduce((s, r) => s + Number(r.total_score), 0) / rows.length) : 0,
      scheduleRecap: [],
    };
  },
  async getInterviewerStats() {
    const uid = await currentUserId();
    const { data: parts } = await sb.from('interview_participants').select('id,status,schedule_id,interview_schedules!inner(panel_members)').eq('status', 'waiting');
    const { data: mine } = await sb.from('interview_assessments').select('total_score').eq('interviewer_id', uid);
    const { data: scheds } = await sb.from('interview_schedules').select('id,start_at').gte('end_at', new Date().toISOString());
    const myRows = mine ?? [];
    return {
      upcomingSchedules: scheds?.length ?? 0,
      assignedParticipants: parts?.length ?? 0,
      assessedByMe: myRows.length,
      pendingAssessment: parts?.length ?? 0,
      avgScore: myRows.length ? Math.round(myRows.reduce((s, r) => s + Number(r.total_score), 0) / myRows.length) : 0,
    };
  },
  async getHeadStats() {
    const { data: apps } = await sb.from('applications').select('stage,stage_status,overall_status,vacancy_id,job_vacancies(title,quota)');
    const rows = apps ?? [];
    const total = rows.length;
    const passed = rows.filter((r) => r.overall_status === 'passed' || r.overall_status === 'published').length;
    const { count: quota } = await sb.from('job_vacancies').select('quota', { count: 'exact', head: true });
    const examParticipants = await sb.from('exam_participants').select('id', { count: 'exact', head: true });
    const examPassed = await sb.from('exam_results').select('id', { count: 'exact', head: true }).eq('passed', true);
    const ivParts = await sb.from('interview_participants').select('id', { count: 'exact', head: true });
    const healthPassed = await sb.from('health_test_results').select('id', { count: 'exact', head: true }).eq('passed', true);
    const published = rows.filter((r) => r.overall_status === 'published').length;
    return {
      totalApplicants: total,
      totalVacancies: new Set(rows.map((r) => r.vacancy_id)).size,
      quotaTotal: quota ?? 0,
      passedVerification: rows.filter((r) => r.stage !== 'registration' && r.stage !== 'verification').length,
      examParticipants: examParticipants.count ?? 0,
      examPassed: examPassed.count ?? 0,
      interviewParticipants: ivParts.count ?? 0,
      healthPassed: healthPassed.count ?? 0,
      finalPassed: passed,
      publishedCount: published,
      graduationRate: total ? Math.round((passed / total) * 100) : 0,
      stageFunnel: [
        { label: 'Pendaftar', value: total },
        { label: 'Lolos Verifikasi', value: rows.filter((r) => r.stage !== 'registration' && r.stage !== 'verification').length },
        { label: 'Peserta CBT', value: examParticipants.count ?? 0 },
        { label: 'Tes Kesehatan', value: healthPassed.count ?? 0 },
        { label: 'Wawancara', value: ivParts.count ?? 0 },
        { label: 'Final', value: passed },
        { label: 'Publikasi', value: published },
      ],
      vacancyRecap: [],
    };
  },
  async getAdminStats() {
    const head = await this.getHeadStats();
    const users = await sb.from('profiles').select('id', { count: 'exact', head: true });
    const docs = await sb.from('application_documents').select('id', { count: 'exact', head: true });
    const pending = await sb.from('application_documents').select('id', { count: 'exact', head: true }).eq('status', 'uploaded');
    const { data: recent } = await sb.from('audit_logs').select('id,actor_id,actor_role,action,entity,entity_id,summary,before_data,after_data,ip_address,created_at,profiles(full_name)').order('created_at', { ascending: false }).limit(8);
    const applicants = await sb.from('profiles').select('id', { count: 'exact', head: true }).eq('is_active', true);
    return {
      totalApplicants: applicants.count ?? 0,
      totalVacancies: head.totalVacancies,
      totalUsers: users.count ?? 0,
      totalDocuments: docs.count ?? 0,
      pendingDocuments: pending.count ?? 0,
      passedVerification: head.passedVerification,
      examParticipants: head.examParticipants,
      interviewParticipants: head.interviewParticipants,
      graduationRate: head.graduationRate,
      vacanciesTop: [],
      stageFunnel: head.stageFunnel,
      recentActivity: (recent ?? []).map(mapAudit),
    } satisfies AdminStats;
  },

  async listUsers(q) {
    const r = range(q);
    let qb = sb.from('profiles').select(USER_SELECT, { count: 'exact' });
    if (q?.filters?.role && q.filters.role !== 'all') qb = qb.filter('user_roles.role', 'eq', q.filters.role);
    if (q?.filters?.isActive === 'active') qb = qb.eq('is_active', true);
    if (q?.filters?.isActive === 'inactive') qb = qb.eq('is_active', false);
    qb = ilikeFilter(qb, ['full_name', 'email'], q?.search);
    qb = qb.order('full_name').range(r.from, r.to);
    const { data, error, count } = await qb;
    if (error) throw error;
    return paginate((data ?? []).map((u: ProfileRow) => mapUser(u)), count ?? 0, q);
  },
  async createUserAccount(input) {
    const { data, error } = await sb.rpc('sirek_create_user', {
      p_email: input.email, p_full_name: input.fullName, p_password: input.password,
      p_roles: input.roles, p_phone: input.phone ?? null,
    });
    if (error) throw new Error(error.message);
    await audit('create', 'user', String(data), `Menambahkan pengguna ${input.fullName}`);
    const acc = await fetchAccount(String(data));
    if (!acc) throw new Error('Pengguna gagal dibuat.');
    return acc;
  },
  async updateUserAccount(id, patch) {
    const upd: Record<string, unknown> = {};
    if (patch.fullName !== undefined) upd.full_name = patch.fullName;
    if (patch.phone !== undefined) upd.phone = patch.phone;
    if (patch.isActive !== undefined) upd.is_active = patch.isActive;
    if (Object.keys(upd).length) {
      const { error } = await sb.from('profiles').update(upd).eq('id', id);
      if (error) throw error;
    }
    if (patch.roles !== undefined) {
      const { error } = await sb.rpc('sirek_set_roles', { p_user: id, p_roles: patch.roles });
      if (error) throw error;
    }
    await audit('update', 'user', id, 'Memperbarui pengguna');
    const acc = await fetchAccount(id);
    if (!acc) throw new Error('Pengguna tidak ditemukan.');
    return acc;
  },
  async deleteUserAccount(id) {
    const { error } = await sb.rpc('sirek_delete_user', { p_user: id });
    if (error) throw new Error(error.message);
    await audit('delete', 'user', id, 'Menghapus pengguna');
  },

  async listInstitutions(q) {
    const r = range(q);
    let qb = sb.from('institutions').select('*', { count: 'exact' });
    qb = ilikeFilter(qb, ['name', 'code'], q?.search);
    qb = qb.order('code').range(r.from, r.to);
    const { data, error, count } = await qb;
    if (error) throw error;
    return paginate((data ?? []).map((i: Record<string, unknown>) => mapInstitution(i)), count ?? 0, q);
  },
  async saveInstitution(input) {
    const row = { code: input.code ?? '', name: input.name, type: input.type ?? 'Dinas', address: input.address ?? '', phone: input.phone ?? null };
    if (input.id) {
      const { data, error } = await sb.from('institutions').update(row).eq('id', input.id).select().single();
      if (error) throw error;
      await audit('update', 'institution', input.id, `Memperbarui instansi ${input.name}`);
      return mapInstitution(data);
    }
    const { data, error } = await sb.from('institutions').insert(row).select().single();
    if (error) throw error;
    await audit('create', 'institution', data.id, `Menambahkan instansi ${input.name}`);
    return mapInstitution(data);
  },
  async deleteInstitution(id) {
    const { error } = await sb.rpc('sirek_delete_institution', { p_id: id });
    if (error) throw new Error(error.message);
    await audit('delete', 'institution', id, 'Menghapus instansi');
  },

  async listPeriods(q) {
    const r = range(q);
    let qb = sb.from('recruitment_periods').select('*', { count: 'exact' });
    qb = ilikeFilter(qb, ['name'], q?.search);
    qb = qb.order('start_date', { ascending: false }).range(r.from, r.to);
    const { data, error, count } = await qb;
    if (error) throw error;
    return paginate((data ?? []).map((p: Record<string, unknown>) => mapPeriod(p)), count ?? 0, q);
  },
  async savePeriod(input) {
    // Ketiga kolom tanggal NOT NULL - tolak nilai kosong dengan pesan jelas.
    if (!input.startDate || !input.endDate) throw new Error('Tanggal mulai dan akhir periode wajib diisi.');
    if (!input.objectionDeadline) throw new Error('Batas waktu sanggah wajib diisi.');
    if (input.endDate < input.startDate) throw new Error('Tanggal akhir tidak boleh sebelum tanggal mulai.');
    const row = { name: input.name, start_date: input.startDate, end_date: input.endDate, objection_deadline: input.objectionDeadline, status: input.status ?? 'draft' };
    if (input.id) {
      const { data, error } = await sb.from('recruitment_periods').update(row).eq('id', input.id).select().single();
      if (error) throw error;
      await audit('update', 'period', input.id, `Memperbarui periode ${input.name}`);
      return mapPeriod(data);
    }
    const { data, error } = await sb.from('recruitment_periods').insert(row).select().single();
    if (error) throw error;
    await audit('create', 'period', data.id, `Menambahkan periode ${input.name}`);
    return mapPeriod(data);
  },
  async deletePeriod(id) {
    const { error } = await sb.rpc('sirek_delete_period', { p_id: id });
    if (error) throw new Error(error.message);
    await audit('delete', 'period', id, 'Menghapus periode');
  },
  async activatePeriod(id) {
    const { error } = await sb.rpc('sirek_activate_period', { p_id: id });
    if (error) throw error;
    await audit('update', 'period', id, 'Mengaktifkan periode rekrutmen');
  },
  async listStages(periodId) {
    const { data, error } = await sb.from('selection_stages').select('*').eq('period_id', periodId).order('order_num');
    if (error) throw error;
    return (data ?? []).map(mapStage);
  },
  async saveStage(input) {
    const row = { period_id: input.periodId, order_num: input.order ?? 1, code: input.code ?? '', name: input.name, enabled: input.enabled ?? true, weight: input.weight ?? 0 };
    if (input.id) {
      const { data, error } = await sb.from('selection_stages').update(row).eq('id', input.id).select().single();
      if (error) throw error;
      await audit('update', 'selection_stage', input.id, `Memperbarui tahapan ${input.name}`);
      return mapStage(data);
    }
    const { data, error } = await sb.from('selection_stages').insert(row).select().single();
    if (error) throw error;
    await audit('create', 'selection_stage', data.id, `Menambahkan tahapan ${input.name}`);
    return mapStage(data);
  },
  async deleteStage(id) {
    const { error } = await sb.from('selection_stages').delete().eq('id', id);
    if (error) throw error;
    await audit('delete', 'selection_stage', id, 'Menghapus tahapan seleksi');
  },

  async listVacancies(q) {
    const r = range(q);
    let qb = sb.from('job_vacancies').select(VACANCY_SELECT, { count: 'exact' });
    const f = q?.filters ?? {};
    if (f.periodId && f.periodId !== 'all') qb = qb.eq('period_id', f.periodId);
    if (f.institutionId && f.institutionId !== 'all') qb = qb.eq('institution_id', f.institutionId);
    if (f.status && f.status !== 'all') qb = qb.eq('status', f.status);
    if (f.assignmentType && f.assignmentType !== 'all') qb = qb.eq('assignment_type', f.assignmentType);
    qb = ilikeFilter(qb, ['title', 'code'], q?.search);
    qb = qb.order('code').range(r.from, r.to);
    const { data, error, count } = await qb;
    if (error) throw error;
    return paginate((data ?? []).map((v: VacancyRow) => mapVacancy(v)), count ?? 0, q);
  },
  async getVacancy(id) {
    const { data, error } = await sb.from('job_vacancies').select(VACANCY_SELECT).eq('id', id).single();
    if (error) throw error;
    return mapVacancy(data as VacancyRow);
  },
  async saveVacancy(input) {
    // Kolom code/open_date/close_date NOT NULL di skema - validasi + nilai
    // default sebelum dikirim agar galatnya jelas, bukan galat PostgREST mentah.
    if (!input.openDate || !input.closeDate) throw new Error('Tanggal buka dan tutup lowongan wajib diisi.');
    if (input.closeDate < input.openDate) throw new Error('Tanggal tutup tidak boleh sebelum tanggal buka.');
    const row = {
      code: input.code?.trim() || `VAC-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
      title: input.title, description: input.description ?? '',
      institution_id: input.institutionId, period_id: input.periodId,
      assignment_type: input.assignmentType ?? 'umum', quota: input.quota,
      requires_str: input.requiresStr ?? false, requires_pkd: input.requiresPkd ?? false,
      education_level: input.educationLevel ?? '', status: input.status ?? 'draft',
      open_date: input.openDate, close_date: input.closeDate,
    };
    if (input.id) {
      const { data, error } = await sb.from('job_vacancies').update(row).eq('id', input.id).select(VACANCY_SELECT).single();
      if (error) throw error;
      await audit('update', 'vacancy', input.id, `Memperbarui lowongan ${input.title}`);
      return mapVacancy(data as VacancyRow);
    }
    const { data, error } = await sb.from('job_vacancies').insert(row).select(VACANCY_SELECT).single();
    if (error) throw error;
    await audit('create', 'vacancy', data.id, `Membuat lowongan ${input.title}`);
    return mapVacancy(data as VacancyRow);
  },
  async deleteVacancy(id) {
    const { error } = await sb.rpc('sirek_delete_vacancy', { p_id: id });
    if (error) throw new Error(error.message);
    await audit('delete', 'vacancy', id, 'Menghapus lowongan');
  },

  async listOpenVacancies(q) {
    const { data: per } = await sb.from('recruitment_periods').select('id').eq('status', 'active').maybeSingle();
    const r = range(q);
    let qb = sb.from('job_vacancies').select(VACANCY_SELECT, { count: 'exact' }).eq('status', 'open');
    if (per) qb = qb.eq('period_id', per.id);
    if (q?.filters?.assignmentType && q.filters.assignmentType !== 'all') qb = qb.eq('assignment_type', q.filters.assignmentType);
    qb = ilikeFilter(qb, ['title', 'code'], q?.search);
    qb = qb.order('close_date').range(r.from, r.to);
    const { data, error, count } = await qb;
    if (error) throw error;
    return paginate((data ?? []).map((v: VacancyRow) => mapVacancy(v)), count ?? 0, q);
  },
  async applyToVacancy(vacancyId) {
    const { data, error } = await sb.rpc('sirek_apply_to_vacancy', { p_vacancy: vacancyId });
    if (error) throw new Error(error.message);
    const { data: row, error: e2 } = await sb.from('applications').select(APP_SELECT).eq('id', data).single();
    if (e2) throw e2;
    return mapApplication(row);
  },
  async listMyApplications() {
    const uid = await currentUserId();
    const { data, error } = await sb.from('applications').select(APP_SELECT).eq('applicant_id', uid).order('created_at', { ascending: false });
    if (error) throw error;
    return (data ?? []).map(mapApplication);
  },
  async getMyApplication(applicationId) {
    const uid = await currentUserId();
    const { data, error } = await sb.from('applications').select(APP_SELECT).eq('id', applicationId).eq('applicant_id', uid).single();
    if (error) throw new Error('Pendaftaran tidak ditemukan.');
    return mapApplication(data);
  },

  async listDocumentTypes() {
    const { data, error } = await sb.from('document_types').select('*').order('code');
    if (error) throw error;
    return (data ?? []).map((t) => ({
      id: t.id, code: t.code, name: t.name, required: t.required, maxSizeMb: t.max_size_mb,
      allowedMimes: t.allowed_mimes ?? [], description: t.description ?? '',
    }));
  },
  async uploadDocument(input: UploadDocumentInput) {
    const pres = await api<{ uploadUrl: string; objectKey: string }>('/api/documents/upload-url', {
      method: 'POST',
      body: JSON.stringify({
        applicationId: input.applicationId, typeId: input.typeId,
        fileName: input.file.name, mimeType: input.file.type, sizeBytes: input.file.size,
      }),
    });
    const put = await fetch(pres.uploadUrl, { method: 'PUT', body: input.file, headers: { 'Content-Type': input.file.type } });
    if (!put.ok) throw new Error('Gagal mengunggah berkas ke penyimpanan.');
    const doc = await api<{ document: Record<string, unknown> }>('/api/documents/confirm', {
      method: 'POST',
      body: JSON.stringify({
        applicationId: input.applicationId, typeId: input.typeId, objectKey: pres.objectKey,
        fileName: input.file.name, mimeType: input.file.type, sizeBytes: input.file.size,
      }),
    });
    return mapDoc(doc.document);
  },
  async replaceDocument(documentId, file) {
    const pres = await api<{ uploadUrl: string; objectKey: string }>('/api/documents/upload-url', {
      method: 'POST',
      body: JSON.stringify({ documentId, fileName: file.name, mimeType: file.type, sizeBytes: file.size, replace: true }),
    });
    const put = await fetch(pres.uploadUrl, { method: 'PUT', body: file, headers: { 'Content-Type': file.type } });
    if (!put.ok) throw new Error('Gagal mengunggah berkas ke penyimpanan.');
    const doc = await api<{ document: Record<string, unknown> }>('/api/documents/confirm', {
      method: 'POST',
      body: JSON.stringify({ documentId, objectKey: pres.objectKey, fileName: file.name, mimeType: file.type, sizeBytes: file.size, replace: true }),
    });
    return mapDoc(doc.document);
  },
  async deleteDocument(documentId) {
    await api(`/api/documents/${documentId}`, { method: 'DELETE' });
    await audit('delete', 'document', documentId, 'Menghapus dokumen');
  },
  async getDocumentAccess(documentId): Promise<DocumentAccess> {
    const res = await api<{ url: string; expiresIn: number }>(`/api/documents/${documentId}/url`);
    return { url: res.url, kind: 'signed', expiresIn: res.expiresIn };
  },
  async listMyDocuments(applicationId) {
    const uid = await currentUserId();
    const { data, error } = await sb.from('application_documents').select(DOC_SELECT).eq('application_id', applicationId).eq('applicant_id', uid).order('uploaded_at', { ascending: false });
    if (error) throw error;
    return (data ?? []).map(mapDoc);
  },
  async listAllDocuments(q) {
    const r = range(q);
    let qb = sb.from('application_documents').select(DOC_SELECT, { count: 'exact' });
    const f = q?.filters ?? {};
    if (f.typeId && f.typeId !== 'all') qb = qb.eq('type_id', f.typeId);
    if (f.status && f.status !== 'all') qb = qb.eq('status', f.status);
    if (f.applicationId) qb = qb.eq('application_id', f.applicationId);
    qb = ilikeFilter(qb as never, ['file_name'], q?.search);
    qb = qb.order('uploaded_at', { ascending: false }).range(r.from, r.to);
    const { data, error, count } = await qb;
    if (error) throw error;
    return paginate((data ?? []).map(mapDoc), count ?? 0, q);
  },
  async verifyDocument(documentId, action, notes) {
    const { data, error } = await sb.rpc('sirek_verify_document', { p_document: documentId, p_action: action, p_notes: notes });
    if (error) throw new Error(error.message);
    const { data: row } = await sb.from('application_documents').select(DOC_SELECT).eq('id', documentId).single();
    return mapDoc(row ?? data);
  },
  async listVerificationHistory(q) {
    const r = range(q);
    // document_verifications hanya ber-FK langsung ke application_documents dan
    // profiles; nama jenis dokumen & nomor registrasi diakses dua lapis lewat embed.
    let qb = sb.from('document_verifications').select('id,document_id,action,notes,created_at,application_documents(type_id,document_types(name),application_id,applications(registration_number,profiles(full_name))),verifier:profiles!document_verifications_verifier_id_fkey(full_name)', { count: 'exact' });
    if (q?.filters?.action && q.filters.action !== 'all') qb = qb.eq('action', q.filters.action);
    qb = qb.order('created_at', { ascending: false }).range(r.from, r.to);
    const { data, error, count } = await qb;
    if (error) throw error;
    const rows: VerificationLog[] = (data ?? []).map((v: Record<string, unknown>) => {
      const doc = v.application_documents as {
        type_id?: string; application_id?: string;
        document_types?: { name?: string };
        applications?: { registration_number?: string; profiles?: { full_name?: string } };
      } | undefined;
      return {
        id: v.id as string, documentId: v.document_id as string,
        documentTypeName: doc?.document_types?.name ?? '',
        applicationId: doc?.application_id ?? '',
        applicantName: doc?.applications?.profiles?.full_name ?? '',
        verifierId: '', verifierName: (v.verifier as { full_name?: string } | undefined)?.full_name ?? '',
        action: v.action as VerificationLog['action'], notes: (v.notes as string) ?? '', createdAt: v.created_at as string,
      };
    });
    return paginate(rows, count ?? 0, q);
  },

  async listApplications(q) {
    const r = range(q);
    let qb = sb.from('applications').select(APP_SELECT, { count: 'exact' });
    const f = q?.filters ?? {};
    if (f.periodId && f.periodId !== 'all') qb = qb.eq('period_id', f.periodId);
    if (f.institutionId && f.institutionId !== 'all') qb = qb.eq('institution_id', f.institutionId);
    if (f.vacancyId && f.vacancyId !== 'all') qb = qb.eq('vacancy_id', f.vacancyId);
    if (f.stage && f.stage !== 'all') qb = qb.eq('stage', f.stage);
    if (f.stageStatus && f.stageStatus !== 'all') qb = qb.eq('stage_status', f.stageStatus);
    if (f.overallStatus && f.overallStatus !== 'all') qb = qb.eq('overall_status', f.overallStatus);
    if (f.assignedVerifierId && f.assignedVerifierId !== 'all') qb = qb.eq('assigned_verifier_id', f.assignedVerifierId);
    if (f.assignmentType && f.assignmentType !== 'all') qb = qb.filter('job_vacancies.assignment_type', 'eq', f.assignmentType);
    qb = ilikeFilter(qb, ['registration_number'], q?.search);
    qb = qb.order('created_at', { ascending: false }).range(r.from, r.to);
    const { data, error, count } = await qb;
    if (error) throw error;
    return paginate((data ?? []).map((a: Record<string, unknown>) => mapApplication(a)), count ?? 0, q);
  },
  async assignVerifier(applicationId, verifierId) {
    const { error } = await sb.from('applications').update({ assigned_verifier_id: verifierId }).eq('id', applicationId);
    if (error) throw error;
    await audit('assign', 'application', applicationId, 'Menugaskan verifikator');
  },
  async updateApplicationStage(applicationId, stage, status) {
    const { error } = await sb.rpc('sirek_set_stage', { p_application: applicationId, p_stage: stage, p_status: status });
    if (error) throw new Error(error.message);
    await audit('update', 'application', applicationId, 'Mengubah tahapan aplikasi');
  },

  async createObjection(input: ObjectionInput) {
    const uid = await currentUserId();
    const { data, error } = await sb.from('objections').insert({
      application_id: input.applicationId, applicant_id: uid, stage: input.stage,
      subject: input.subject, message: input.message, status: 'submitted',
    }).select(OBJECTION_SELECT).single();
    if (error) throw new Error(error.message);
    await audit('create', 'objection', data.id, `Mengajukan sanggah: ${input.subject}`);
    return mapObjection(data);
  },
  async listMyObjections() {
    const uid = await currentUserId();
    const { data, error } = await sb.from('objections').select(OBJECTION_SELECT).eq('applicant_id', uid).order('created_at', { ascending: false });
    if (error) throw error;
    return (data ?? []).map(mapObjection);
  },
  async listObjections(q) {
    const r = range(q);
    let qb = sb.from('objections').select(OBJECTION_SELECT, { count: 'exact' });
    if (q?.filters?.status && q.filters.status !== 'all') qb = qb.eq('status', q.filters.status);
    if (q?.filters?.stage && q.filters.stage !== 'all') qb = qb.eq('stage', q.filters.stage);
    qb = ilikeFilter(qb as never, ['subject'], q?.search);
    qb = qb.order('created_at', { ascending: false }).range(r.from, r.to);
    const { data, error, count } = await qb;
    if (error) throw error;
    return paginate((data ?? []).map(mapObjection), count ?? 0, q);
  },
  async respondObjection(objectionId, message, decision) {
    const uid = await currentUserId();
    const { data, error } = await sb.rpc('sirek_respond_objection', { p_objection: objectionId, p_message: message, p_decision: decision });
    if (error) throw new Error(error.message);
    await audit('objection', 'objection', objectionId, `Menanggapi sanggahan (${decision})`);
    return { id: String(data ?? uid), objectionId, responderId: uid, responderName: '', message, createdAt: new Date().toISOString() };
  },

  async listBanks(q) {
    const r = range(q);
    let qb = sb.from('exam_question_banks').select(BANK_SELECT, { count: 'exact' });
    qb = ilikeFilter(qb, ['name', 'subject'], q?.search);
    qb = qb.order('created_at', { ascending: false }).range(r.from, r.to);
    const { data, error, count } = await qb;
    if (error) throw error;
    return paginate((data ?? []).map((b: Record<string, unknown>) => mapBank(b)), count ?? 0, q);
  },
  async saveBank(input) {
    const row = { name: input.name, subject: input.subject ?? '', description: input.description ?? '', status: input.status ?? 'draft' };
    if (input.id) {
      const { data, error } = await sb.from('exam_question_banks').update(row).eq('id', input.id).select(BANK_SELECT).single();
      if (error) throw error;
      await audit('update', 'question_bank', input.id, `Memperbarui bank soal ${input.name}`);
      return mapBank(data);
    }
    const { data, error } = await sb.from('exam_question_banks').insert(row).select(BANK_SELECT).single();
    if (error) throw error;
    await audit('create', 'question_bank', data.id, `Membuat bank soal ${input.name}`);
    return mapBank(data);
  },
  async deleteBank(id) {
    const { error } = await sb.rpc('sirek_delete_bank', { p_id: id });
    if (error) throw new Error(error.message);
    await audit('delete', 'question_bank', id, 'Menghapus bank soal');
  },
  async listQuestions(bankId, q) {
    const r = range(q);
    const { data, error, count } = await sb.from('exam_questions').select('*', { count: 'exact' }).eq('bank_id', bankId).order('created_at').range(r.from, r.to);
    if (error) throw error;
    return paginate((data ?? []).map(mapQuestion), count ?? 0, q);
  },
  async saveQuestion(input) {
    const row = { bank_id: input.bankId, type: input.type ?? 'multiple_choice', text: input.text, options: input.options ?? [], answer_key: input.answerKey ?? '', score: input.score ?? 10, difficulty: input.difficulty ?? 'easy' };
    if (input.id) {
      const { data, error } = await sb.from('exam_questions').update(row).eq('id', input.id).select().single();
      if (error) throw error;
      await audit('update', 'exam_question', input.id, 'Memperbarui soal');
      return mapQuestion(data);
    }
    const { data, error } = await sb.from('exam_questions').insert(row).select().single();
    if (error) throw error;
    await audit('create', 'exam_question', data.id, 'Menambahkan soal');
    return mapQuestion(data);
  },
  async deleteQuestion(id) {
    const { error } = await sb.from('exam_questions').delete().eq('id', id);
    if (error) throw error;
    await audit('delete', 'exam_question', id, 'Menghapus soal');
  },
  async listExamSchedules(q) {
    const r = range(q);
    let qb = sb.from('exam_schedules').select(EXAM_SELECT, { count: 'exact' });
    if (q?.filters?.status && q.filters.status !== 'all') qb = qb.eq('status', q.filters.status);
    qb = ilikeFilter(qb, ['name'], q?.search);
    qb = qb.order('start_at').range(r.from, r.to);
    const { data, error, count } = await qb;
    if (error) throw error;
    return paginate((data ?? []).map((s: Record<string, unknown>) => mapExamSchedule(s)), count ?? 0, q);
  },
  async saveExamSchedule(input: ExamScheduleInput) {
    const row = {
      name: input.name, period_id: input.periodId, bank_id: input.bankId, vacancy_id: input.vacancyId,
      start_at: input.startAt, end_at: input.endAt, duration_minutes: input.durationMinutes,
      location: input.location, quota: input.quota, status: input.status ?? 'scheduled',
    };
    if (input.id) {
      const { data, error } = await sb.from('exam_schedules').update(row).eq('id', input.id).select(EXAM_SELECT).single();
      if (error) throw error;
      await audit('update', 'exam_schedule', input.id, `Memperbarui jadwal CBT ${input.name}`);
      return mapExamSchedule(data);
    }
    const { data, error } = await sb.from('exam_schedules').insert(row).select(EXAM_SELECT).single();
    if (error) throw error;
    await audit('create', 'exam_schedule', data.id, `Membuat jadwal CBT ${input.name}`);
    return mapExamSchedule(data);
  },
  async deleteExamSchedule(id) {
    const { error } = await sb.rpc('sirek_delete_exam_schedule', { p_id: id });
    if (error) throw new Error(error.message);
    await audit('delete', 'exam_schedule', id, 'Menghapus jadwal CBT');
  },
  async listExamParticipants(scheduleId, q) {
    const r = range(q);
    const { data, error, count } = await sb.from('exam_participants').select('id,schedule_id,application_id,seat_number,status,score,applications(registration_number,profiles(full_name))', { count: 'exact' }).eq('schedule_id', scheduleId).order('seat_number').range(r.from, r.to);
    if (error) throw error;
    const rows: ExamParticipant[] = (data ?? []).map((p: Record<string, unknown>) => ({
      id: p.id as string, scheduleId: p.schedule_id as string, applicationId: p.application_id as string,
      applicantName: (p.applications as { profiles?: { full_name?: string } } | undefined)?.profiles?.full_name ?? '',
      registrationNumber: (p.applications as { registration_number?: string } | undefined)?.registration_number ?? '',
      seatNumber: (p.seat_number as string) ?? '', status: p.status as ExamParticipant['status'], score: (p.score as number) ?? undefined,
    }));
    return paginate(rows, count ?? 0, q);
  },
  async addExamParticipants(scheduleId, applicationIds) {
    const { error } = await sb.rpc('sirek_add_exam_participants', { p_schedule: scheduleId, p_applications: applicationIds });
    if (error) throw new Error(error.message);
    await audit('update', 'exam_schedule', scheduleId, `Menambahkan ${applicationIds.length} peserta CBT`);
  },
  async removeExamParticipant(participantId) {
    const { error } = await sb.from('exam_participants').delete().eq('id', participantId);
    if (error) throw error;
    await audit('delete', 'exam_participant', participantId, 'Menghapus peserta CBT');
  },
  async setExamPresence(participantId, status) {
    const { error } = await sb.from('exam_participants').update({ status }).eq('id', participantId);
    if (error) throw error;
    await audit('update', 'exam_participant', participantId, 'Mengubah kehadiran peserta CBT');
  },
  async submitExamScores(participantId, score) {
    const { error } = await sb.rpc('sirek_submit_exam_score', { p_participant: participantId, p_score: score });
    if (error) throw new Error(error.message);
    await audit('input_score', 'exam_participant', participantId, `Menginput nilai CBT: ${score}`);
  },
  async listExamResults(q) {
    const r = range(q);
    let qb = sb.from('exam_results').select('id,participant_id,total_score,max_score,passed,published,created_at,exam_participants(application_id,applications(registration_number,profiles(full_name)),exam_schedules(name))', { count: 'exact' });
    if (q?.filters?.passed !== undefined && q.filters.passed !== 'all') qb = qb.eq('passed', q.filters.passed === 'true');
    qb = qb.order('created_at', { ascending: false }).range(r.from, r.to);
    const { data, error, count } = await qb;
    if (error) throw error;
    return paginate((data ?? []).map((rr: Record<string, unknown>) => mapExamResult(rr)), count ?? 0, q);
  },

  async listHealthTests(q) {
    const r = range(q);
    let qb = sb.from('health_test_results').select('id,application_id,scheduled_at,height_cm,weight_kg,blood_pressure,vision,conclusion,passed,notes,created_at,applications(registration_number,profiles(full_name)),examiner:profiles!health_test_results_examiner_id_fkey(full_name)', { count: 'exact' });
    if (q?.filters?.passed !== undefined && q.filters.passed !== 'all') qb = qb.eq('passed', q.filters.passed === 'true');
    qb = qb.order('created_at', { ascending: false }).range(r.from, r.to);
    const { data, error, count } = await qb;
    if (error) throw error;
    const rows: HealthTestResult[] = (data ?? []).map((h: Record<string, unknown>) => ({
      id: h.id as string, applicationId: h.application_id as string,
      applicantName: (h.applications as { profiles?: { full_name?: string } } | undefined)?.profiles?.full_name ?? '',
      examinerName: (h.examiner as { full_name?: string } | undefined)?.full_name ?? '',
      scheduledAt: (h.scheduled_at as string) ?? '', heightCm: (h.height_cm as number) ?? 0, weightKg: (h.weight_kg as number) ?? 0,
      bloodPressure: (h.blood_pressure as string) ?? '', vision: (h.vision as string) ?? '',
      conclusion: h.conclusion as HealthTestResult['conclusion'], passed: h.passed as boolean, notes: (h.notes as string) ?? '', createdAt: h.created_at as string,
    }));
    return paginate(rows, count ?? 0, q);
  },
  async saveHealthTest(input) {
    const uid = await currentUserId();
    const row = {
      application_id: input.applicationId, examiner_id: uid, scheduled_at: input.scheduledAt ?? new Date().toISOString(),
      height_cm: input.heightCm ?? 0, weight_kg: input.weightKg ?? 0, blood_pressure: input.bloodPressure ?? '',
      vision: input.vision ?? 'Normal', conclusion: input.conclusion ?? 'fit',
      passed: input.conclusion !== 'unfit', notes: input.notes ?? '',
    };
    let saved;
    if (input.id) {
      const res = await sb.from('health_test_results').update(row).eq('id', input.id).select('id,application_id,scheduled_at,height_cm,weight_kg,blood_pressure,vision,conclusion,passed,notes,created_at').single();
      if (res.error) throw res.error;
      saved = res.data;
    } else {
      const res = await sb.from('health_test_results').insert(row).select('id,application_id,scheduled_at,height_cm,weight_kg,blood_pressure,vision,conclusion,passed,notes,created_at').single();
      if (res.error) throw res.error;
      saved = res.data;
      const { error: rpcErr } = await sb.rpc('sirek_post_health_test', { p_application: input.applicationId, p_passed: row.passed });
      if (rpcErr) throw rpcErr;
    }
    await audit('input_score', 'health_test', saved.id, 'Menginput hasil tes kesehatan');
    const full = await sb.from('health_test_results').select('id,application_id,scheduled_at,height_cm,weight_kg,blood_pressure,vision,conclusion,passed,notes,created_at,applications(registration_number,profiles(full_name)),examiner:profiles!health_test_results_examiner_id_fkey(full_name)').eq('id', saved.id).single();
    return mapHealth(full.data ?? saved);
  },

  async listInterviewSchedules(q) {
    const r = range(q);
    let qb = sb.from('interview_schedules').select(IVAL_SELECT, { count: 'exact' });
    if (q?.filters?.status && q.filters.status !== 'all') qb = qb.eq('status', q.filters.status);
    qb = ilikeFilter(qb, ['name'], q?.search);
    qb = qb.order('start_at').range(r.from, r.to);
    const { data, error, count } = await qb;
    if (error) throw error;
    return paginate((data ?? []).map((s: Record<string, unknown>) => mapInterviewSchedule(s)), count ?? 0, q);
  },
  async saveInterviewSchedule(input) {
    const row = { name: input.name, period_id: input.periodId, start_at: input.startAt, end_at: input.endAt, location: input.location, panel_members: input.panelMembers ?? [], status: input.status ?? 'scheduled' };
    if (input.id) {
      const { data, error } = await sb.from('interview_schedules').update(row).eq('id', input.id).select(IVAL_SELECT).single();
      if (error) throw error;
      await audit('update', 'interview_schedule', input.id, `Memperbarui jadwal wawancara ${input.name}`);
      return mapInterviewSchedule(data);
    }
    const { data, error } = await sb.from('interview_schedules').insert(row).select(IVAL_SELECT).single();
    if (error) throw error;
    await audit('create', 'interview_schedule', data.id, `Membuat jadwal wawancara ${input.name}`);
    return mapInterviewSchedule(data);
  },
  async deleteInterviewSchedule(id) {
    const { error } = await sb.rpc('sirek_delete_interview_schedule', { p_id: id });
    if (error) throw new Error(error.message);
    await audit('delete', 'interview_schedule', id, 'Menghapus jadwal wawancara');
  },
  async listInterviewParticipants(scheduleId, q) {
    const r = range(q);
    const { data, error, count } = await sb.from('interview_participants').select('id,schedule_id,application_id,slot_start,status,applications(registration_number,profiles(full_name))', { count: 'exact' }).eq('schedule_id', scheduleId).order('slot_start').range(r.from, r.to);
    if (error) throw error;
    const rows: InterviewParticipant[] = (data ?? []).map((p: Record<string, unknown>) => ({
      id: p.id as string, scheduleId: p.schedule_id as string, applicationId: p.application_id as string,
      applicantName: (p.applications as { profiles?: { full_name?: string } } | undefined)?.profiles?.full_name ?? '',
      registrationNumber: (p.applications as { registration_number?: string } | undefined)?.registration_number ?? '',
      slotStart: (p.slot_start as string) ?? '', status: p.status as InterviewParticipant['status'],
      assessed: p.status === 'done',
    }));
    return paginate(rows, count ?? 0, q);
  },
  async addInterviewParticipants(scheduleId, applicationIds) {
    const { error } = await sb.rpc('sirek_add_interview_participants', { p_schedule: scheduleId, p_applications: applicationIds });
    if (error) throw new Error(error.message);
    await audit('update', 'interview_schedule', scheduleId, `Menambahkan ${applicationIds.length} peserta wawancara`);
  },
  async listMyInterviewAssignments(q) {
    const r = range(q);
    const { data, error, count } = await sb.from('interview_participants').select('id,schedule_id,application_id,slot_start,status,applications(registration_number,profiles(full_name)),interview_schedules!inner(panel_members)', { count: 'exact' }).order('slot_start').range(r.from, r.to);
    if (error) throw error;
    const rows: InterviewParticipant[] = (data ?? []).map((p: Record<string, unknown>) => ({
      id: p.id as string, scheduleId: p.schedule_id as string, applicationId: p.application_id as string,
      applicantName: (p.applications as { profiles?: { full_name?: string } } | undefined)?.profiles?.full_name ?? '',
      registrationNumber: (p.applications as { registration_number?: string } | undefined)?.registration_number ?? '',
      slotStart: (p.slot_start as string) ?? '', status: p.status as InterviewParticipant['status'],
      assessed: p.status === 'done',
    }));
    return paginate(rows, count ?? 0, q);
  },
  async submitInterviewAssessment(input) {
    const uid = await currentUserId();
    const total = Object.values(input.scores).reduce((s, v) => s + Number(v || 0), 0);
    const { data, error } = await sb.from('interview_assessments').insert({
      schedule_id: input.scheduleId, application_id: input.applicationId, interviewer_id: uid,
      scores: input.scores, total_score: total, notes: input.notes, recommendation: input.recommendation,
    }).select().single();
    if (error) throw new Error(error.message);
    const { error: rpcErr } = await sb.rpc('sirek_post_interview', { p_application: input.applicationId, p_score: total, p_recommendation: input.recommendation });
    if (rpcErr) throw rpcErr;
    await audit('input_score', 'interview_assessment', data.id, `Menginput nilai wawancara: ${total}`);
    const { data: full } = await sb.from('interview_assessments').select('id,schedule_id,application_id,scores,total_score,notes,recommendation,created_at,applications(registration_number,profiles(full_name)),interviewer:profiles!interview_assessments_interviewer_id_fkey(full_name)').eq('id', data.id).single();
    return mapInterviewAssessment(full ?? data);
  },
  async listMyAssessments(q) {
    const uid = await currentUserId();
    const r = range(q);
    let qb = sb.from('interview_assessments').select('id,schedule_id,application_id,scores,total_score,notes,recommendation,created_at,applications(registration_number,profiles(full_name)),interviewer:profiles!interview_assessments_interviewer_id_fkey(full_name)', { count: 'exact' });
    if (!(await this.getSession())?.roles?.includes('admin')) qb = qb.eq('interviewer_id', uid);
    qb = qb.order('created_at', { ascending: false }).range(r.from, r.to);
    const { data, error, count } = await qb;
    if (error) throw error;
    return paginate((data ?? []).map((a: Record<string, unknown>) => mapInterviewAssessment(a)), count ?? 0, q);
  },

  async getRecapitulation(q) {
    const { data, error } = await sb.rpc('sirek_recapitulation', {
      p_period: (q?.filters?.periodId as string) ?? null,
      p_vacancy: (q?.filters?.vacancyId as string) ?? null,
      p_search: q?.search ?? null,
    });
    if (error) throw error;
    const rows = (data ?? []) as Record<string, unknown>[];
    const mapped: RecapRow[] = rows.map((r) => ({
      applicationId: r.application_id as string, registrationNumber: r.registration_number as string,
      applicantName: r.applicant_name as string, vacancyTitle: r.vacancy_title as string,
      institutionName: r.institution_name as string, assignmentType: r.assignment_type as RecapRow['assignmentType'],
      verificationPassed: r.verification_passed as boolean, examScore: (r.exam_score as number) ?? undefined,
      healthPassed: (r.health_passed as boolean) ?? undefined, interviewScore: (r.interview_score as number) ?? undefined,
      finalScore: (r.final_score as number) ?? undefined, rank: (r.rank as number) ?? undefined,
      overallStatus: r.overall_status as RecapRow['overallStatus'], published: r.published as boolean,
    }));
    return paginate(mapped, mapped.length, q);
  },
  async approveApplicationResult(applicationId) {
    const { error } = await sb.rpc('sirek_approve_application', { p_application: applicationId });
    if (error) throw new Error(error.message);
    await audit('approve', 'application', applicationId, 'Menyetujui hasil seleksi');
  },
  async approveAllResults(periodId) {
    const { data, error } = await sb.rpc('sirek_approve_all', { p_period: periodId });
    if (error) throw new Error(error.message);
    await audit('approve', 'period', periodId, 'Menyetujui hasil seleksi secara massal');
    return Number(data ?? 0);
  },
  async publishResults(periodId) {
    const { data, error } = await sb.rpc('sirek_publish_results', { p_period: periodId });
    if (error) throw new Error(error.message);
    await audit('publish', 'period', periodId, 'Mempublikasikan hasil seleksi');
    return Number(data ?? 0);
  },
  async listSelectionResults(q) {
    const r = range(q);
    let qb = sb.from('selection_results').select('id,application_id,stage,score,rank,passed,published_at,created_at,applications(registration_number,profiles(full_name)),approver:profiles!selection_results_approved_by_fkey(full_name)', { count: 'exact' });
    if (q?.filters?.stage && q.filters.stage !== 'all') qb = qb.eq('stage', q.filters.stage);
    if (q?.filters?.passed !== undefined && q.filters.passed !== 'all') qb = qb.eq('passed', q.filters.passed === 'true');
    qb = qb.order('created_at', { ascending: false }).range(r.from, r.to);
    const { data, error, count } = await qb;
    if (error) throw error;
    return paginate((data ?? []).map((rr: Record<string, unknown>) => mapSelectionResult(rr)), count ?? 0, q);
  },
  async getMyResults() {
    const uid = await currentUserId();
    const { data, error } = await sb.from('selection_results').select('id,application_id,stage,score,rank,passed,published_at,created_at,applications!inner(applicant_id,registration_number,profiles(full_name)),approver:profiles!selection_results_approved_by_fkey(full_name)').eq('applications.applicant_id', uid).order('created_at');
    if (error) throw error;
    return (data ?? []).map(mapSelectionResult);
  },

  async exportReport(kind, filters) {
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    let headers: string[] = [];
    let rows: (string | number | boolean | undefined)[][] = [];
    if (kind === 'applicants') {
      const { rows: r } = await this.listApplications({ ...filters, pageSize: 10000 });
      headers = ['No. Registrasi', 'Nama', 'Email', 'Lowongan', 'Instansi', 'Tahap', 'Status', 'Nilai Final', 'Peringkat'];
      rows = r.map((x) => [x.registrationNumber, x.applicantName, x.applicantEmail, x.vacancyTitle, x.institutionName, x.stage, x.stageStatus, x.finalScore ?? '', x.rank ?? '']);
    } else if (kind === 'documents') {
      const { rows: r } = await this.listAllDocuments({ ...filters, pageSize: 10000 });
      headers = ['Pelamar', 'Jenis Dokumen', 'Nama Berkas', 'Ukuran (KB)', 'Status', 'Catatan'];
      rows = r.map((x) => [x.applicantName, x.typeName, x.fileName, Math.round(x.sizeBytes / 1024), x.status, x.notes ?? '']);
    } else if (kind === 'exam') {
      const { rows: r } = await this.listExamResults({ ...filters, pageSize: 10000 });
      headers = ['Pelamar', 'Jadwal', 'Nilai', 'Lulus'];
      rows = r.map((x) => [x.applicantName, x.scheduleName, x.totalScore, x.passed ? 'Ya' : 'Tidak']);
    } else if (kind === 'interview') {
      const { rows: r } = await this.listMyAssessments({ ...filters, pageSize: 10000 });
      headers = ['Pelamar', 'Pewawancara', 'Total', 'Rekomendasi'];
      rows = r.map((x) => [x.applicantName, x.interviewerName, x.totalScore, x.recommendation]);
    } else {
      const { rows: r } = await this.getRecapitulation({ ...filters, pageSize: 10000 });
      headers = ['No. Registrasi', 'Nama', 'Lowongan', 'Nilai CBT', 'Nilai Wawancara', 'Nilai Final', 'Peringkat', 'Status'];
      rows = r.map((x) => [x.registrationNumber, x.applicantName, x.vacancyTitle, x.examScore ?? '', x.interviewScore ?? '', x.finalScore ?? '', x.rank ?? '', x.overallStatus]);
    }
    const csv = '\uFEFF' + [headers.map(esc).join(';'), ...rows.map((r) => r.map(esc).join(';'))].join('\r\n');
    return new Blob([csv], { type: 'text/csv;charset=utf-8' });
  },

  async listAnnouncements(q) {
    const r = range(q);
    let qb = sb.from('announcements').select('id,title,body,audience,status,published_at,created_by,created_at,profiles(full_name)', { count: 'exact' });
    qb = ilikeFilter(qb, ['title'], q?.search);
    qb = qb.order('created_at', { ascending: false }).range(r.from, r.to);
    const { data, error, count } = await qb;
    if (error) throw error;
    const rows = (data ?? []).map((a: Record<string, unknown>) => ({
      id: a.id as string, title: a.title as string, body: (a.body as string) ?? '', audience: ((a.audience ?? []) as string[]) as Announcement['audience'],
      status: a.status as 'draft' | 'published', publishedAt: (a.published_at as string) ?? undefined,
      createdByName: (a.profiles as { full_name?: string } | undefined)?.full_name ?? '', createdAt: a.created_at as string,
    }));
    return paginate(rows, count ?? 0, q);
  },
  async saveAnnouncement(input) {
    const uid = await currentUserId();
    const row = { title: input.title, body: input.body, audience: input.audience ?? ['applicant'], status: input.status ?? 'draft', published_at: input.status === 'published' ? new Date().toISOString() : null };
    let saved;
    if (input.id) {
      const res = await sb.from('announcements').update(row).eq('id', input.id).select().single();
      if (res.error) throw res.error;
      saved = res.data;
    } else {
      const res = await sb.from('announcements').insert({ ...row, created_by: uid }).select().single();
      if (res.error) throw res.error;
      saved = res.data;
    }
    await audit(input.id ? 'update' : 'create', 'announcement', saved.id, `Pengumuman: ${input.title}`);
    return {
      id: saved.id, title: saved.title, body: saved.body, audience: saved.audience, status: saved.status,
      publishedAt: saved.published_at ?? undefined, createdByName: '', createdAt: saved.created_at,
    };
  },
  async deleteAnnouncement(id) {
    const { error } = await sb.from('announcements').delete().eq('id', id);
    if (error) throw error;
    await audit('delete', 'announcement', id, 'Menghapus pengumuman');
  },

  async listAuditLogs(q) {
    const r = range(q);
    let qb = sb.from('audit_logs').select('id,actor_id,actor_role,action,entity,entity_id,summary,before_data,after_data,ip_address,created_at,profiles(full_name)', { count: 'exact' });
    if (q?.filters?.action && q.filters.action !== 'all') qb = qb.eq('action', q.filters.action);
    if (q?.filters?.entity && q.filters.entity !== 'all') qb = qb.eq('entity', q.filters.entity);
    qb = ilikeFilter(qb, ['summary'], q?.search);
    qb = qb.order('created_at', { ascending: false }).range(r.from, r.to);
    const { data, error, count } = await qb;
    if (error) throw error;
    return paginate((data ?? []).map((a: Record<string, unknown>) => mapAudit(a)), count ?? 0, q);
  },

  async listSettings() {
    const { data, error } = await sb.from('system_settings').select('*').order('category');
    if (error) throw error;
    return (data ?? []).map(mapSetting);
  },
  async updateSetting(key, value) {
    const { data, error } = await sb.from('system_settings').update({ value, updated_at: new Date().toISOString() }).eq('key', key).select().single();
    if (error) throw error;
    await audit('update', 'setting', key, `Mengubah pengaturan ${key}`);
    return mapSetting(data);
  },
};

