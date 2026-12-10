/**
 * Seed data mode demo SIREK.
 * Data ini HANYA untuk pratinjau/pengujian di lingkungan sandbox dan tersimpan
 * di browser pengguna (localStorage). Tidak pernah dipakai di mode produksi.
 * Semua nama instansi dan person adalah fiktif.
 */
import type {
  Announcement,
  Application,
  ApplicationDocument,
  AuditLog,
  DocumentType,
  ExamParticipant,
  ExamQuestion,
  ExamResult,
  ExamSchedule,
  HealthTestResult,
  Institution,
  InterviewAssessment,
  InterviewParticipant,
  InterviewSchedule,
  Notification,
  Objection,
  ObjectionResponse,
  QuestionBank,
  RecruitmentPeriod,
  SelectionResult,
  SelectionStage,
  SystemSetting,
  UserAccount,
  Vacancy,
  VerificationLog,
} from '../types';

export interface DemoDB {
  version: number;
  users: DemoUser[];
  institutions: Institution[];
  periods: RecruitmentPeriod[];
  stages: SelectionStage[];
  vacancies: Vacancy[];
  applications: Application[];
  documentTypes: DocumentType[];
  documents: ApplicationDocument[];
  verificationLogs: VerificationLog[];
  objections: Objection[];
  objectionResponses: ObjectionResponse[];
  banks: QuestionBank[];
  questions: ExamQuestion[];
  examSchedules: ExamSchedule[];
  examParticipants: ExamParticipant[];
  examResults: ExamResult[];
  healthTests: HealthTestResult[];
  interviewSchedules: InterviewSchedule[];
  interviewParticipants: InterviewParticipant[];
  interviewAssessments: InterviewAssessment[];
  selectionResults: SelectionResult[];
  announcements: Announcement[];
  notifications: Notification[];
  auditLogs: AuditLog[];
  settings: SystemSetting[];
}

export interface DemoUser extends UserAccount {
  password: string;
}

export const DEMO_PASSWORD = 'demo123';

const uuid = (() => {
  let i = 0;
  return () => `seed-${(++i).toString(36).padStart(4, '0')}`;
})();

function user(
  id: string,
  email: string,
  fullName: string,
  roles: string[],
  phone: string,
  applicant?: UserAccount['applicant'],
): DemoUser {
  return {
    id,
    email,
    fullName,
    phone,
    roles: roles as UserAccount['roles'],
    isActive: true,
    createdAt: '2026-11-18T03:00:00.000Z',
    lastLoginAt: '2026-12-09T02:30:00.000Z',
    password: DEMO_PASSWORD,
    applicant,
  };
}

function applicantData(over: Partial<NonNullable<UserAccount['applicant']>>): UserAccount['applicant'] {
  return {
    nik: '3578012345670000',
    placeOfBirth: 'Kabupaten Makmur Sejahtera',
    dateOfBirth: '1996-05-12',
    gender: 'L',
    religion: 'Islam',
    maritalStatus: 'Belum Menikah',
    address: 'Jl. Melati No. 12, Kel. Sukamaju',
    city: 'Kabupaten Makmur Sejahtera',
    province: 'Provinsi Nusantara Barat',
    education: 'S1',
    university: 'Universitas Kesehatan Nusantara',
    major: 'Kesehatan Masyarakat',
    graduationYear: 2020,
    gpa: 3.45,
    workExperienceYears: 2,
    currentEmployer: '',
    ...over,
  };
}

function doc(
  id: string,
  applicationId: string,
  applicantId: string,
  applicantName: string,
  typeId: string,
  typeName: string,
  status: ApplicationDocument['status'],
  notes?: string,
): ApplicationDocument {
  return {
    id,
    applicationId,
    applicantId,
    applicantName,
    typeId,
    typeName,
    objectKey: `demo/${applicationId}/${typeId.toLowerCase()}/${uuid()}.pdf`,
    fileName: `${typeName.replace(/\s+/g, '_')}_${applicantName.split(' ')[0]}.pdf`,
    mimeType: 'application/pdf',
    sizeBytes: 180_000 + typeName.length * 1_000,
    status,
    notes,
    uploadedAt: '2026-12-02T04:12:00.000Z',
    verifiedAt: status === 'uploaded' ? undefined : '2026-12-06T08:00:00.000Z',
    verifiedByName: status === 'uploaded' ? undefined : 'Rina Kartika',
  };
}

