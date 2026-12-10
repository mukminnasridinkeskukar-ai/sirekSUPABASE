/**
 * Tipe domain SIREK — dipakai bersama oleh seluruh adapter data (demo & Supabase),
 * komponen UI, dan halaman. Konvensi: properti camelCase di frontend.
 */

export type RoleId = 'applicant' | 'verifier' | 'examiner' | 'interviewer' | 'head' | 'admin';

export interface Profile {
  id: string;
  email: string;
  fullName: string;
  phone: string;
  avatarUrl?: string;
  createdAt: string;
  lastLoginAt?: string;
}

export interface UserAccount extends Profile {
  roles: RoleId[];
  isActive: boolean;
  /** Biodata pelamar (hanya terisi bila user punya role applicant) */
  applicant?: ApplicantData;
}

export interface ApplicantData {
  nik: string;
  placeOfBirth: string;
  dateOfBirth: string;
  gender: 'L' | 'P';
  religion: string;
  maritalStatus: string;
  address: string;
  city: string;
  province: string;
  education: string;
  university: string;
  major: string;
  graduationYear: number;
  gpa?: number;
  strNumber?: string;
  strExpiry?: string;
  workExperienceYears: number;
  currentEmployer?: string;
}

export interface Institution {
  id: string;
  code: string;
  name: string;
  type: string;
  address: string;
  phone?: string;
  createdAt: string;
}

export type PeriodStatus = 'draft' | 'active' | 'closed' | 'archived';

export interface RecruitmentPeriod {
  id: string;
  name: string;
  startDate: string;
  endDate: string;
  /** Batas akhir masa sanggah */
  objectionDeadline: string;
  status: PeriodStatus;
  createdAt: string;
}

/** Tahapan seleksi per periode — dikonfigurasi lewat UI, tanpa ubah kode */
export interface SelectionStage {
  id: string;
  periodId: string;
  order: number;
  code: string;
  name: string;
  enabled: boolean;
  /** Bobot nilai tahap terhadap skor akhir, dalam persen */
  weight: number;
}

export type VacancyStatus = 'draft' | 'open' | 'closed';
export type AssignmentType = 'umum' | 'pkd';

export interface Vacancy {
  id: string;
  code: string;
  title: string;
  description: string;
  institutionId: string;
  institutionName: string;
  institutionCode: string;
  periodId: string;
  periodName: string;
  assignmentType: AssignmentType;
  quota: number;
  applicantCount: number;
  requiresStr: boolean;
  requiresPkd: boolean;
  educationLevel: string;
  status: VacancyStatus;
  openDate: string;
  closeDate: string;
  createdAt: string;
}

/** Kunci tahapan bawaan (bisa ditambah/dinonaktifkan lewat konfigurasi periode) */
export type StageKey =
  | 'registration'
  | 'verification'
  | 'objection'
  | 'cbt'
  | 'health'
  | 'interview'
  | 'recap'
  | 'approval'
  | 'published';

export type StageStatus = 'pending' | 'in_review' | 'fix_required' | 'passed' | 'failed';

export interface Application {
  id: string;
  registrationNumber: string;
  applicantId: string;
  applicantName: string;
  applicantEmail: string;
  vacancyId: string;
  vacancyCode: string;
  vacancyTitle: string;
  assignmentType: AssignmentType;
  institutionId: string;
  institutionName: string;
  institutionCode: string;
  periodId: string;
  periodName: string;
  /** Tahap aktif saat ini */
  stage: StageKey;
  /** Status pada tahap aktif */
  stageStatus: StageStatus;
  overallStatus: 'in_process' | 'passed' | 'failed' | 'published';
  /** Verifikator yang ditugaskan (distribusi berkas) */
  assignedVerifierId?: string;
  assignedVerifierName?: string;
  finalScore?: number;
  rank?: number;
  submittedAt?: string;
  /** Waktu hasil dipublikasikan (hanya untuk status published) */
  publishedAt?: string;
  createdAt: string;
}

export interface DocumentType {
  id: string;
  code: string;
  name: string;
  required: boolean;
  maxSizeMb: number;
  allowedMimes: string[];
  description: string;
}

export type DocumentStatus = 'uploaded' | 'verified' | 'rejected' | 'fix_required';

