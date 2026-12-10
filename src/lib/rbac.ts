/**
 * Kontrol akses berbasis peran (RBAC) SIREK.
 * Prinsip Least Privilege: setiap role hanya mendapat permission eksplisit.
 * Role pengguna TIDAK dipercaya dari frontend — divalidasi ulang di Supabase RLS.
 */
import type { RoleId } from './types';

export const ROLES: Record<RoleId, { label: string; shortLabel: string; badgeClass: string }> = {
  applicant: {
    label: 'Pelamar',
    shortLabel: 'Pelamar',
    badgeClass: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300',
  },
  verifier: {
    label: 'Verifikator Berkas',
    shortLabel: 'Verifikator',
    badgeClass: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300',
  },
  examiner: {
    label: 'Tim Penguji',
    shortLabel: 'Penguji',
    badgeClass: 'bg-sky-100 text-sky-700 dark:bg-sky-900/40 dark:text-sky-300',
  },
  interviewer: {
    label: 'Tim Pewawancara',
    shortLabel: 'Pewawancara',
    badgeClass: 'bg-violet-100 text-violet-700 dark:bg-violet-900/40 dark:text-violet-300',
  },
  head: {
    label: 'Kepala Dinas',
    shortLabel: 'Kepala Dinas',
    badgeClass: 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300',
  },
  admin: {
    label: 'Super Admin',
    shortLabel: 'Admin',
    badgeClass: 'bg-brand-100 text-brand-700 dark:bg-brand-900/40 dark:text-brand-300',
  },
};

export type Permission =
  | 'dashboard.applicant'
  | 'dashboard.verifier'
  | 'dashboard.examiner'
  | 'dashboard.interviewer'
  | 'dashboard.head'
  | 'dashboard.admin'
  | 'biodata.manage'
  | 'vacancies.view'
  | 'vacancies.apply'
  | 'documents.upload'
  | 'documents.view_own'
  | 'verification.view'
  | 'objections.create'
  | 'schedules.view_own'
  | 'results.view_own'
  | 'proof.download'
  | 'applicants.view_all'
  | 'documents.verify'
  | 'documents.view_all'
  | 'distribution.manage'
  | 'objections.process'
  | 'questions.manage'
  | 'exams.manage'
  | 'exams.score'
  | 'health.manage'
  | 'interview.view_assigned'
  | 'interview.assess'
  | 'recap.view'
  | 'results.approve'
  | 'results.publish'
  | 'reports.export'
  | 'users.manage'
  | 'institutions.manage'
  | 'periods.manage'
  | 'stages.manage'
  | 'vacancies.manage'
  | 'applicants.manage'
  | 'notifications.broadcast'
  | 'audit.view'
  | 'settings.manage';

const APPLICANT: Permission[] = [
  'dashboard.applicant',
  'biodata.manage',
  'vacancies.view',
  'vacancies.apply',
  'documents.upload',
  'documents.view_own',
  'verification.view',
  'objections.create',
  'schedules.view_own',
  'results.view_own',
  'proof.download',
];

const VERIFIER: Permission[] = [
  'dashboard.verifier',
  'applicants.view_all',
  'documents.view_all',
  'documents.verify',
  'objections.process',
  'verification.view',
];

const EXAMINER: Permission[] = [
  'dashboard.examiner',
  'questions.manage',
  'exams.manage',
  'exams.score',
  'health.manage',
];

const INTERVIEWER: Permission[] = [
  'dashboard.interviewer',
  'interview.view_assigned',
  'interview.assess',
];

const HEAD: Permission[] = [
  'dashboard.head',
  'recap.view',
  'results.approve',
  'results.publish',
  'reports.export',
  'applicants.view_all',
];

const ADMIN: Permission[] = [
  'dashboard.admin',
  'users.manage',
  'institutions.manage',
  'periods.manage',
  'stages.manage',
  'vacancies.manage',
  'applicants.manage',
  'applicants.view_all',
  'documents.view_all',
  'documents.verify',
  'distribution.manage',
  'objections.process',
  'questions.manage',
  'exams.manage',
  'exams.score',
  'health.manage',
  'interview.view_assigned',
  'interview.assess',
  'recap.view',
  'results.approve',
  'results.publish',
  'reports.export',
  'notifications.broadcast',
  'audit.view',
  'settings.manage',
];

export const ROLE_PERMISSIONS: Record<RoleId, Permission[]> = {
  applicant: APPLICANT,
  verifier: VERIFIER,
  examiner: EXAMINER,
  interviewer: INTERVIEWER,
  head: HEAD,
  admin: ADMIN,
};

export function hasPermission(roles: RoleId[] | undefined, permission: Permission): boolean {
  if (!roles || roles.length === 0) return false;
  return roles.some((r) => ROLE_PERMISSIONS[r]?.includes(permission));
}

/* ---------- Navigasi sidebar dinamis per role ---------- */

