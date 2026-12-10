/**
 * Helper modul pelamar: pemetaan badge status, format tanggal/ukuran/nilai,
 * dan utilitas kecil yang dipakai lintas halaman applicant.
 */
import type { Application, ApplicationDocument, StageStatus, Vacancy } from '../../lib/types';
import { OVERALL_LABELS, STAGE_STATUS_LABELS } from '../../lib/stages';

export type Tone = 'green' | 'gray' | 'purple' | 'blue' | 'teal' | 'red' | 'amber' | 'sky';

/* ---------- Format ---------- */

export function fmtDateTime(v?: string | null): string {
  if (!v) return '-';
  const d = new Date(v);
  return Number.isNaN(d.getTime())
    ? '-'
    : d.toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' });
}

export function fmtDate(v?: string | null): string {
  if (!v) return '-';
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? '-' : d.toLocaleDateString('id-ID', { dateStyle: 'medium' });
}

export function fmtScore(n?: number | null): string {
  if (n === undefined || n === null || Number.isNaN(n)) return '-';
  return n.toLocaleString('id-ID', { maximumFractionDigits: 2 });
}

/** Ukuran berkas dalam format KB/MB yang mudah dibaca. */
export function fmtSizeBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '-';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function errMsg(e: unknown, fallback = 'Terjadi kesalahan. Silakan coba lagi.'): string {
  return e instanceof Error && e.message ? e.message : fallback;
}

/* ---------- Pemetaan badge (konsisten antar halaman) ---------- */

/** uploaded=biru, verified=hijau, rejected=merah, fix_required=amber */
export const DOC_STATUS_META: Record<ApplicationDocument['status'], { label: string; tone: Tone }> = {
  uploaded: { label: 'Diunggah', tone: 'blue' },
  verified: { label: 'Terverifikasi', tone: 'green' },
  rejected: { label: 'Ditolak', tone: 'red' },
  fix_required: { label: 'Perlu Perbaikan', tone: 'amber' },
};

/** pending=gray, in_review=sky, fix_required=amber, passed=green, failed=red */
export const STAGE_STATUS_META: Record<StageStatus, { label: string; tone: Tone }> = {
  pending: { label: STAGE_STATUS_LABELS.pending, tone: 'gray' },
  in_review: { label: STAGE_STATUS_LABELS.in_review, tone: 'sky' },
  fix_required: { label: STAGE_STATUS_LABELS.fix_required, tone: 'amber' },
  passed: { label: STAGE_STATUS_LABELS.passed, tone: 'green' },
  failed: { label: STAGE_STATUS_LABELS.failed, tone: 'red' },
};

/** in_process=sky, passed=green, failed=red, published=teal */
export const OVERALL_META: Record<Application['overallStatus'], { label: string; tone: Tone }> = {
  in_process: { label: OVERALL_LABELS.in_process, tone: 'sky' },
  passed: { label: OVERALL_LABELS.passed, tone: 'green' },
  failed: { label: OVERALL_LABELS.failed, tone: 'red' },
  published: { label: OVERALL_LABELS.published, tone: 'teal' },
};

/** PKD=ungu, Umum=biru muda */
export const ASSIGNMENT_META: Record<Vacancy['assignmentType'], { label: string; tone: Tone }> = {
  umum: { label: 'Umum', tone: 'sky' },
  pkd: { label: 'PKD', tone: 'purple' },
};

/** open=hijau, closed/draft=abu */
export const VACANCY_STATUS_META: Record<Vacancy['status'], { label: string; tone: Tone }> = {
  open: { label: 'Dibuka', tone: 'green' },
  closed: { label: 'Ditutup', tone: 'gray' },
  draft: { label: 'Draf', tone: 'gray' },
};

/** Kelas chip berwarna untuk badge berukuran besar (di luar komponen Badge). */
export const TONE_CHIP_CLS: Record<Tone, string> = {
  green: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300',
  gray: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
  purple: 'bg-violet-100 text-violet-700 dark:bg-violet-900/40 dark:text-violet-300',
  blue: 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300',
  teal: 'bg-brand-100 text-brand-700 dark:bg-brand-900/40 dark:text-brand-300',
  red: 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300',
  amber: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300',
  sky: 'bg-sky-100 text-sky-700 dark:bg-sky-900/40 dark:text-sky-300',
};

/** Label singkat daftar MIME untuk hint unggahan (mis. "PDF, JPG"). */
const MIME_EXT: Record<string, string> = {
  'application/pdf': 'PDF',
  'image/jpeg': 'JPG',
  'image/png': 'PNG',
  'image/webp': 'WEBP',
};
export function mimeListLabel(mimes: string[]): string {
  return mimes.map((m) => MIME_EXT[m] ?? m).join(', ');
}

/* ---------- Sisa waktu pendaftaran ---------- */

export function closingInfo(closeDate: string): { text: string; tone: Tone } {
  const end = new Date(`${closeDate}T23:59:59`);
  const ms = end.getTime() - Date.now();
  if (Number.isNaN(end.getTime()) || ms <= 0) return { text: 'Ditutup', tone: 'gray' };
  const days = ms / 86_400_000;
  if (days <= 1) return { text: 'Hari terakhir!', tone: 'amber' };
  return { text: `Berakhir dalam ${Math.ceil(days)} hari`, tone: 'teal' };
}