export interface ApplicationDocument {
  id: string;
  applicationId: string;
  applicantId: string;
  applicantName: string;
  typeId: string;
  typeName: string;
  /** Object key Cloudflare R2 (di mode demo: key lokal) */
  objectKey: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  status: DocumentStatus;
  notes?: string;
  uploadedAt: string;
  verifiedAt?: string;
  verifiedByName?: string;
}

export interface VerificationLog {
  id: string;
  documentId: string;
  documentTypeName: string;
  applicationId: string;
  applicantName: string;
  verifierId: string;
  verifierName: string;
  action: 'verified' | 'rejected' | 'fix_required';
  notes: string;
  createdAt: string;
}

export type ObjectionStatus = 'submitted' | 'in_review' | 'accepted' | 'rejected';

export interface Objection {
  id: string;
  applicationId: string;
  applicantId: string;
  applicantName: string;
  periodId: string;
  stage: StageKey;
  subject: string;
  message: string;
  status: ObjectionStatus;
  assignedToName?: string;
  createdAt: string;
  respondedAt?: string;
}

export interface ObjectionResponse {
  id: string;
  objectionId: string;
  responderId: string;
  responderName: string;
  message: string;
  createdAt: string;
}

export interface QuestionBank {
  id: string;
  name: string;
  subject: string;
  description: string;
  status: 'draft' | 'active' | 'archived';
  questionCount: number;
  createdByName: string;
  createdAt: string;
}

export type QuestionType = 'multiple_choice' | 'essay' | 'true_false';

export interface ExamQuestion {
  id: string;
  bankId: string;
  type: QuestionType;
  text: string;
  options: string[];
  answerKey: string;
  score: number;
  difficulty: 'easy' | 'medium' | 'hard';
  createdAt: string;
}

export interface ExamSchedule {
  id: string;
  name: string;
  periodId: string;
  periodName: string;
  bankId: string;
  bankName: string;
  vacancyId: string;
  vacancyTitle: string;
  startAt: string;
  endAt: string;
  durationMinutes: number;
  location: string;
  quota: number;
  participantCount: number;
  status: 'draft' | 'scheduled' | 'ongoing' | 'completed';
  createdAt: string;
}

export interface ExamScheduleInput {
  id?: string;
  name: string;
  periodId: string;
  bankId: string;
  vacancyId: string;
  startAt: string;
  endAt: string;
  durationMinutes: number;
  location: string;
  quota: number;
  status?: ExamSchedule['status'];
}

export interface ExamParticipant {
  id: string;
  scheduleId: string;
  applicationId: string;
  applicantName: string;
  registrationNumber: string;
  seatNumber: string;
  status: 'invited' | 'present' | 'absent' | 'completed';
  score?: number;
}

export interface ExamResult {
  id: string;
  participantId: string;
  applicationId: string;
  applicantName: string;
  scheduleName: string;
  totalScore: number;
  maxScore: number;
  passed: boolean;
  published: boolean;
  createdAt: string;
}

export interface HealthTestResult {
  id: string;
  applicationId: string;
  applicantName: string;
  examinerName: string;
  scheduledAt: string;
  heightCm: number;
  weightKg: number;
  bloodPressure: string;
  vision: string;
  conclusion: 'fit' | 'fit_with_notes' | 'unfit';
  passed: boolean;
  notes: string;
  createdAt: string;
}

export interface InterviewSchedule {
  id: string;
  name: string;
  periodId: string;
  periodName: string;
  startAt: string;
  endAt: string;
  location: string;
  panelMembers: string[];
  participantCount: number;
  status: 'draft' | 'scheduled' | 'ongoing' | 'completed';
  createdAt: string;
}

export interface InterviewParticipant {
  id: string;
  scheduleId: string;
  applicationId: string;
  applicantName: string;
  registrationNumber: string;
  slotStart: string;
  status: 'waiting' | 'done' | 'absent';
  assessed?: boolean;
}

export interface InterviewScoreDetail {
  communication: number;
  motivation: number;
  knowledge: number;
  ethics: number;
  appearance: number;
}