export interface NavItem {
  key: string;
  label: string;
  path: string;
  /** Nomor tahapan untuk grup ALUR SELEKSI (opsional) */
  order?: number;
  permission?: Permission;
}

export interface NavGroup {
  key: string;
  label: string;
  items: NavItem[];
}

export const NAV_BY_ROLE: Record<RoleId, NavGroup[]> = {
  applicant: [
    {
      key: 'main',
      label: 'MENU UTAMA',
      items: [
        { key: 'app-dashboard', label: 'Dashboard', path: '/app/dashboard', permission: 'dashboard.applicant' },
        { key: 'app-vacancies', label: 'Lowongan Tersedia', path: '/app/vacancies', permission: 'vacancies.view' },
        { key: 'app-biodata', label: 'Biodata', path: '/app/biodata', permission: 'biodata.manage' },
        { key: 'app-documents', label: 'Dokumen Saya', path: '/app/documents', permission: 'documents.upload' },
      ],
    },
    {
      key: 'selection',
      label: 'STATUS SELEKSI',
      items: [
        { key: 'app-verification', label: 'Status Verifikasi', path: '/app/verification', permission: 'verification.view' },
        { key: 'app-objection', label: 'Sanggah', path: '/app/objection', permission: 'objections.create' },
        { key: 'app-cbt', label: 'Jadwal & Hasil CBT', path: '/app/cbt', permission: 'schedules.view_own' },
        { key: 'app-health', label: 'Tes Kesehatan', path: '/app/health', permission: 'schedules.view_own' },
        { key: 'app-interview', label: 'Wawancara', path: '/app/interview', permission: 'schedules.view_own' },
        { key: 'app-result', label: 'Hasil Seleksi', path: '/app/result', permission: 'results.view_own' },
      ],
    },
    {
      key: 'other',
      label: 'LAINNYA',
      items: [
        { key: 'app-notifications', label: 'Notifikasi', path: '/notifications', permission: 'documents.view_own' },
        { key: 'app-account', label: 'Profil Akun', path: '/account', permission: 'documents.view_own' },
      ],
    },
  ],
  verifier: [
    {
      key: 'main',
      label: 'VERIFIKASI',
      items: [
        { key: 'ver-dashboard', label: 'Dashboard', path: '/verify/dashboard', permission: 'dashboard.verifier' },
        { key: 'ver-applicants', label: 'Daftar Pelamar', path: '/verify/applicants', permission: 'applicants.view_all' },
        { key: 'ver-history', label: 'Riwayat Verifikasi', path: '/verify/history', permission: 'verification.view' },
        { key: 'ver-objections', label: 'Sanggah', path: '/verify/objections', permission: 'objections.process' },
      ],
    },
    {
      key: 'other',
      label: 'LAINNYA',
      items: [
        { key: 'ver-notifications', label: 'Notifikasi', path: '/notifications', permission: 'documents.view_all' },
        { key: 'ver-account', label: 'Profil Akun', path: '/account', permission: 'documents.view_all' },
      ],
    },
  ],
  examiner: [
    {
      key: 'main',
      label: 'PENGUJIAN',
      items: [
        { key: 'ex-dashboard', label: 'Dashboard', path: '/exam/dashboard', permission: 'dashboard.examiner' },
        { key: 'ex-banks', label: 'Bank Soal', path: '/exam/banks', permission: 'questions.manage' },
        { key: 'ex-schedules', label: 'Jadwal & Peserta CBT', path: '/exam/schedules', permission: 'exams.manage' },
        { key: 'ex-results', label: 'Hasil Pengujian', path: '/exam/results', permission: 'exams.score' },
        { key: 'ex-health', label: 'Tes Kesehatan', path: '/exam/health', permission: 'health.manage' },
      ],
    },
    {
      key: 'other',
      label: 'LAINNYA',
      items: [
        { key: 'ex-notifications', label: 'Notifikasi', path: '/notifications', permission: 'exams.manage' },
        { key: 'ex-account', label: 'Profil Akun', path: '/account', permission: 'exams.manage' },
      ],
    },
  ],
  interviewer: [
    {
      key: 'main',
      label: 'WAWANCARA',
      items: [
        { key: 'it-dashboard', label: 'Dashboard', path: '/interview/dashboard', permission: 'dashboard.interviewer' },
        { key: 'it-schedules', label: 'Jadwal Wawancara', path: '/interview/schedules', permission: 'interview.view_assigned' },
        { key: 'it-assessments', label: 'Penilaian Wawancara', path: '/interview/assessments', permission: 'interview.assess' },
        { key: 'it-history', label: 'Riwayat Penilaian', path: '/interview/history', permission: 'interview.assess' },
      ],
    },
    {
      key: 'other',
      label: 'LAINNYA',
      items: [
        { key: 'it-notifications', label: 'Notifikasi', path: '/notifications', permission: 'interview.assess' },
        { key: 'it-account', label: 'Profil Akun', path: '/account', permission: 'interview.assess' },
      ],
    },
  ],
  head: [
    {
      key: 'main',
      label: 'EKSEKUTIF',
      items: [
        { key: 'hd-dashboard', label: 'Dashboard Eksekutif', path: '/head/dashboard', permission: 'dashboard.head' },
        { key: 'hd-recap', label: 'Rekapitulasi Hasil', path: '/head/recap', permission: 'recap.view' },
        { key: 'hd-approval', label: 'Persetujuan Hasil', path: '/head/approval', permission: 'results.approve' },
        { key: 'hd-publish', label: 'Publikasi Hasil', path: '/head/publish', permission: 'results.publish' },
        { key: 'hd-reports', label: 'Laporan & Unduhan', path: '/head/reports', permission: 'reports.export' },
      ],
    },
    {
      key: 'other',
      label: 'LAINNYA',
      items: [
        { key: 'hd-notifications', label: 'Notifikasi', path: '/notifications', permission: 'reports.export' },
        { key: 'hd-account', label: 'Profil Akun', path: '/account', permission: 'reports.export' },
      ],
    },
  ],
  admin: [
    {
      key: 'admin',
      label: 'ADMINISTRASI',
      items: [
        { key: 'ad-dashboard', label: 'Dashboard', path: '/admin/dashboard', permission: 'dashboard.admin' },
        { key: 'ad-users', label: 'Pengguna & Role', path: '/admin/users', permission: 'users.manage' },
        { key: 'ad-applicants', label: 'Kelola Data Pelamar', path: '/admin/applicants', permission: 'applicants.manage' },
        { key: 'ad-institutions', label: 'Instansi & Unit Kerja', path: '/admin/institutions', permission: 'institutions.manage' },
        { key: 'ad-periods', label: 'Periode Rekrutmen', path: '/admin/periods', permission: 'periods.manage' },
        { key: 'ad-stages', label: 'Tahapan Seleksi', path: '/admin/stages', permission: 'stages.manage' },
        { key: 'ad-vacancies', label: 'Kelola Lowongan', path: '/admin/vacancies', permission: 'vacancies.manage' },
        { key: 'ad-documents', label: 'Monitor Dokumen', path: '/admin/documents', permission: 'documents.view_all' },
        { key: 'ad-distribution', label: 'Distribusi Berkas', path: '/admin/distribution', permission: 'distribution.manage' },
      ],
    },
    {
      key: 'flow',
      label: 'ALUR SELEKSI - OPERASIONAL',
      items: [
        { key: 'ad-verif', label: 'Verifikasi Berkas', path: '/verify/applicants', permission: 'documents.verify', order: 1 },
        { key: 'ad-objection', label: 'Sanggah', path: '/verify/objections', permission: 'objections.process', order: 2 },
        { key: 'ad-banks', label: 'Bank Soal & CBT', path: '/exam/banks', permission: 'questions.manage', order: 3 },
        { key: 'ad-cbt', label: 'Jadwal & Peserta CBT', path: '/exam/schedules', permission: 'exams.manage', order: 4 },
        { key: 'ad-stages2', label: 'Tahapan Seleksi Tambahan', path: '/admin/stages', permission: 'stages.manage', order: 5 },
        { key: 'ad-health', label: 'Tes Kesehatan', path: '/exam/health', permission: 'health.manage', order: 6 },
        { key: 'ad-itv-schedule', label: 'Jadwal Wawancara', path: '/interview/schedules', permission: 'interview.view_assigned', order: 7 },
        { key: 'ad-itv-assess', label: 'Penilaian Wawancara', path: '/interview/assessments', permission: 'interview.assess', order: 8 },
        { key: 'ad-recap', label: 'Rekapitulasi Hasil', path: '/head/recap', permission: 'recap.view', order: 9 },
        { key: 'ad-publish', label: 'Publikasi Hasil', path: '/head/publish', permission: 'results.publish', order: 10 },
      ],
    },
    {
      key: 'system',
      label: 'SISTEM',
      items: [
        { key: 'ad-settings', label: 'Pengaturan', path: '/admin/settings', permission: 'settings.manage' },
        { key: 'ad-audit', label: 'Audit Log', path: '/admin/audit', permission: 'audit.view' },
        { key: 'ad-broadcast', label: 'Notifikasi', path: '/admin/broadcast', permission: 'notifications.broadcast' },
      ],
    },
    {
      key: 'other',
      label: 'LAINNYA',
      items: [
        { key: 'ad-account', label: 'Profil Akun', path: '/account', permission: 'settings.manage' },
      ],
    },
  ],
};

/** Halaman landing default untuk role pertama pengguna */
export const HOME_BY_ROLE: Record<RoleId, string> = {
  applicant: '/app/dashboard',
  verifier: '/verify/dashboard',
  examiner: '/exam/dashboard',
  interviewer: '/interview/dashboard',
  head: '/head/dashboard',
  admin: '/admin/dashboard',
};
