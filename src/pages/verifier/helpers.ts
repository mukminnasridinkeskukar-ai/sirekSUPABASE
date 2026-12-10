/**
 * Helper modul VERIFIKATOR BERKAS: peta badge status, format tanggal/ukuran,
 * dan hook pemuatan data async ringan. Hanya dipakai di dalam src/pages/verifier.
 * Aturan badge mengikuti spesifikasi UI SIREK (tanpa emoji, Bahasa Indonesia).
 */
import { useCallback, useEffect, useRef, useState, type DependencyList } from 'react';
import type {
  Application,
  DocumentStatus,
  Objection,
  StageStatus,
  VerificationLog,
} from '../../lib/types';

export type Tone = 'green' | 'gray' | 'purple' | 'blue' | 'teal' | 'red' | 'amber' | 'sky';

export interface BadgeSpec {
  tone: Tone;
  label: string;
}

/** Badge status dokumen: uploaded=biru, verified=hijau, rejected=merah, fix_required=amber. */
export const DOC_STATUS_BADGE: Record<DocumentStatus, BadgeSpec> = {
  uploaded: { tone: 'blue', label: 'Diunggah' },
  verified: { tone: 'green', label: 'Terverifikasi' },
  rejected: { tone: 'red', label: 'Ditolak' },
  fix_required: { tone: 'amber', label: 'Perlu Perbaikan' },
};

/** Badge status tahap: pending=gray, in_review=sky (Diproses), fix_required=amber, passed=hijau, failed=merah. */
export const STAGE_STATUS_BADGE: Record<StageStatus, BadgeSpec> = {
  pending: { tone: 'gray', label: 'Menunggu' },
  in_review: { tone: 'sky', label: 'Diproses' },
  fix_required: { tone: 'amber', label: 'Perlu Perbaikan' },
  passed: { tone: 'green', label: 'Lulus' },
  failed: { tone: 'red', label: 'Tidak Lulus' },
};

/** Badge status sanggahan. */
export const OBJECTION_STATUS_BADGE: Record<Objection['status'], BadgeSpec> = {
  submitted: { tone: 'blue', label: 'Terkirim' },
  in_review: { tone: 'sky', label: 'Ditinjau' },
  accepted: { tone: 'green', label: 'Diterima' },
  rejected: { tone: 'red', label: 'Ditolak' },
};

/** Badge aksi verifikasi pada riwayat. */
export const ACTION_BADGE: Record<VerificationLog['action'], BadgeSpec> = {
  verified: { tone: 'green', label: 'Disetujui' },
  rejected: { tone: 'red', label: 'Ditolak' },
  fix_required: { tone: 'amber', label: 'Minta Perbaikan' },
};

/** Badge tipe penugasan lowongan (PKD / Umum). */
export const ASSIGNMENT_BADGE: Record<Application['assignmentType'], BadgeSpec> = {
  pkd: { tone: 'purple', label: 'PKD' },
  umum: { tone: 'gray', label: 'Umum' },
};

/** Kalimat sukses per aksi verifikasi dokumen. */
export const VERIFY_SUCCESS_VERB: Record<VerificationLog['action'], string> = {
  verified: 'disetujui',
  rejected: 'ditolak',
  fix_required: 'ditandai perlu perbaikan',
};

/** Format tanggal-waktu lokal Indonesia (id-ID). */
export function fmtDateTime(iso?: string): string {
  if (!iso) return '-';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '-' : d.toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' });
}

/** Format ukuran berkas dalam B/KB/MB. */
export function fmtBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '-';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toLocaleString('id-ID', { maximumFractionDigits: 1 })} KB`;
  return `${(bytes / (1024 * 1024)).toLocaleString('id-ID', { maximumFractionDigits: 2 })} MB`;
}

/** Pesan galat standar dari error tak dikenal. */
export function errMsg(e: unknown, fallback = 'Terjadi kesalahan. Coba lagi.'): string {
  return e instanceof Error ? e.message : fallback;
}

/**
 * Hook pemuatan data async sederhana: state data/loading/error + reload.
 * Loader disimpan pada ref sehingga closure selalu terbaru; deps diberikan manual.
 */
export function useAsync<T>(loader: () => Promise<T>, deps: DependencyList): {
  data: T | null;
  loading: boolean;
  error: string | null;
  reload: () => void;
} {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const loaderRef = useRef(loader);
  loaderRef.current = loader;

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError(null);
    loaderRef
      .current()
      .then((d) => {
        if (alive) setData(d);
      })
      .catch((e: unknown) => {
        if (alive) setError(errMsg(e));
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick]);

  const reload = useCallback(() => setTick((t) => t + 1), []);
  return { data, loading, error, reload };
}
