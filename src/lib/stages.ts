/**
 * Label tahapan seleksi — dipakai bersama UI, adapter demo, dan adapter Supabase.
 */
import type { Application, StageStatus } from './types';

export const STAGE_LABELS: Record<Application['stage'], string> = {
  registration: 'Pendaftaran',
  verification: 'Verifikasi Berkas',
  objection: 'Sanggah',
  cbt: 'Computer Based Test',
  health: 'Tes Kesehatan',
  interview: 'Wawancara',
  recap: 'Rekapitulasi',
  approval: 'Persetujuan',
  published: 'Publikasi',
};

export const STAGE_STATUS_LABELS: Record<StageStatus, string> = {
  pending: 'Menunggu',
  in_review: 'Sedang Diproses',
  fix_required: 'Perlu Perbaikan',
  passed: 'Lulus',
  failed: 'Tidak Lulus',
};

export const OVERALL_LABELS: Record<Application['overallStatus'], string> = {
  in_process: 'Dalam Proses',
  passed: 'Lulus Seleksi',
  failed: 'Tidak Lulus',
  published: 'Dipublikasi',
};
