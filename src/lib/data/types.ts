/**
 * Kontrak data SIREK. Seluruh halaman HANYA berbicara dengan interface ini.
 * Implementasi: demo.ts (mode preview, localStorage/IndexedDB) dan
 * supabase.ts (produksi: Supabase Postgres + Auth + RLS, dokumen via Worker R2).
 */
import type {
  Announcement,
  ApplicantDashboard,
  Application,
  ApplicationDocument,
  AuditLog,
  DocumentType,
  ExamParticipant,
  ExamQuestion,
  ExamResult,
  ExamSchedule,
  ExamScheduleInput,
  HealthTestResult,
  HeadStats,
  AdminStats,
  Institution,
  InterviewAssessment,
  InterviewParticipant,
  InterviewSchedule,
  ListQuery,
  Notification,
  Objection,
  ObjectionResponse,
  Paged,
  Profile,
  QuestionBank,
  RecruitmentPeriod,
  RecapRow,
  SelectionResult,
  SelectionStage,
  SystemSetting,
  UserAccount,
  Vacancy,
  VerifierStats,
  ExaminerStats,
  InterviewerStats,
  VerificationLog,
} from '../types';

export interface UploadDocumentInput {
  applicationId: string;
  typeId: string;
  file: File;
}

export interface DocumentAccess {
  url: string;
  /** Mode demo: blob URL lokal. Mode produksi: signed URL R2 berjangka terbatas. */
  kind: 'demo' | 'signed';
  expiresIn?: number;
}

export interface ObjectionInput {
  applicationId: string;
  stage: Objection['stage'];
  subject: string;
  message: string;
}

export interface BroadcastInput {
  title: string;
  body: string;
  link?: string;
  audience: NotificationAudience;
  targetUserIds?: string[];
}

export type NotificationAudience = 'all' | 'applicants' | 'staff' | 'by_period' | 'individual';

export interface DemoAccountInfo {
  email: string;
  fullName: string;
  roleLabel: string;
  roles: string[];
}

export interface DataSource {
  readonly mode: 'demo' | 'supabase';

  /* ---------- Autentikasi ---------- */
  signIn(email: string, password: string): Promise<UserAccount>;
  signUp(email: string, password: string, fullName: string): Promise<UserAccount>;
  signOut(): Promise<void>;
  getSession(): Promise<UserAccount | null>;
  onAuthChange(cb: (user: UserAccount | null) => void): () => void;
  /** Hanya tersedia di mode demo (quick login) */
  listDemoAccounts?(): DemoAccountInfo[];
  demoReset?(): Promise<void>;

  /* ---------- Akun ---------- */
  updateMyProfile(patch: Partial<Pick<Profile, 'fullName' | 'phone'>> & { applicant?: Partial<UserAccount['applicant']> }): Promise<UserAccount>;
  changeMyPassword(currentPassword: string, newPassword: string): Promise<void>;

  /* ---------- Notifikasi ---------- */
  listMyNotifications(q?: ListQuery): Promise<Paged<Notification>>;
  unreadNotificationCount(): Promise<number>;
  markNotificationRead(id: string): Promise<void>;
  markAllNotificationsRead(): Promise<void>;
  broadcastNotification(input: BroadcastInput): Promise<void>;

  /* ---------- Dashboard per role ---------- */
  getApplicantDashboard(): Promise<ApplicantDashboard>;
  getVerifierStats(): Promise<VerifierStats>;
  getExaminerStats(): Promise<ExaminerStats>;
  getInterviewerStats(): Promise<InterviewerStats>;
  getHeadStats(): Promise<HeadStats>;
  getAdminStats(): Promise<AdminStats>;

  /* ---------- Pengguna (admin) ---------- */
  listUsers(q?: ListQuery): Promise<Paged<UserAccount>>;
  createUserAccount(input: { email: string; fullName: string; password: string; roles: string[]; phone?: string }): Promise<UserAccount>;
  updateUserAccount(id: string, patch: { fullName?: string; phone?: string; roles?: string[]; isActive?: boolean }): Promise<UserAccount>;
  deleteUserAccount(id: string): Promise<void>;

  /* ---------- Instansi ---------- */
  listInstitutions(q?: ListQuery): Promise<Paged<Institution>>;
  saveInstitution(input: Partial<Institution> & { name: string }): Promise<Institution>;
  deleteInstitution(id: string): Promise<void>;

  /* ---------- Periode & tahapan ---------- */
  listPeriods(q?: ListQuery): Promise<Paged<RecruitmentPeriod>>;
  savePeriod(input: Partial<RecruitmentPeriod> & { name: string }): Promise<RecruitmentPeriod>;
  deletePeriod(id: string): Promise<void>;
  activatePeriod(id: string): Promise<void>;
  listStages(periodId: string): Promise<SelectionStage[]>;
  saveStage(input: Partial<SelectionStage> & { periodId: string; name: string }): Promise<SelectionStage>;
  deleteStage(id: string): Promise<void>;

  /* ---------- Lowongan ---------- */
  listVacancies(q?: ListQuery): Promise<Paged<Vacancy>>;
  getVacancy(id: string): Promise<Vacancy>;
  saveVacancy(input: Partial<Vacancy> & { title: string; institutionId: string; periodId: string; quota: number }): Promise<Vacancy>;
  deleteVacancy(id: string): Promise<void>;

  /* ---------- Pendaftaran (pelamar) ---------- */
  listOpenVacancies(q?: ListQuery): Promise<Paged<Vacancy>>;
  applyToVacancy(vacancyId: string): Promise<Application>;
  listMyApplications(): Promise<Application[]>;
  getMyApplication(applicationId: string): Promise<Application>;