export function buildDemoDB(): DemoDB {
  /* ---------- Pengguna staf ---------- */
  const users: DemoUser[] = [
    user('u-admin', 'admin@sirek.demo', 'Andi Prasetyo', ['admin'], '081234567800'),
    user('u-verif1', 'verifikator@sirek.demo', 'Rina Kartika', ['verifier'], '081234567801'),
    user('u-verif2', 'verifikator2@sirek.demo', 'Bayu Nugroho', ['verifier'], '081234567802'),
    user('u-penguji', 'penguji@sirek.demo', 'Dewi Anggraini', ['examiner'], '081234567803'),
    user('u-wawancara', 'pewawancara@sirek.demo', 'Hendra Wijaya', ['interviewer'], '081234567804'),
    user('u-kapus', 'kepaladinas@sirek.demo', 'Dr. Siti Rahmawati, M.M.', ['head'], '081234567805'),
  ];

  /* ---------- Instansi ---------- */
  const institutions: Institution[] = [
    { id: 'ins-1', code: 'DIN-001', name: 'Dinas Kesehatan Kabupaten Makmur Sejahtera', type: 'Dinas', address: 'Jl. Pemerintahan No. 1', phone: '0293-555001', createdAt: '2026-11-01T00:00:00.000Z' },
    { id: 'ins-2', code: 'RSU-002', name: 'RSUD Harapan Sehat', type: 'Rumah Sakit', address: 'Jl. Kesehatan No. 25', phone: '0293-555002', createdAt: '2026-11-01T00:00:00.000Z' },
    { id: 'ins-3', code: 'PKM-003', name: 'Puskesmas Sukamaju', type: 'Puskesmas', address: 'Jl. Desa Sukamaju No. 8', phone: '0293-555003', createdAt: '2026-11-01T00:00:00.000Z' },
  ];

  /* ---------- Periode aktif ---------- */
  const periods: RecruitmentPeriod[] = [
    {
      id: 'per-1',
      name: 'Rekrutmen Tenaga Kesehatan Gelombang I Tahun 2026',
      startDate: '2026-11-20',
      endDate: '2026-12-28',
      objectionDeadline: '2027-01-05',
      status: 'active',
      createdAt: '2026-11-10T00:00:00.000Z',
    },
    {
      id: 'per-0',
      name: 'Rekrutmen Tenaga Kesehatan Gelombang II Tahun 2025',
      startDate: '2025-10-01',
      endDate: '2025-11-15',
      objectionDeadline: '2025-11-25',
      status: 'archived',
      createdAt: '2025-09-20T00:00:00.000Z',
    },
  ];

  const stages: SelectionStage[] = [
    { id: 'st-1', periodId: 'per-1', order: 1, code: 'verification', name: 'Verifikasi Berkas', enabled: true, weight: 0 },
    { id: 'st-2', periodId: 'per-1', order: 2, code: 'objection', name: 'Sanggah', enabled: true, weight: 0 },
    { id: 'st-3', periodId: 'per-1', order: 3, code: 'cbt', name: 'Computer Based Test (CBT)', enabled: true, weight: 50 },
    { id: 'st-4', periodId: 'per-1', order: 4, code: 'health', name: 'Tes Kesehatan', enabled: true, weight: 0 },
    { id: 'st-5', periodId: 'per-1', order: 5, code: 'interview', name: 'Wawancara', enabled: true, weight: 50 },
    { id: 'st-6', periodId: 'per-1', order: 6, code: 'recap', name: 'Rekapitulasi Hasil', enabled: true, weight: 0 },
    { id: 'st-7', periodId: 'per-1', order: 7, code: 'approval', name: 'Persetujuan Hasil', enabled: true, weight: 0 },
    { id: 'st-8', periodId: 'per-1', order: 8, code: 'published', name: 'Publikasi Hasil', enabled: true, weight: 0 },
  ];

  /* ---------- Lowongan ---------- */
  const mkVac = (
    id: string, code: string, title: string, institutionId: string, institutionName: string, institutionCode: string,
    assignmentType: Vacancy['assignmentType'], quota: number, requiresStr: boolean, requiresPkd: boolean,
    educationLevel: string, status: Vacancy['status'], openDate: string, closeDate: string, description: string,
  ): Vacancy => ({
    id, code, title, description, institutionId, institutionName, institutionCode,
    periodId: 'per-1', periodName: periods[0].name, assignmentType, quota, applicantCount: 0,
    requiresStr, requiresPkd, educationLevel, status, openDate, closeDate, createdAt: '2026-11-12T00:00:00.000Z',
  });

  const vacancies: Vacancy[] = [
    mkVac('vac-1', 'VAC-2026-01', 'Perawat Pelaksana', 'ins-2', 'RSUD Harapan Sehat', 'RSU-002', 'umum', 12, true, false, 'S1 Keperawatan / D4 Keperawatan', 'open', '2026-11-20', '2026-12-24', 'Melaksanakan pelayanan keperawatan dasar di unit rawat inap dan gawat darurat.'),
    mkVac('vac-2', 'VAC-2026-02', 'Dokter Gigi Penugasan Khusus Daerah', 'ins-1', 'Dinas Kesehatan Kabupaten Makmur Sejahtera', 'DIN-001', 'pkd', 3, true, true, 'S1 Kedokteran Gigi', 'open', '2026-11-20', '2026-12-30', 'Bertugas di wilayah kerja prioritas dengan komitmen penugasan minimal 3 tahun.'),
    mkVac('vac-3', 'VAC-2026-03', 'Perawat Puskesmas', 'ins-3', 'Puskesmas Sukamaju', 'PKM-003', 'umum', 8, true, false, 'S1 Keperawatan / D3 Keperawatan', 'open', '2026-11-20', '2026-12-20', 'Pelayanan keperawatan komunitas dan UKM.'),
    mkVac('vac-4', 'VAC-2026-04', 'Bidan Puskesmas', 'ins-3', 'Puskesmas Sukamaju', 'PKM-003', 'umum', 6, true, false, 'D3 Kebidanan / S1 Kebidanan', 'open', '2026-11-20', '2026-12-22', 'Pelayanan kesehatan reproduksi dan maternal.'),
    mkVac('vac-5', 'VAC-2026-05', 'Sanitarian', 'ins-1', 'Dinas Kesehatan Kabupaten Makmur Sejahtera', 'DIN-001', 'umum', 2, false, false, 'S1 Kesehatan Masyarakat', 'closed', '2026-11-20', '2026-12-01', 'Pengawasan sanitasi lingkungan.'),
    mkVac('vac-6', 'VAC-2026-06', 'Analis Kesehatan', 'ins-2', 'RSUD Harapan Sehat', 'RSU-002', 'umum', 2, false, false, 'D4 / S1 Analis Kesehatan', 'draft', '2026-12-15', '2027-01-10', 'Pemeriksaan laboratorium klinik.'),
  ];

  /* ---------- Tipe dokumen ---------- */
  const documentTypes: DocumentType[] = [
    { id: 'dt-ktp', code: 'KTP', name: 'KTP', required: true, maxSizeMb: 2, allowedMimes: ['image/jpeg', 'image/png', 'application/pdf'], description: 'Kartu Tanda Penduduk yang masih berlaku.' },
    { id: 'dt-ijazah', code: 'IJAZAH', name: 'Ijazah', required: true, maxSizeMb: 4, allowedMimes: ['application/pdf'], description: 'Ijazah pendidikan terakhir sesuai jenjang lowongan.' },
    { id: 'dt-transkrip', code: 'TRANSKRIP', name: 'Transkrip Nilai', required: true, maxSizeMb: 4, allowedMimes: ['application/pdf'], description: 'Transkrip nilai pendidikan terakhir.' },
    { id: 'dt-str', code: 'STR', name: 'STR (Surat Tanda Registrasi)', required: true, maxSizeMb: 2, allowedMimes: ['application/pdf', 'image/jpeg'], description: 'Wajib untuk lowongan profesi yang mensyaratkan STR.' },
    { id: 'dt-pkd', code: 'PKD', name: 'Sertifikat PKD', required: false, maxSizeMb: 2, allowedMimes: ['application/pdf'], description: 'Sertifikat Penugasan Khusus Daerah, wajib untuk lowongan berstatus PKD.' },
    { id: 'dt-pengalaman', code: 'PENGALAMAN', name: 'Surat Pengalaman Kerja', required: false, maxSizeMb: 2, allowedMimes: ['application/pdf'], description: 'Surat keterangan pengalaman kerja dari instansi sebelumnya.' },
    { id: 'dt-sertifikat', code: 'SERTIFIKAT', name: 'Sertifikat Kompetensi', required: false, maxSizeMb: 4, allowedMimes: ['application/pdf'], description: 'Sertifikat pelatihan/pendukung lainnya.' },
    { id: 'dt-sehat', code: 'SEHAT', name: 'Surat Keterangan Sehat', required: false, maxSizeMb: 2, allowedMimes: ['application/pdf'], description: 'Dokumen pendukung tahap tes kesehatan.' },
  ];

  /* ---------- Pelamar ---------- */
  const p = (n: number, name: string, email: string, gender: 'L' | 'P', edu: string, major: string, year: number, str?: string) =>
    user(
      `u-p${n}`, email, name, ['applicant'], `0812000000${String(n).padStart(2, '0')}`,
      applicantData({ gender, education: edu, major, graduationYear: year, strNumber: str, strExpiry: str ? '2028-06-30' : undefined }),
    );
  users.push(
    p(1, 'Ahmad Fauzi', 'ahmad.fauzi@sirek.demo', 'L', 'S1', 'Keperawatan', 2021, 'STR-N-2021-0091'),
    p(2, 'Bunga Sari', 'bunga.sari@sirek.demo', 'P', 'D4', 'Keperawatan', 2022, 'STR-N-2022-0144'),
    p(3, 'Citra Kirana', 'citra.kirana@sirek.demo', 'P', 'S1', 'Keperawatan', 2020, 'STR-N-2020-0331'),
    p(4, 'Dimas Saputra', 'dimas.saputra@sirek.demo', 'L', 'S1', 'Keperawatan', 2019, 'STR-N-2019-0502'),
    p(5, 'Endah Permata', 'endah.permata@sirek.demo', 'P', 'S1', 'Kedokteran Gigi', 2021, 'STR-D-2021-0118'),
    p(6, 'Fajar Ramadhan', 'fajar.ramadhan@sirek.demo', 'L', 'D3', 'Keperawatan', 2023, 'STR-N-2023-0077'),
    p(7, 'Gita Melati', 'gita.melati@sirek.demo', 'P', 'D3', 'Keperawatan', 2022, 'STR-N-2022-0210'),
    p(8, 'Hendra Kusuma', 'hendra.kusuma@sirek.demo', 'L', 'S1', 'Keperawatan', 2018, 'STR-N-2018-0655'),
    p(9, 'Indah Puspita', 'indah.puspita@sirek.demo', 'P', 'D3', 'Kebidanan', 2023, 'STR-B-2023-0192'),
    p(10, 'Joko Santoso', 'joko.santoso@sirek.demo', 'L', 'S1', 'Keperawatan', 2017, 'STR-N-2017-0823'),
    p(11, 'Kartika Ayu', 'kartika.ayu@sirek.demo', 'P', 'S1', 'Kebidanan', 2021, 'STR-B-2021-0140'),
    p(12, 'Lutfi Hakim', 'lutfi.hakim@sirek.demo', 'L', 'S1', 'Kesehatan Masyarakat', 2020),
    p(13, 'Maya Sari', 'maya.sari@sirek.demo', 'P', 'D3', 'Keperawatan', 2022, 'STR-N-2022-0301'),
    p(14, 'Nanda Pratama', 'nanda.pratama@sirek.demo', 'L', 'D4', 'Keperawatan', 2024, 'STR-N-2024-0056'),
  );

  /* ---------- Aplikasi ---------- */
  const mkApp = (
    n: number, userIndex: number, vac: Vacancy, stage: Application['stage'], stageStatus: Application['stageStatus'],
    overall: Application['overallStatus'], submittedAt: string,
    extra?: Partial<Application>,
  ): Application => {
    const u = users[userIndex];
    return {
      id: `app-${n}`,
      registrationNumber: `REG-2026-${String(n).padStart(4, '0')}`,
      applicantId: u.id,
      applicantName: u.fullName,
      applicantEmail: u.email,
      vacancyId: vac.id,
      vacancyCode: vac.code,
      vacancyTitle: vac.title,
      assignmentType: vac.assignmentType,
      institutionId: vac.institutionId,
      institutionName: vac.institutionName,
      institutionCode: vac.institutionCode,
      periodId: vac.periodId,
      periodName: vac.periodName,
      stage,
      stageStatus,
      overallStatus: overall,
      submittedAt,
      createdAt: submittedAt,
      ...extra,
    };
  };

  const applications: Application[] = [
    mkApp(1, 6, vacancies[0], 'verification', 'in_review', 'in_process', '2026-12-01T03:00:00.000Z'),
    mkApp(2, 7, vacancies[0], 'verification', 'fix_required', 'in_process', '2026-12-01T04:00:00.000Z'),
    mkApp(3, 8, vacancies[0], 'verification', 'passed', 'in_process', '2026-11-30T02:30:00.000Z'),
    mkApp(4, 9, vacancies[0], 'cbt', 'passed', 'in_process', '2026-11-28T02:00:00.000Z'),
    mkApp(5, 10, vacancies[1], 'verification', 'in_review', 'in_process', '2026-12-02T05:00:00.000Z'),
    mkApp(6, 11, vacancies[2], 'verification', 'failed', 'failed', '2026-11-29T01:30:00.000Z'),
    mkApp(7, 12, vacancies[2], 'health', 'passed', 'in_process', '2026-11-27T01:00:00.000Z'),
    mkApp(8, 13, vacancies[2], 'interview', 'passed', 'passed', '2026-11-26T01:00:00.000Z', { finalScore: 81 }),
    mkApp(9, 14, vacancies[3], 'verification', 'in_review', 'in_process', '2026-12-03T06:00:00.000Z'),
    mkApp(10, 15, vacancies[0], 'published', 'passed', 'published', '2026-11-25T00:30:00.000Z', { finalScore: 90, rank: 1, publishedAt: '2026-12-09T07:00:00.000Z' }),
    mkApp(11, 16, vacancies[3], 'interview', 'passed', 'passed', '2026-11-28T03:00:00.000Z', { finalScore: 77 }),
    mkApp(12, 17, vacancies[2], 'published', 'failed', 'published', '2026-11-26T02:00:00.000Z', { finalScore: 45, publishedAt: '2026-12-09T07:00:00.000Z' }),
    mkApp(13, 18, vacancies[3], 'health', 'passed', 'in_process', '2026-11-30T04:00:00.000Z'),
    mkApp(14, 19, vacancies[0], 'registration', 'in_review', 'in_process', '2026-12-05T07:30:00.000Z'),
  ];

  // Penugasan verifikator pada sebagian aplikasi
  applications[0].assignedVerifierId = 'u-verif1';
  applications[0].assignedVerifierName = 'Rina Kartika';
  applications[1].assignedVerifierId = 'u-verif1';
  applications[1].assignedVerifierName = 'Rina Kartika';
  applications[4].assignedVerifierId = 'u-verif2';
  applications[4].assignedVerifierName = 'Bayu Nugroho';
  applications[8].assignedVerifierId = 'u-verif2';
  applications[8].assignedVerifierName = 'Bayu Nugroho';

  /* ---------- Dokumen ---------- */
  const documents: ApplicationDocument[] = [];
  const push = (...d: ApplicationDocument[]) => documents.push(...d);
  push(
    doc('doc-1-1', 'app-1', 'u-p1', 'Ahmad Fauzi', 'dt-ktp', 'KTP', 'uploaded'),
    doc('doc-1-2', 'app-1', 'u-p1', 'Ahmad Fauzi', 'dt-ijazah', 'Ijazah', 'uploaded'),
    doc('doc-1-3', 'app-1', 'u-p1', 'Ahmad Fauzi', 'dt-transkrip', 'Transkrip Nilai', 'uploaded'),
    doc('doc-1-4', 'app-1', 'u-p1', 'Ahmad Fauzi', 'dt-str', 'STR (Surat Tanda Registrasi)', 'uploaded'),
    doc('doc-2-1', 'app-2', 'u-p2', 'Bunga Sari', 'dt-ktp', 'KTP', 'fix_required', 'Foto KTP tidak terbaca jelas, mohon unggah ulang dengan scan berwarna.'),
    doc('doc-2-2', 'app-2', 'u-p2', 'Bunga Sari', 'dt-ijazah', 'Ijazah', 'uploaded'),
    doc('doc-2-3', 'app-2', 'u-p2', 'Bunga Sari', 'dt-transkrip', 'Transkrip Nilai', 'uploaded'),
    doc('doc-2-4', 'app-2', 'u-p2', 'Bunga Sari', 'dt-str', 'STR (Surat Tanda Registrasi)', 'verified'),
    doc('doc-3-1', 'app-3', 'u-p3', 'Citra Kirana', 'dt-ktp', 'KTP', 'verified'),
    doc('doc-3-2', 'app-3', 'u-p3', 'Citra Kirana', 'dt-ijazah', 'Ijazah', 'verified'),
    doc('doc-3-3', 'app-3', 'u-p3', 'Citra Kirana', 'dt-transkrip', 'Transkrip Nilai', 'verified'),
    doc('doc-3-4', 'app-3', 'u-p3', 'Citra Kirana', 'dt-str', 'STR (Surat Tanda Registrasi)', 'verified'),
    doc('doc-4-1', 'app-4', 'u-p4', 'Dimas Saputra', 'dt-ktp', 'KTP', 'verified'),
    doc('doc-4-2', 'app-4', 'u-p4', 'Dimas Saputra', 'dt-ijazah', 'Ijazah', 'verified'),
    doc('doc-4-3', 'app-4', 'u-p4', 'Dimas Saputra', 'dt-transkrip', 'Transkrip Nilai', 'verified'),
    doc('doc-4-4', 'app-4', 'u-p4', 'Dimas Saputra', 'dt-str', 'STR (Surat Tanda Registrasi)', 'verified'),
    doc('doc-5-1', 'app-5', 'u-p5', 'Endah Permata', 'dt-ktp', 'KTP', 'uploaded'),
    doc('doc-5-2', 'app-5', 'u-p5', 'Endah Permata', 'dt-ijazah', 'Ijazah', 'uploaded'),
    doc('doc-5-3', 'app-5', 'u-p5', 'Endah Permata', 'dt-str', 'STR (Surat Tanda Registrasi)', 'uploaded'),
    doc('doc-5-4', 'app-5', 'u-p5', 'Endah Permata', 'dt-pkd', 'Sertifikat PKD', 'uploaded'),
    doc('doc-6-1', 'app-6', 'u-p6', 'Fajar Ramadhan', 'dt-ktp', 'KTP', 'verified'),
    doc('doc-6-2', 'app-6', 'u-p6', 'Fajar Ramadhan', 'dt-ijazah', 'Ijazah', 'rejected', 'Nama pada ijazah tidak sesuai dengan identitas, mohon lampirkan surat keterangan.'),
    doc('doc-6-3', 'app-6', 'u-p6', 'Fajar Ramadhan', 'dt-transkrip', 'Transkrip Nilai', 'verified'),
    doc('doc-6-4', 'app-6', 'u-p6', 'Fajar Ramadhan', 'dt-str', 'STR (Surat Tanda Registrasi)', 'verified'),
    doc('doc-7-1', 'app-7', 'u-p7', 'Gita Melati', 'dt-ktp', 'KTP', 'verified'),
    doc('doc-7-2', 'app-7', 'u-p7', 'Gita Melati', 'dt-ijazah', 'Ijazah', 'verified'),
    doc('doc-7-3', 'app-7', 'u-p7', 'Gita Melati', 'dt-transkrip', 'Transkrip Nilai', 'verified'),
    doc('doc-7-4', 'app-7', 'u-p7', 'Gita Melati', 'dt-str', 'STR (Surat Tanda Registrasi)', 'verified'),
    doc('doc-8-1', 'app-8', 'u-p8', 'Hendra Kusuma', 'dt-ktp', 'KTP', 'verified'),
    doc('doc-8-2', 'app-8', 'u-p8', 'Hendra Kusuma', 'dt-ijazah', 'Ijazah', 'verified'),
    doc('doc-8-3', 'app-8', 'u-p8', 'Hendra Kusuma', 'dt-transkrip', 'Transkrip Nilai', 'verified'),
    doc('doc-8-4', 'app-8', 'u-p8', 'Hendra Kusuma', 'dt-str', 'STR (Surat Tanda Registrasi)', 'verified'),
    doc('doc-8-5', 'app-8', 'u-p8', 'Hendra Kusuma', 'dt-pengalaman', 'Surat Pengalaman Kerja', 'verified'),
    doc('doc-9-1', 'app-9', 'u-p9', 'Indah Puspita', 'dt-ktp', 'KTP', 'verified'),
    doc('doc-9-2', 'app-9', 'u-p9', 'Indah Puspita', 'dt-ijazah', 'Ijazah', 'verified'),
    doc('doc-9-3', 'app-9', 'u-p9', 'Indah Puspita', 'dt-transkrip', 'Transkrip Nilai', 'fix_required', 'Halaman belakang transkrip belum diunggah.'),
    doc('doc-9-4', 'app-9', 'u-p9', 'Indah Puspita', 'dt-str', 'STR (Surat Tanda Registrasi)', 'verified'),
    doc('doc-10-1', 'app-10', 'u-p10', 'Joko Santoso', 'dt-ktp', 'KTP', 'verified'),
    doc('doc-10-2', 'app-10', 'u-p10', 'Joko Santoso', 'dt-ijazah', 'Ijazah', 'verified'),
    doc('doc-10-3', 'app-10', 'u-p10', 'Joko Santoso', 'dt-transkrip', 'Transkrip Nilai', 'verified'),
    doc('doc-10-4', 'app-10', 'u-p10', 'Joko Santoso', 'dt-str', 'STR (Surat Tanda Registrasi)', 'verified'),
    doc('doc-11-1', 'app-11', 'u-p11', 'Kartika Ayu', 'dt-ktp', 'KTP', 'verified'),
    doc('doc-11-2', 'app-11', 'u-p11', 'Kartika Ayu', 'dt-ijazah', 'Ijazah', 'verified'),
    doc('doc-11-3', 'app-11', 'u-p11', 'Kartika Ayu', 'dt-transkrip', 'Transkrip Nilai', 'verified'),
    doc('doc-11-4', 'app-11', 'u-p11', 'Kartika Ayu', 'dt-str', 'STR (Surat Tanda Registrasi)', 'verified'),
    doc('doc-12-1', 'app-12', 'u-p12', 'Lutfi Hakim', 'dt-ktp', 'KTP', 'verified'),
    doc('doc-12-2', 'app-12', 'u-p12', 'Lutfi Hakim', 'dt-ijazah', 'Ijazah', 'verified'),
    doc('doc-12-3', 'app-12', 'u-p12', 'Lutfi Hakim', 'dt-transkrip', 'Transkrip Nilai', 'verified'),
    doc('doc-13-1', 'app-13', 'u-p13', 'Maya Sari', 'dt-ktp', 'KTP', 'verified'),
    doc('doc-13-2', 'app-13', 'u-p13', 'Maya Sari', 'dt-ijazah', 'Ijazah', 'verified'),
    doc('doc-13-3', 'app-13', 'u-p13', 'Maya Sari', 'dt-transkrip', 'Transkrip Nilai', 'verified'),
    doc('doc-13-4', 'app-13', 'u-p13', 'Maya Sari', 'dt-str', 'STR (Surat Tanda Registrasi)', 'verified'),
    doc('doc-14-1', 'app-14', 'u-p14', 'Nanda Pratama', 'dt-ktp', 'KTP', 'uploaded'),
  );

  /* ---------- Riwayat verifikasi ---------- */
  const mkVer = (id: string, docId: string, docName: string, appId: string, applicant: string, action: VerificationLog['action'], notes: string, at: string): VerificationLog => ({
    id, documentId: docId, documentTypeName: docName, applicationId: appId, applicantName: applicant,
    verifierId: 'u-verif1', verifierName: 'Rina Kartika', action, notes, createdAt: at,
  });
  const verificationLogs: VerificationLog[] = [
    mkVer('vl-1', 'doc-2-1', 'KTP', 'app-2', 'Bunga Sari', 'fix_required', 'Foto KTP tidak terbaca jelas.', '2026-12-06T08:00:00.000Z'),
    mkVer('vl-2', 'doc-6-2', 'Ijazah', 'app-6', 'Fajar Ramadhan', 'rejected', 'Nama pada ijazah tidak sesuai dengan identitas.', '2026-12-06T09:15:00.000Z'),
    mkVer('vl-3', 'doc-9-3', 'Transkrip Nilai', 'app-9', 'Indah Puspita', 'fix_required', 'Halaman belakang transkrip belum diunggah.', '2026-12-07T02:40:00.000Z'),
    mkVer('vl-4', 'doc-3-1', 'KTP', 'app-3', 'Citra Kirana', 'verified', 'Dokumen lengkap dan sesuai.', '2026-12-05T08:30:00.000Z'),
    mkVer('vl-5', 'doc-3-2', 'Ijazah', 'app-3', 'Citra Kirana', 'verified', 'Dokumen sesuai.', '2026-12-05T08:31:00.000Z'),
    mkVer('vl-6', 'doc-3-3', 'Transkrip Nilai', 'app-3', 'Citra Kirana', 'verified', 'Dokumen sesuai.', '2026-12-05T08:32:00.000Z'),
    mkVer('vl-7', 'doc-3-4', 'STR (Surat Tanda Registrasi)', 'app-3', 'Citra Kirana', 'verified', 'STR aktif.', '2026-12-05T08:33:00.000Z'),
  ];

  /* ---------- Sanggah ---------- */
  const objections: Objection[] = [
    {
      id: 'obj-1', applicationId: 'app-9', applicantId: 'u-p9', applicantName: 'Indah Puspita', periodId: 'per-1', stage: 'verification',
      subject: 'Koreksi status dokumen transkrip', message: 'Saya telah mengunggah transkrip lengkap termasuk halaman belakang. Mohon dilakukan pemeriksaan ulang.',
      status: 'submitted', createdAt: '2026-12-08T03:00:00.000Z',
    },
    {
      id: 'obj-2', applicationId: 'app-6', applicantId: 'u-p6', applicantName: 'Fajar Ramadhan', periodId: 'per-1', stage: 'verification',
      subject: 'Sanggahan hasil verifikasi ijazah', message: 'Perbedaan nama disebabkan perubahan legalisir. Saya melampirkan surat keterangan dari kampus.',
      status: 'accepted', createdAt: '2026-12-06T06:00:00.000Z', respondedAt: '2026-12-07T04:00:00.000Z', assignedToName: 'Rina Kartika',
    },
  ];
  const objectionResponses: ObjectionResponse[] = [
    {
      id: 'obr-1', objectionId: 'obj-2', responderId: 'u-verif1', responderName: 'Rina Kartika',
      message: 'Sanggahan diterima. Silakan unggah ulang ijazah beserta surat keterangan dari kampus pada menu Dokumen Saya.',
      createdAt: '2026-12-07T04:00:00.000Z',
    },
  ];

  /* ---------- Bank soal ---------- */
  const banks: QuestionBank[] = [
    { id: 'bank-1', name: 'Tes Kompetensi Dasar Kesehatan', subject: 'Kompetensi Dasar', description: 'Soal umum kompetensi tenaga kesehatan.', status: 'active', questionCount: 8, createdByName: 'Dewi Anggraini', createdAt: '2026-11-25T00:00:00.000Z' },
    { id: 'bank-2', name: 'Tes Kompetensi Dokter Gigi', subject: 'Kedokteran Gigi', description: 'Soal kompetensi dokter gigi PKD.', status: 'active', questionCount: 4, createdByName: 'Dewi Anggraini', createdAt: '2026-11-26T00:00:00.000Z' },
  ];

  const q = (id: string, bankId: string, text: string, options: string[], answerKey: string, difficulty: ExamQuestion['difficulty']): ExamQuestion => ({
    id, bankId, type: 'multiple_choice', text, options, answerKey, score: 10, difficulty, createdAt: '2026-11-25T00:00:00.000Z',
  });
  const questions: ExamQuestion[] = [
    q('q-1', 'bank-1', 'Proses penyuluhan kesehatan yang efektif di tingkat komunitas sebaiknya dimulai dengan...', ['Menyusun materi sesuai kebutuhan masyarakat', 'Mengundang pejabat setempat', 'Membagikan brosur sebanyak mungkin', 'Menayangkan video promosi'], 'Menyusun materi sesuai kebutuhan masyarakat', 'easy'),
    q('q-2', 'bank-1', 'Tanda vital normal orang dewasa adalah...', ['Tekanan darah 120/80 mmHg, nadi 60-100 kali/menit', 'Tekanan darah 140/90 mmHg, nadi 120 kali/menit', 'Tekanan darah 90/60 mmHg, nadi 40 kali/menit', 'Tekanan darah 160/100 mmHg, nadi 50 kali/menit'], 'Tekanan darah 120/80 mmHg, nadi 60-100 kali/menit', 'easy'),
    q('q-3', 'bank-1', 'Sampel darah untuk pemeriksaan hemoglobin menggunakan antikoagulan...', ['EDTA', 'Sitrat', 'Heparin', 'Oksalat'], 'EDTA', 'medium'),
    q('q-4', 'bank-1', 'Program imunisasi dasar lengkap pada bayi mencakup..., kecuali', ['Hepatitis B', 'BCG', 'Campak', 'Influenza'], 'Influenza', 'easy'),
    q('q-5', 'bank-1', 'Laporan data rawat inap harian di rumah sakit diinput melalui...', ['Rekam medis elektronik', 'Buku catatan manual', 'Laporan telepon', 'Papan pengumuman'], 'Rekam medis elektronik', 'easy'),
    q('q-6', 'bank-1', 'Prinsip 5R dalam pengelolaan limbah fasyankes meliputi reduce, reuse, recycle, replant, dan...', ['Refuse', 'Repair', 'Replace', 'Return'], 'Refuse', 'hard'),
    q('q-7', 'bank-1', 'Waktu tertunda (delay time) pada penanganan kasus gawat darurat idealnya kurang dari...', ['5 menit', '10 menit', '15 menit', '30 menit'], '5 menit', 'medium'),
    q('q-8', 'bank-1', 'Evaluasi keberhasilan program promosi kesehatan diukur melalui indikator..., kecuali', ['Perubahan perilaku', 'Cakupan layanan', 'Jumlah undangan yang dicetak', 'Tingkat pengetahuan'], 'Jumlah undangan yang dicetak', 'medium'),
    q('q-9', 'bank-2', 'Kondisi predisposisi karies gigi yang paling berpengaruh adalah...', ['Plak bakteri dan konsumsi gula', 'Warna enamel', 'Ukuran rahang', 'Jumlah kelenjar liur'], 'Plak bakteri dan konsumsi gula', 'easy'),
    q('q-10', 'bank-2', 'Metode pembersihan plak yang direkomendasikan adalah...', ['Menyikat gigi dengan metode Bass', 'Menyikat gigi arah horizontal', 'Menggunakan sabut kelapa', 'Berkumur air hangat saja'], 'Menyikat gigi dengan metode Bass', 'easy'),
    q('q-11', 'bank-2', 'Fluoridasi air minum bertujuan untuk...', ['Mencegah karies gigi', 'Memutihkan gigi', 'Mengatasi mulut kering', 'Mengobati sariawan'], 'Mencegah karies gigi', 'easy'),
    q('q-12', 'bank-2', 'Indikasi pencabutan gigi dilakukan bila...', ['Gigi tidak dapat dipertahankan dengan perawatan', 'Gigi berlubang kecil', 'Gigi sensitif dingin', 'Gigi bernoda'], 'Gigi tidak dapat dipertahankan dengan perawatan', 'medium'),
  ];

  /* ---------- Jadwal CBT ---------- */
  const mkExam = (id: string, name: string, bankId: string, bankName: string, vac: Vacancy, startAt: string, endAt: string, dur: number, location: string, quota: number, status: ExamSchedule['status']): ExamSchedule => ({
    id, name, periodId: 'per-1', periodName: periods[0].name, bankId, bankName,
    vacancyId: vac.id, vacancyTitle: vac.title, startAt, endAt, durationMinutes: dur, location, quota,
    participantCount: 0, status, createdAt: '2026-12-04T00:00:00.000Z',
  });
  const examSchedules: ExamSchedule[] = [
    mkExam('ex-1', 'CBT Perawat - RSUD Harapan Sehat', 'bank-1', 'Tes Kompetensi Dasar Kesehatan', vacancies[0], '2026-12-16T01:00:00.000Z', '2026-12-16T04:00:00.000Z', 120, 'Laboratorium Komputer RSUD Harapan Sehat', 40, 'scheduled'),
    mkExam('ex-2', 'CBT Puskesmas - Gelombang I', 'bank-1', 'Tes Kompetensi Dasar Kesehatan', vacancies[2], '2026-12-17T01:00:00.000Z', '2026-12-17T04:00:00.000Z', 120, 'Lab Komputer SMK Negeri 1', 30, 'scheduled'),
    mkExam('ex-3', 'CBT Bidan - Puskesmas Sukamaju', 'bank-1', 'Tes Kompetensi Dasar Kesehatan', vacancies[3], '2026-12-18T01:00:00.000Z', '2026-12-18T04:00:00.000Z', 120, 'Lab Komputer SMK Negeri 1', 20, 'scheduled'),
    mkExam('ex-4', 'CBT Dokter Gigi PKD', 'bank-2', 'Tes Kompetensi Dokter Gigi', vacancies[1], '2026-12-19T01:00:00.000Z', '2026-12-19T04:00:00.000Z', 120, 'Ruang Serbaguna Dinas Kesehatan', 10, 'scheduled'),
  ];

  const ep = (id: string, scheduleId: string, app: Application, seat: string, status: ExamParticipant['status'], score?: number): ExamParticipant => ({
    id, scheduleId, applicationId: app.id, applicantName: app.applicantName, registrationNumber: app.registrationNumber,
    seatNumber: seat, status, score,
  });
  const examParticipants: ExamParticipant[] = [
    ep('exp-1', 'ex-1', applications[2], 'A-01', 'invited'),
    ep('exp-2', 'ex-1', applications[3], 'A-02', 'completed', 78),
    ep('exp-3', 'ex-1', applications[9], 'A-03', 'completed', 92),
    ep('exp-4', 'ex-2', applications[6], 'B-01', 'completed', 84),
    ep('exp-5', 'ex-2', applications[7], 'B-02', 'completed', 80),
    ep('exp-6', 'ex-3', applications[10], 'C-01', 'completed', 76),
    ep('exp-7', 'ex-4', applications[4], 'D-01', 'invited'),
    ep('exp-8', 'ex-3', applications[12], 'C-02', 'completed', 71),
    ep('exp-9', 'ex-2', applications[11], 'B-03', 'completed', 45),
  ];
  const examResults: ExamResult[] = [
    { id: 'er-1', participantId: 'exp-2', applicationId: 'app-4', applicantName: 'Dimas Saputra', scheduleName: 'CBT Perawat - RSUD Harapan Sehat', totalScore: 78, maxScore: 100, passed: true, published: false, createdAt: '2026-12-10T00:00:00.000Z' },
    { id: 'er-2', participantId: 'exp-3', applicationId: 'app-10', applicantName: 'Joko Santoso', scheduleName: 'CBT Perawat - RSUD Harapan Sehat', totalScore: 92, maxScore: 100, passed: true, published: true, createdAt: '2026-12-08T00:00:00.000Z' },
    { id: 'er-3', participantId: 'exp-4', applicationId: 'app-7', applicantName: 'Gita Melati', scheduleName: 'CBT Puskesmas - Gelombang I', totalScore: 84, maxScore: 100, passed: true, published: false, createdAt: '2026-12-10T00:00:00.000Z' },
    { id: 'er-4', participantId: 'exp-5', applicationId: 'app-8', applicantName: 'Hendra Kusuma', scheduleName: 'CBT Puskesmas - Gelombang I', totalScore: 80, maxScore: 100, passed: true, published: false, createdAt: '2026-12-10T00:00:00.000Z' },
    { id: 'er-5', participantId: 'exp-6', applicationId: 'app-11', applicantName: 'Kartika Ayu', scheduleName: 'CBT Bidan - Puskesmas Sukamaju', totalScore: 76, maxScore: 100, passed: true, published: false, createdAt: '2026-12-10T00:00:00.000Z' },
    { id: 'er-6', participantId: 'exp-8', applicationId: 'app-13', applicantName: 'Maya Sari', scheduleName: 'CBT Bidan - Puskesmas Sukamaju', totalScore: 71, maxScore: 100, passed: true, published: false, createdAt: '2026-12-10T00:00:00.000Z' },
    { id: 'er-7', participantId: 'exp-9', applicationId: 'app-12', applicantName: 'Lutfi Hakim', scheduleName: 'CBT Puskesmas - Gelombang I', totalScore: 45, maxScore: 100, passed: false, published: true, createdAt: '2026-12-08T00:00:00.000Z' },
  ];

  /* ---------- Tes kesehatan ---------- */
  const healthTests: HealthTestResult[] = [
    { id: 'ht-1', applicationId: 'app-7', applicantName: 'Gita Melati', examinerName: 'Dewi Anggraini', scheduledAt: '2026-12-08T02:00:00.000Z', heightCm: 160, weightKg: 55, bloodPressure: '110/70', vision: 'Normal', conclusion: 'fit', passed: true, notes: '', createdAt: '2026-12-08T05:00:00.000Z' },
    { id: 'ht-2', applicationId: 'app-8', applicantName: 'Hendra Kusuma', examinerName: 'Dewi Anggraini', scheduledAt: '2026-12-08T04:00:00.000Z', heightCm: 172, weightKg: 68, bloodPressure: '120/80', vision: 'Normal', conclusion: 'fit', passed: true, notes: '', createdAt: '2026-12-08T06:00:00.000Z' },
    { id: 'ht-3', applicationId: 'app-13', applicantName: 'Maya Sari', examinerName: 'Dewi Anggraini', scheduledAt: '2026-12-09T02:00:00.000Z', heightCm: 158, weightKg: 62, bloodPressure: '130/85', vision: 'Normal', conclusion: 'fit_with_notes', passed: true, notes: 'Tekanan darah cenderung tinggi, disarankan kontrol ulang.', createdAt: '2026-12-09T05:00:00.000Z' },
    { id: 'ht-4', applicationId: 'app-11', applicantName: 'Kartika Ayu', examinerName: 'Dewi Anggraini', scheduledAt: '2026-12-09T04:00:00.000Z', heightCm: 163, weightKg: 58, bloodPressure: '115/75', vision: 'Normal', conclusion: 'fit', passed: true, notes: '', createdAt: '2026-12-09T06:00:00.000Z' },
  ];

  /* ---------- Wawancara ---------- */
  const interviewSchedules: InterviewSchedule[] = [
    { id: 'iv-1', name: 'Wawancara Gelombang I', periodId: 'per-1', periodName: periods[0].name, startAt: '2026-12-19T02:00:00.000Z', endAt: '2026-12-19T08:00:00.000Z', location: 'Ruang Rapat Dinas Kesehatan', panelMembers: ['Dewi Anggraini', 'Hendra Wijaya'], participantCount: 5, status: 'scheduled', createdAt: '2026-12-08T00:00:00.000Z' },
  ];
  const ip = (id: string, scheduleId: string, app: Application, slot: string, status: InterviewParticipant['status']): InterviewParticipant => ({
    id, scheduleId, applicationId: app.id, applicantName: app.applicantName, registrationNumber: app.registrationNumber,
    slotStart: slot, status,
  });
  const interviewParticipants: InterviewParticipant[] = [
    ip('ivp-1', 'iv-1', applications[7], '2026-12-19T02:00:00.000Z', 'done'),
    ip('ivp-2', 'iv-1', applications[10], '2026-12-19T03:00:00.000Z', 'done'),
    ip('ivp-3', 'iv-1', applications[6], '2026-12-19T04:00:00.000Z', 'waiting'),
    ip('ivp-4', 'iv-1', applications[12], '2026-12-19T05:00:00.000Z', 'waiting'),
    ip('ivp-5', 'iv-1', applications[9], '2026-12-19T06:00:00.000Z', 'done'),
  ];
  const interviewAssessments: InterviewAssessment[] = [
    {
      id: 'ia-1', scheduleId: 'iv-1', applicationId: 'app-8', applicantName: 'Hendra Kusuma',
      interviewerId: 'u-wawancara', interviewerName: 'Hendra Wijaya',
      scores: { communication: 16, motivation: 17, knowledge: 15, ethics: 18, appearance: 16 },
      totalScore: 82, notes: 'Komunikasi baik, pengalaman kerja relevan.', recommendation: 'strongly_recommended', createdAt: '2026-12-10T01:00:00.000Z',
    },
    {
      id: 'ia-2', scheduleId: 'iv-1', applicationId: 'app-11', applicantName: 'Kartika Ayu',
      interviewerId: 'u-wawancara', interviewerName: 'Hendra Wijaya',
      scores: { communication: 15, motivation: 16, knowledge: 15, ethics: 16, appearance: 16 },
      totalScore: 78, notes: 'Motivasi tinggi, perlu penguatan pengetahuan teknik.', recommendation: 'recommended', createdAt: '2026-12-10T02:00:00.000Z',
    },
    {
      id: 'ia-3', scheduleId: 'iv-1', applicationId: 'app-10', applicantName: 'Joko Santoso',
      interviewerId: 'u-wawancara', interviewerName: 'Hendra Wijaya',
      scores: { communication: 18, motivation: 18, knowledge: 17, ethics: 18, appearance: 17 },
      totalScore: 88, notes: 'Sangat komunikatif, pengalaman ICU 5 tahun.', recommendation: 'strongly_recommended', createdAt: '2026-12-08T01:00:00.000Z',
    },
  ];

  /* ---------- Hasil seleksi ---------- */
  const mkSr = (id: string, app: Application, stage: SelectionResult['stage'], score: number, passed: boolean, publishedAt?: string, rank?: number): SelectionResult => ({
    id, applicationId: app.id, applicantName: app.applicantName, registrationNumber: app.registrationNumber,
    stage, score, rank, passed, publishedAt, createdAt: '2026-12-08T00:00:00.000Z',
  });
  const selectionResults: SelectionResult[] = [
    { id: 'sr-1', applicationId: 'app-10', applicantName: 'Joko Santoso', registrationNumber: 'REG-2026-0010', stage: 'published', score: 90, rank: 1, passed: true, approvedByName: 'Dr. Siti Rahmawati, M.M.', publishedAt: '2026-12-09T07:00:00.000Z', createdAt: '2026-12-08T00:00:00.000Z' },
    { id: 'sr-2', applicationId: 'app-12', applicantName: 'Lutfi Hakim', registrationNumber: 'REG-2026-0012', stage: 'published', score: 45, passed: false, approvedByName: 'Dr. Siti Rahmawati, M.M.', publishedAt: '2026-12-09T07:00:00.000Z', createdAt: '2026-12-08T00:00:00.000Z' },
    mkSr('sr-3', applications[3], 'cbt', 78, true),
    mkSr('sr-4', applications[6], 'cbt', 84, true),
    mkSr('sr-5', applications[6], 'health', 0, true),
    mkSr('sr-6', applications[7], 'cbt', 80, true),
    mkSr('sr-7', applications[7], 'health', 0, true),
    mkSr('sr-8', applications[7], 'interview', 82, true),
    mkSr('sr-9', applications[10], 'cbt', 76, true),
    mkSr('sr-10', applications[10], 'health', 0, true),
    mkSr('sr-11', applications[10], 'interview', 78, true),
    mkSr('sr-12', applications[12], 'cbt', 71, true),
    mkSr('sr-13', applications[12], 'health', 0, true),
    mkSr('sr-14', applications[9], 'cbt', 92, true, '2026-12-09T07:00:00.000Z'),
    mkSr('sr-15', applications[9], 'health', 0, true, '2026-12-09T07:00:00.000Z'),
    mkSr('sr-16', applications[9], 'interview', 88, true, '2026-12-09T07:00:00.000Z'),
    mkSr('sr-17', applications[11], 'cbt', 45, false, '2026-12-09T07:00:00.000Z'),
  ];

  /* ---------- Pengumuman ---------- */
  const announcements: Announcement[] = [
    { id: 'an-1', title: 'Pembukaan Rekrutmen Tenaga Kesehatan Gelombang I 2026', body: 'Pendaftaran dibuka mulai 20 November 2026 hingga 28 Desember 2026 melalui platform SIREK. Pastikan seluruh dokumen persyaratan diunggah sebelum masa pendaftaran berakhir.', audience: ['applicant'], status: 'published', publishedAt: '2026-11-20T00:00:00.000Z', createdByName: 'Andi Prasetyo', createdAt: '2026-11-20T00:00:00.000Z' },
    { id: 'an-2', title: 'Jadwal CBT Gelombang I Telah Ditetapkan', body: 'Peserta yang dinyatakan lolos verifikasi administrasi dapat melihat jadwal CBT pada menu Jadwal & Hasil CBT. Diharapkan hadir 30 menit sebelum pelaksanaan dengan membawa kartu identitas.', audience: ['applicant'], status: 'published', publishedAt: '2026-12-05T00:00:00.000Z', createdByName: 'Andi Prasetyo', createdAt: '2026-12-05T00:00:00.000Z' },
  ];

  /* ---------- Notifikasi ---------- */
  const notif = (id: string, userId: string, title: string, body: string, link: string, read: boolean, at: string): Notification => ({
    id, userId, title, body, link, read, createdAt: at,
  });
  const notifications: Notification[] = [
    notif('n-1', 'u-p1', 'Pendaftaran diterima', 'Pendaftaran Anda pada lowongan Perawat Pelaksana telah diterima dan menunggu verifikasi berkas.', '/app/verification', false, '2026-12-01T03:01:00.000Z'),
    notif('n-2', 'u-p2', 'Dokumen perlu diperbaiki', 'Dokumen KTP perlu diunggah ulang: foto tidak terbaca jelas.', '/app/documents', false, '2026-12-06T08:01:00.000Z'),
    notif('n-3', 'u-p3', 'Verifikasi berkas selesai', 'Seluruh dokumen Anda telah terverifikasi. Pantau jadwal CBT pada menu terkait.', '/app/cbt', false, '2026-12-05T08:35:00.000Z'),
    notif('n-4', 'u-p3', 'Undangan CBT', 'Anda diundang mengikuti CBT Perawat - RSUD Harapan Sehat pada 16 Desember 2026.', '/app/cbt', false, '2026-12-06T01:00:00.000Z'),
    notif('n-5', 'u-p6', 'Dokumen ditolak', 'Dokumen Ijazah ditolak: nama pada ijazah tidak sesuai dengan identitas.', '/app/verification', true, '2026-12-06T09:16:00.000Z'),
    notif('n-6', 'u-p6', 'Sanggahan diterima', 'Sanggahan Anda diterima. Silakan unggah ulang ijazah beserta surat keterangan.', '/app/documents', false, '2026-12-07T04:01:00.000Z'),
    notif('n-7', 'u-p10', 'Hasil seleksi dipublikasikan', 'Selamat! Anda dinyatakan LULUS pada lowongan Perawat Pelaksana dengan peringkat 1.', '/app/result', false, '2026-12-09T07:01:00.000Z'),
    notif('n-8', 'u-p12', 'Hasil seleksi dipublikasikan', 'Mohon maaf, Anda dinyatakan TIDAK LULUS pada lowongan Sanitarian. Terima kasih atas partisipasi Anda.', '/app/result', false, '2026-12-09T07:01:00.000Z'),
    notif('n-9', 'u-p7', 'Undangan wawancara', 'Anda diundang mengikuti wawancara pada 19 Desember 2026 di Ruang Rapat Dinas Kesehatan.', '/app/interview', false, '2026-12-08T01:00:00.000Z'),
    notif('n-10', 'u-verif1', 'Tugas verifikasi baru', 'Terdapat 4 berkas pelamar baru yang menunggu verifikasi.', '/verify/dashboard', false, '2026-12-07T01:00:00.000Z'),
    notif('n-11', 'u-verif1', 'Sanggah baru', 'Sanggahan baru dari Indah Puspita menunggu penanganan.', '/verify/objections', false, '2026-12-08T03:05:00.000Z'),
    notif('n-12', 'u-penguji', 'Peserta CBT siap', '5 peserta telah ditetapkan untuk CBT Puskesmas - Gelombang I.', '/exam/schedules', true, '2026-12-07T02:00:00.000Z'),
    notif('n-13', 'u-wawancara', 'Jadwal wawancara', 'Anda ditetapkan sebagai panel wawancara Gelombang I dengan 4 peserta.', '/interview/schedules', false, '2026-12-08T02:00:00.000Z'),
    notif('n-14', 'u-kapus', 'Hasil siap disetujui', 'Terdapat 2 hasil seleksi menunggu persetujuan Anda.', '/head/approval', false, '2026-12-10T01:30:00.000Z'),
    notif('n-15', 'u-admin', 'Aktivitas sistem', '2 dokumen baru diunggah hari ini. Monitor melalui menu Monitor Dokumen.', '/admin/documents', false, '2026-12-09T02:00:00.000Z'),
  ];

  /* ---------- Audit log ---------- */
  const al = (id: string, actorId: string, actorName: string, actorRole: string, action: string, entity: string, entityId: string, summary: string, at: string): AuditLog => ({
    id, actorId, actorName, actorRole, action, entity, entityId, summary, ip: 'demo', createdAt: at,
  });
  const auditLogs: AuditLog[] = [
    al('al-1', 'u-admin', 'Andi Prasetyo', 'Super Admin', 'login', 'auth', 'u-admin', 'Masuk ke sistem', '2026-12-09T01:00:00.000Z'),
    al('al-2', 'u-admin', 'Andi Prasetyo', 'Super Admin', 'create', 'vacancy', 'vac-6', 'Membuat lowongan Analis Kesehatan', '2026-12-09T01:20:00.000Z'),
    al('al-3', 'u-p14', 'Nanda Pratama', 'Pelamar', 'create', 'application', 'app-14', 'Mendaftar lowongan Perawat Pelaksana', '2026-12-05T07:30:00.000Z'),
    al('al-4', 'u-p14', 'Nanda Pratama', 'Pelamar', 'upload', 'document', 'doc-14-1', 'Mengunggah dokumen KTP', '2026-12-05T07:35:00.000Z'),
    al('al-5', 'u-p1', 'Ahmad Fauzi', 'Pelamar', 'upload', 'document', 'doc-1-1', 'Mengunggah dokumen KTP', '2026-12-01T03:10:00.000Z'),
    al('al-6', 'u-p1', 'Ahmad Fauzi', 'Pelamar', 'upload', 'document', 'doc-1-2', 'Mengunggah dokumen Ijazah', '2026-12-01T03:12:00.000Z'),
    al('al-7', 'u-verif1', 'Rina Kartika', 'Verifikator', 'login', 'auth', 'u-verif1', 'Masuk ke sistem', '2026-12-05T08:00:00.000Z'),
    al('al-8', 'u-verif1', 'Rina Kartika', 'Verifikator', 'verify', 'document', 'doc-3-1', 'Menyetujui dokumen KTP (Citra Kirana)', '2026-12-05T08:30:00.000Z'),
    al('al-9', 'u-verif1', 'Rina Kartika', 'Verifikator', 'verify', 'document', 'doc-2-1', 'Meminta perbaikan dokumen KTP (Bunga Sari)', '2026-12-06T08:00:00.000Z'),
    al('al-10', 'u-verif1', 'Rina Kartika', 'Verifikator', 'reject', 'document', 'doc-6-2', 'Menolak dokumen Ijazah (Fajar Ramadhan)', '2026-12-06T09:15:00.000Z'),
    al('al-11', 'u-verif1', 'Rina Kartika', 'Verifikator', 'objection', 'objection', 'obj-2', 'Menanggapi sanggahan Fajar Ramadhan', '2026-12-07T04:00:00.000Z'),
    al('al-12', 'u-penguji', 'Dewi Anggraini', 'Tim Penguji', 'input_score', 'exam_participant', 'exp-4', 'Menginput nilai CBT Gita Melati (84)', '2026-12-10T00:05:00.000Z'),
    al('al-13', 'u-penguji', 'Dewi Anggraini', 'Tim Penguji', 'input_score', 'health_test', 'ht-3', 'Menginput hasil tes kesehatan Maya Sari', '2026-12-09T05:00:00.000Z'),
    al('al-14', 'u-wawancara', 'Hendra Wijaya', 'Tim Pewawancara', 'input_score', 'interview_assessment', 'ia-1', 'Menginput nilai wawancara Hendra Kusuma (82)', '2026-12-10T01:00:00.000Z'),
    al('al-15', 'u-kapus', 'Dr. Siti Rahmawati, M.M.', 'Kepala Dinas', 'approve', 'application', 'app-8', 'Menyetujui hasil seleksi Hendra Kusuma', '2026-12-10T01:30:00.000Z'),
    al('al-16', 'u-kapus', 'Dr. Siti Rahmawati, M.M.', 'Kepala Dinas', 'publish', 'period', 'per-1', 'Mempublikasikan hasil seleksi Gelombang I (2 pelamar)', '2026-12-09T07:00:00.000Z'),
    al('al-17', 'u-admin', 'Andi Prasetyo', 'Super Admin', 'update', 'user', 'u-verif2', 'Menambahkan akun verifikator Bayu Nugroho', '2026-11-19T02:00:00.000Z'),
    al('al-18', 'u-verif2', 'Bayu Nugroho', 'Verifikator', 'assign', 'application', 'app-5', 'Menerima distribusi berkas Endah Permata', '2026-12-03T02:00:00.000Z'),
  ];

  /* ---------- Pengaturan ---------- */
  const settings: SystemSetting[] = [
    { key: 'app_name', value: 'SIREK', label: 'Nama Aplikasi', category: 'Umum', updatedAt: '2026-11-15T00:00:00.000Z' },
    { key: 'app_full_name', value: 'Sistem Rekrutmen Kesehatan', label: 'Nama Panjang Sistem', category: 'Umum', updatedAt: '2026-11-15T00:00:00.000Z' },
    { key: 'contact_email', value: 'humas@dinkes.makmursejahtera.go.id', label: 'Email Kontak', category: 'Umum', updatedAt: '2026-11-15T00:00:00.000Z' },
    { key: 'contact_phone', value: '0293-555000', label: 'Telepon Kontak', category: 'Umum', updatedAt: '2026-11-15T00:00:00.000Z' },
    { key: 'upload_max_mb', value: '10', label: 'Maksimal Ukuran Dokumen (MB)', category: 'Dokumen', updatedAt: '2026-11-15T00:00:00.000Z' },
    { key: 'exam_passing_grade', value: '60', label: 'Nilai Minimal Kelulusan CBT', category: 'Seleksi', updatedAt: '2026-11-15T00:00:00.000Z' },
    { key: 'objection_window_days', value: '7', label: 'Masa Sanggah (Hari)', category: 'Seleksi', updatedAt: '2026-11-15T00:00:00.000Z' },
    { key: 'maintenance_mode', value: 'false', label: 'Mode Pemeliharaan', category: 'Sistem', updatedAt: '2026-11-15T00:00:00.000Z' },
  ];

  /* ---------- Hitung jumlah pelamar per lowongan ---------- */
  for (const v of vacancies) {
    v.applicantCount = applications.filter((a) => a.vacancyId === v.id).length;
  }
  for (const s of examSchedules) {
    s.participantCount = examParticipants.filter((x) => x.scheduleId === s.id).length;
  }
  interviewSchedules[0].participantCount = interviewParticipants.length;

  return {
    version: 1,
    users, institutions, periods, stages, vacancies, applications, documentTypes, documents, verificationLogs,
    objections, objectionResponses, banks, questions, examSchedules, examParticipants, examResults, healthTests,
    interviewSchedules, interviewParticipants, interviewAssessments, selectionResults, announcements,
    notifications, auditLogs, settings,
  };
}

/** PDF sederhana yang dihasilkan saat pratinjau dokumen seed mode demo (tanpa file asli). */
export function demoPlaceholderPdf(title: string): Blob {
  const lines = [
    'SIREK - Sistem Rekrutmen Kesehatan',
    '',
    `Dokumen: ${title}`,
    'Status: DATA CONTOH MODE DEMO',
    '',
    'Dokumen asli tidak tersimpan di browser. Pada lingkungan produksi,',
    'dokumen disimpan pada Cloudflare R2 dan diakses melalui signed URL.',
  ];
  const content = lines
    .map((l, i) => `BT /F1 11 Tf 60 ${740 - i * 20} Td (${l.replace(/[()\\]/g, '')}) Tj ET`)
    .join('\n');
  const pdf = `%PDF-1.4
1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj
2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj
3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>endobj
4 0 obj<</Length ${content.length}>>stream
${content}
endstream
endobj
5 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj
trailer<</Root 1 0 R>>`;
  return new Blob([pdf], { type: 'application/pdf' });
}
