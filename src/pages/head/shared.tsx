/**
 * Helper bersama modul Kepala Dinas: format tanggal/waktu dan pemetaan
 * status ke badge yang konsisten di seluruh halaman eksekutif.
 */
import { OVERALL_LABELS, STAGE_STATUS_LABELS } from '../../lib/stages';
import type { Application, StageStatus } from '../../lib/types';

export function fmtDateTime(iso?: string): string {
  if (!iso) return '-';
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? '-'
    : d.toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' });
}

export function fmtDate(iso?: string): string {
  if (!iso) return '-';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '-' : d.toLocaleDateString('id-ID', { dateStyle: 'medium' });
}

/** Status akhir seleksi -> badge konsisten (in_process=sky, passed=hijau, failed=merah, published=teal) */
export function overallBadge(s: Application['overallStatus']): { tone: 'sky' | 'green' | 'red' | 'teal'; label: string } {
  if (s === 'passed') return { tone: 'green', label: OVERALL_LABELS.passed };
  if (s === 'failed') return { tone: 'red', label: OVERALL_LABELS.failed };
  if (s === 'published') return { tone: 'teal', label: OVERALL_LABELS.published };
  return { tone: 'sky', label: OVERALL_LABELS.in_process };
}

/** Status tahap aktif -> badge konsisten */
export function stageStatusBadge(s: StageStatus): { tone: 'green' | 'red' | 'sky' | 'amber'; label: string } {
  if (s === 'passed') return { tone: 'green', label: STAGE_STATUS_LABELS.passed };
  if (s === 'failed') return { tone: 'red', label: STAGE_STATUS_LABELS.failed };
  if (s === 'in_review') return { tone: 'sky', label: STAGE_STATUS_LABELS.in_review };
  if (s === 'fix_required') return { tone: 'amber', label: STAGE_STATUS_LABELS.fix_required };
  return { tone: 'amber', label: STAGE_STATUS_LABELS.pending };
}

/** Hasil tes kesehatan -> badge (belum dites = abu) */
export function healthBadge(passed?: boolean): { tone: 'green' | 'red' | 'gray'; label: string } {
  if (passed === undefined) return { tone: 'gray', label: 'Belum Dites' };
  return passed ? { tone: 'green', label: 'Lulus' } : { tone: 'red', label: 'Tidak Lulus' };
}

/** Hasil verifikasi berkas -> badge (hijau/merah) */
export function verificationBadge(passed: boolean): { tone: 'green' | 'red'; label: string } {
  return passed ? { tone: 'green', label: 'Lulus' } : { tone: 'red', label: 'Tidak Lulus' };
}
