/**
 * Helper & konstanta bersama modul Tim Penguji (examiner).
 * Berisi format tanggal, konversi datetime-local, badge status,
 * unduhan berkas, dan tombol tautan bergaya Button.
 */
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Badge } from '../../components/ui';
import type { ExamParticipant, ExamQuestion, ExamSchedule, HealthTestResult, QuestionBank } from '../../lib/types';

/* ---------- Tanggal & waktu ---------- */

/** Format tampilan: "12 Des 2026, 08.00" sesuai konvensi aplikasi. */
export function formatDateTime(iso?: string): string {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '-';
  return d.toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' });
}

/** ISO -> 'YYYY-MM-DDTHH:mm' untuk nilai awal <input type="datetime-local">. */
export function toLocalInput(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Nilai <input type="datetime-local"> -> ISO UTC. */
export function localInputToIso(value: string): string {
  if (!value) return '';
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? '' : d.toISOString();
}

/* ---------- Ekstraksi pesan galat ---------- */

export function errMessage(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message) return err.message;
  if (typeof err === 'string' && err) return err;
  return fallback;
}

/* ---------- Unduhan berkas ---------- */

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/* ---------- Tombol tautan (Link bergaya Button, tanpa nesting <button> di <a>) ---------- */

const LINK_VARIANTS = {
  primary: 'bg-brand-600 text-white hover:bg-brand-700',
  secondary:
    'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700',
  danger: 'bg-red-600 text-white hover:bg-red-700',
} as const;

export function LinkButton({ to, variant = 'secondary', size = 'sm', className = '', icon, children }: {
  to: string;
  variant?: keyof typeof LINK_VARIANTS;
  size?: 'sm' | 'md';
  className?: string;
  icon?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Link
      to={to}
      className={`inline-flex items-center justify-center gap-1.5 rounded-lg font-medium transition-colors ${
        size === 'sm' ? 'px-2.5 py-1.5 text-xs' : 'px-3.5 py-2 text-sm'
      } ${LINK_VARIANTS[variant]} ${className}`}
    >
      {icon}
      {children}
    </Link>
  );
}

/* ---------- Label & badge status ---------- */

export const SCHEDULE_STATUS: Record<ExamSchedule['status'], { label: string; tone: 'blue' | 'sky' | 'gray' }> = {
  draft: { label: 'Draf', tone: 'gray' },
  scheduled: { label: 'Terjadwal', tone: 'blue' },
  ongoing: { label: 'Berlangsung', tone: 'sky' },
  completed: { label: 'Selesai', tone: 'gray' },
};

export function ScheduleStatusBadge({ status }: { status: ExamSchedule['status'] }) {
  const s = SCHEDULE_STATUS[status];
  return <Badge tone={s.tone}>{s.label}</Badge>;
}

export const BANK_STATUS: Record<QuestionBank['status'], { label: string; tone: 'green' | 'gray' }> = {
  draft: { label: 'Draf', tone: 'gray' },
  active: { label: 'Aktif', tone: 'green' },
  archived: { label: 'Arsip', tone: 'gray' },
};

export function BankStatusBadge({ status }: { status: QuestionBank['status'] }) {
  const s = BANK_STATUS[status];
  return <Badge tone={s.tone}>{s.label}</Badge>;
}

export const DIFFICULTY: Record<ExamQuestion['difficulty'], { label: string; tone: 'green' | 'amber' | 'red' }> = {
  easy: { label: 'Mudah', tone: 'green' },
  medium: { label: 'Sedang', tone: 'amber' },
  hard: { label: 'Sulit', tone: 'red' },
};

export function DifficultyBadge({ level }: { level: ExamQuestion['difficulty'] }) {
  const d = DIFFICULTY[level];
  return <Badge tone={d.tone}>{d.label}</Badge>;
}

export const QUESTION_TYPE_LABELS: Record<ExamQuestion['type'], string> = {
  multiple_choice: 'PG',
  essay: 'Essai',
  true_false: 'Benar-Salah',
};

export const PRESENCE: Record<ExamParticipant['status'], { label: string; tone: 'gray' | 'green' | 'red' | 'teal' }> = {
  invited: { label: 'Diundang', tone: 'gray' },
  present: { label: 'Hadir', tone: 'green' },
  absent: { label: 'Tidak Hadir', tone: 'red' },
  completed: { label: 'Selesai', tone: 'teal' },
};

export function PresenceBadge({ status }: { status: ExamParticipant['status'] }) {
  const p = PRESENCE[status];
  return <Badge tone={p.tone}>{p.label}</Badge>;
}

export const CONCLUSION: Record<HealthTestResult['conclusion'], { label: string; tone: 'green' | 'amber' | 'red' }> = {
  fit: { label: 'Sehat', tone: 'green' },
  fit_with_notes: { label: 'Sehat Bercatatan', tone: 'amber' },
  unfit: { label: 'Tidak Sehat', tone: 'red' },
};

export function ConclusionBadge({ conclusion }: { conclusion: HealthTestResult['conclusion'] }) {
  const c = CONCLUSION[conclusion];
  return <Badge tone={c.tone}>{c.label}</Badge>;
}