  /* ---------- Dokumen ---------- */
  listDocumentTypes(): Promise<DocumentType[]>;
  uploadDocument(input: UploadDocumentInput): Promise<ApplicationDocument>;
  replaceDocument(documentId: string, file: File): Promise<ApplicationDocument>;
  deleteDocument(documentId: string): Promise<void>;
  getDocumentAccess(documentId: string): Promise<DocumentAccess>;
  listMyDocuments(applicationId: string): Promise<ApplicationDocument[]>;
  /** Monitor dokumen: seluruh dokumen dengan filter (admin/verifikator) */
  listAllDocuments(q?: ListQuery): Promise<Paged<ApplicationDocument>>;
  verifyDocument(documentId: string, action: 'verified' | 'rejected' | 'fix_required', notes: string): Promise<ApplicationDocument>;
  listVerificationHistory(q?: ListQuery): Promise<Paged<VerificationLog>>;

  /* ---------- Pendaftaran (staf/admin): daftar aplikasi dengan filter ---------- */
  listApplications(q?: ListQuery): Promise<Paged<Application>>;
  assignVerifier(applicationId: string, verifierId: string): Promise<void>;
  updateApplicationStage(applicationId: string, stage: Application['stage'], status: Application['stageStatus']): Promise<void>;

  /* ---------- Sanggah ---------- */
  createObjection(input: ObjectionInput): Promise<Objection>;
  listMyObjections(): Promise<Objection[]>;
  listObjections(q?: ListQuery): Promise<Paged<Objection>>;
  respondObjection(objectionId: string, message: string, decision: 'accepted' | 'rejected'): Promise<ObjectionResponse>;

  /* ---------- Bank soal & CBT ---------- */
  listBanks(q?: ListQuery): Promise<Paged<QuestionBank>>;
  saveBank(input: Partial<QuestionBank> & { name: string }): Promise<QuestionBank>;
  deleteBank(id: string): Promise<void>;
  listQuestions(bankId: string, q?: ListQuery): Promise<Paged<ExamQuestion>>;
  saveQuestion(input: Partial<ExamQuestion> & { bankId: string; text: string }): Promise<ExamQuestion>;
  deleteQuestion(id: string): Promise<void>;
  listExamSchedules(q?: ListQuery): Promise<Paged<ExamSchedule>>;
  saveExamSchedule(input: ExamScheduleInput): Promise<ExamSchedule>;
  deleteExamSchedule(id: string): Promise<void>;
  listExamParticipants(scheduleId: string, q?: ListQuery): Promise<Paged<ExamParticipant>>;
  addExamParticipants(scheduleId: string, applicationIds: string[]): Promise<void>;
  removeExamParticipant(participantId: string): Promise<void>;
  setExamPresence(participantId: string, status: ExamParticipant['status']): Promise<void>;
  submitExamScores(participantId: string, score: number): Promise<void>;
  listExamResults(q?: ListQuery): Promise<Paged<ExamResult>>;

  /* ---------- Tes kesehatan ---------- */
  listHealthTests(q?: ListQuery): Promise<Paged<HealthTestResult>>;
  saveHealthTest(input: Partial<HealthTestResult> & { applicationId: string }): Promise<HealthTestResult>;

  /* ---------- Wawancara ---------- */
  listInterviewSchedules(q?: ListQuery): Promise<Paged<InterviewSchedule>>;
  saveInterviewSchedule(input: Partial<InterviewSchedule> & { name: string; periodId: string; startAt: string; endAt: string; location: string }): Promise<InterviewSchedule>;
  deleteInterviewSchedule(id: string): Promise<void>;
  listInterviewParticipants(scheduleId: string, q?: ListQuery): Promise<Paged<InterviewParticipant>>;
  addInterviewParticipants(scheduleId: string, applicationIds: string[]): Promise<void>;
  listMyInterviewAssignments(q?: ListQuery): Promise<Paged<InterviewParticipant>>;
  submitInterviewAssessment(input: {
    scheduleId: string;
    applicationId: string;
    scores: InterviewAssessment['scores'];
    notes: string;
    recommendation: InterviewAssessment['recommendation'];
  }): Promise<InterviewAssessment>;
  listMyAssessments(q?: ListQuery): Promise<Paged<InterviewAssessment>>;

  /* ---------- Rekapitulasi, persetujuan, publikasi ---------- */
  getRecapitulation(q?: ListQuery): Promise<Paged<RecapRow>>;
  approveApplicationResult(applicationId: string): Promise<void>;
  approveAllResults(periodId: string): Promise<number>;
  publishResults(periodId: string): Promise<number>;
  listSelectionResults(q?: ListQuery): Promise<Paged<SelectionResult>>;
  getMyResults(): Promise<SelectionResult[]>;

  /* ---------- Laporan & ekspor ---------- */
  exportReport(kind: 'applicants' | 'documents' | 'exam' | 'interview' | 'recap', filters?: ListQuery): Promise<Blob>;

  /* ---------- Pengumuman ---------- */
  listAnnouncements(q?: ListQuery): Promise<Paged<Announcement>>;
  saveAnnouncement(input: Partial<Announcement> & { title: string; body: string }): Promise<Announcement>;
  deleteAnnouncement(id: string): Promise<void>;

  /* ---------- Audit log ---------- */
  listAuditLogs(q?: ListQuery): Promise<Paged<AuditLog>>;

  /* ---------- Pengaturan ---------- */
  listSettings(): Promise<SystemSetting[]>;
  updateSetting(key: string, value: string): Promise<SystemSetting>;
}