export interface InterviewAssessment {
  id: string;
  scheduleId: string;
  applicationId: string;
  applicantName: string;
  interviewerId: string;
  interviewerName: string;
  scores: InterviewScoreDetail;
  totalScore: number;
  notes: string;
  recommendation: 'strongly_recommended' | 'recommended' | 'not_recommended';
  createdAt: string;
}

export interface SelectionResult {
  id: string;
  applicationId: string;
  applicantName: string;
  registrationNumber: string;
  stage: StageKey;
  score: number;
  rank?: number;
  passed: boolean;
  approvedByName?: string;
  publishedAt?: string;
  createdAt: string;
}

export interface Announcement {
  id: string;
  title: string;
  body: string;
  audience: RoleId[];
  status: 'draft' | 'published';
  publishedAt?: string;
  createdByName: string;
  createdAt: string;
}

export interface Notification {
  id: string;
  userId: string;
  title: string;
  body: string;
  link?: string;
  read: boolean;
  createdAt: string;
}

export interface AuditLog {
  id: string;
  actorId: string;
  actorName: string;
  actorRole: string;
  action: string;
  entity: string;
  entityId: string;
  summary: string;
  before?: Record<string, unknown>;
  after?: Record<string, unknown>;
  ip: string;
  createdAt: string;
}

export interface SystemSetting {
  key: string;
  value: string;
  label: string;
  category: string;
  updatedAt?: string;
}

/** Statistik dashboard per role */
export interface AdminStats {
  totalApplicants: number;
  totalVacancies: number;
  totalUsers: number;
  totalDocuments: number;
  pendingDocuments: number;
  passedVerification: number;
  examParticipants: number;
  interviewParticipants: number;
  graduationRate: number;
  vacanciesTop: { label: string; value: number }[];
  stageFunnel: { label: string; value: number }[];
  recentActivity: AuditLog[];
}

export interface HeadStats {
  totalApplicants: number;
  totalVacancies: number;
  quotaTotal: number;
  passedVerification: number;
  examParticipants: number;
  examPassed: number;
  interviewParticipants: number;
  healthPassed: number;
  finalPassed: number;
  publishedCount: number;
  graduationRate: number;
  stageFunnel: { label: string; value: number }[];
  vacancyRecap: { label: string; applicants: number; quota: number }[];
}

export interface VerifierStats {
  pendingQueue: number;
  reviewedToday: number;
  approvedDocs: number;
  rejectedDocs: number;
  fixRequiredDocs: number;
  objectionsOpen: number;
  queueByVacancy: { label: string; value: number }[];
}

export interface ExaminerStats {
  totalBanks: number;
  totalQuestions: number;
  activeSchedules: number;
  completedSchedules: number;
  participantsTotal: number;
  participantsPassed: number;
  avgScore: number;
  scheduleRecap: { label: string; passed: number; failed: number }[];
}

export interface InterviewerStats {
  upcomingSchedules: number;
  assignedParticipants: number;
  assessedByMe: number;
  pendingAssessment: number;
  avgScore: number;
}

export interface ApplicantDashboard {
  hasApplication: boolean;
  application?: Application;
  documentSummary: { total: number; verified: number; rejected: number; fixRequired: number; uploaded: number };
  timeline: { stage: string; label: string; status: StageStatus; at?: string; note?: string }[];
  upcomingSchedule?: { type: 'cbt' | 'health' | 'interview'; title: string; at: string; location: string };
  unreadNotifications: number;
  announcements: Announcement[];
}

export interface RecapRow {
  applicationId: string;
  registrationNumber: string;
  applicantName: string;
  vacancyTitle: string;
  institutionName: string;
  assignmentType: AssignmentType;
  verificationPassed: boolean;
  examScore?: number;
  healthPassed?: boolean;
  interviewScore?: number;
  finalScore?: number;
  rank?: number;
  overallStatus: Application['overallStatus'];
  published: boolean;
}

/* ---------- Utilitas umum ---------- */

export interface ListQuery {
  page?: number;
  pageSize?: number;
  search?: string;
  filters?: Record<string, string | boolean | undefined>;
}

export interface Paged<T> {
  rows: T[];
  total: number;
  page: number;
  pageSize: number;
}

export interface IdOption {
  id: string;
  label: string;
}

export interface CrudInput {
  [key: string]: unknown;
}
