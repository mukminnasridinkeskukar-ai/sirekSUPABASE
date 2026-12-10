/**
 * Helper bersama modul Tim Pewawancara: format tanggal/waktu, konversi
 * datetime-local, badge status yang konsisten, dan modal penilaian
 * wawancara yang dipakai bersama oleh halaman Jadwal dan halaman Penilaian.
 */
import { useEffect, useState } from 'react';
import { useAuth } from '../../lib/store';
import {
  Alert, Badge, Button, Field, Input, Modal, Select, Textarea,
} from '../../components/ui';
import type {
  InterviewAssessment, InterviewParticipant, InterviewSchedule,
} from '../../lib/types';

/* ---------- Tanggal & waktu ---------- */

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

/** ISO string -> nilai untuk input datetime-local (zona waktu lokal) */
export function toLocalInput(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Nilai input datetime-local -> ISO UTC */
export function toIso(local: string): string {
  const d = new Date(local);
  return Number.isNaN(d.getTime()) ? '' : d.toISOString();
}

/* ---------- Badge konsisten ---------- */

const SCHEDULE_STATUS: Record<InterviewSchedule['status'], { tone: 'amber' | 'blue' | 'sky' | 'gray'; label: string }> = {
  draft: { tone: 'amber', label: 'Draf' },
  scheduled: { tone: 'blue', label: 'Terjadwal' },
  ongoing: { tone: 'sky', label: 'Berlangsung' },
  completed: { tone: 'gray', label: 'Selesai' },
};

export function ScheduleStatusBadge({ status }: { status: InterviewSchedule['status'] }) {
  const s = SCHEDULE_STATUS[status] ?? { tone: 'gray' as const, label: status };
  return <Badge tone={s.tone}>{s.label}</Badge>;
}

const PRESENCE_STATUS: Record<InterviewParticipant['status'], { tone: 'amber' | 'green' | 'red'; label: string }> = {
  waiting: { tone: 'amber', label: 'Menunggu' },
  done: { tone: 'green', label: 'Selesai' },
  absent: { tone: 'red', label: 'Tidak Hadir' },
};

export function PresenceBadge({ status }: { status: InterviewParticipant['status'] }) {
  const s = PRESENCE_STATUS[status] ?? { tone: 'gray' as const, label: status };
  return <Badge tone={s.tone}>{s.label}</Badge>;
}

const RECOMMENDATIONS: Record<InterviewAssessment['recommendation'], { tone: 'green' | 'blue' | 'red'; label: string }> = {
  strongly_recommended: { tone: 'green', label: 'Sangat Direkomendasikan' },
  recommended: { tone: 'blue', label: 'Direkomendasikan' },
  not_recommended: { tone: 'red', label: 'Tidak Direkomendasikan' },
};

export function RecommendationBadge({ value }: { value: InterviewAssessment['recommendation'] }) {
  const r = RECOMMENDATIONS[value] ?? { tone: 'gray' as const, label: value };
  return <Badge tone={r.tone}>{r.label}</Badge>;
}

export const RECOMMENDATION_OPTIONS: { value: InterviewAssessment['recommendation']; label: string }[] =
  (Object.keys(RECOMMENDATIONS) as InterviewAssessment['recommendation'][]).map((k) => ({
    value: k,
    label: RECOMMENDATIONS[k].label,
  }));

/* ---------- Modal penilaian wawancara ---------- */

type ScoreKey = keyof InterviewAssessment['scores'];

const SCORE_FIELDS: { key: ScoreKey; label: string }[] = [
  { key: 'communication', label: 'Komunikasi' },
  { key: 'motivation', label: 'Motivasi' },
  { key: 'knowledge', label: 'Pengetahuan Teknis' },
  { key: 'ethics', label: 'Etika & Integritas' },
  { key: 'appearance', label: 'Kepribadian/Penampilan' },
];

const EMPTY_SCORES: Record<ScoreKey, string> = {
  communication: '', motivation: '', knowledge: '', ethics: '', appearance: '',
};

export function AssessmentModal({ open, onClose, participant, onSubmitted }: {
  open: boolean;
  onClose: () => void;
  participant: InterviewParticipant | null;
  /** Dipanggil setelah penilaian berhasil disimpan (parent me-reload data). */
  onSubmitted: (message: string) => void;
}) {
  const { ds } = useAuth();
  const [scores, setScores] = useState<Record<ScoreKey, string>>(EMPTY_SCORES);
  const [recommendation, setRecommendation] = useState<InterviewAssessment['recommendation']>('recommended');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setScores(EMPTY_SCORES);
      setRecommendation('recommended');
      setNotes('');
      setError(null);
    }
  }, [open, participant?.id]);

  if (!participant) return null;

  const values = SCORE_FIELDS.map((f) => (scores[f.key].trim() === '' ? NaN : Number(scores[f.key])));
  const filled = values.filter((v) => !Number.isNaN(v)) as number[];
  const outOfRange = filled.some((v) => v < 0 || v > 20);
  const allFilled = values.every((v) => !Number.isNaN(v));
  const total = filled.reduce((s, v) => s + v, 0);
  const canSubmit = allFilled && !outOfRange;

  const submit = async () => {
    if (!ds || !participant || !canSubmit) return;
    setSaving(true);
    setError(null);
    try {
      await ds.submitInterviewAssessment({
        scheduleId: participant.scheduleId,
        applicationId: participant.applicationId,
        scores: {
          communication: Number(scores.communication),
          motivation: Number(scores.motivation),
          knowledge: Number(scores.knowledge),
          ethics: Number(scores.ethics),
          appearance: Number(scores.appearance),
        },
        notes: notes.trim(),
        recommendation,
      });
      onSubmitted(`Penilaian atas ${participant.applicantName} berhasil disimpan.`);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan penilaian.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={`Penilaian Wawancara - ${participant.applicantName}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>Batal</Button>
          <Button onClick={() => void submit()} loading={saving} disabled={!canSubmit}>Simpan Penilaian</Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="rounded-lg border border-line bg-slate-50 px-3 py-2.5 text-sm dark:border-line-dark dark:bg-slate-800/60">
          <p className="font-semibold text-slate-800 dark:text-slate-100">{participant.applicantName}</p>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            No. Registrasi: {participant.registrationNumber} - Slot: {fmtDateTime(participant.slotStart)}
          </p>
        </div>
        {error ? <Alert tone="error" onClose={() => setError(null)}>{error}</Alert> : null}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {SCORE_FIELDS.map((f) => (
            <Field key={f.key} label={f.label} required>
              <Input
                type="number"
                min={0}
                max={20}
                step={1}
                value={scores[f.key]}
                onChange={(e) => setScores((prev) => ({ ...prev, [f.key]: e.target.value }))}
                placeholder="0-20"
              />
            </Field>
          ))}
          <div className="flex flex-col justify-center rounded-lg bg-brand-50 px-3 py-2 text-center dark:bg-brand-900/20">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Total Nilai</p>
            <p className={`text-2xl font-bold ${outOfRange ? 'text-red-600 dark:text-red-400' : 'text-brand-700 dark:text-brand-300'}`}>
              {total}<span className="text-sm font-medium text-slate-400"> / 100</span>
            </p>
          </div>
        </div>
        {!canSubmit ? (
          <p className="text-xs text-amber-600 dark:text-amber-400">
            {outOfRange
              ? 'Setiap komponen nilai harus dalam rentang 0-20.'
              : 'Semua komponen nilai wajib diisi sebelum penilaian dapat disimpan.'}
          </p>
        ) : null}
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Rekomendasi" required>
            <Select
              value={recommendation}
              onChange={(e) => setRecommendation(e.target.value as InterviewAssessment['recommendation'])}
            >
              {RECOMMENDATION_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </Select>
          </Field>
          <Field label="Catatan" hint="Catatan hasil wawancara (opsional).">
            <Textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Contoh: komunikasi baik, pengalaman kerja relevan."
            />
          </Field>
        </div>
      </div>
    </Modal>
  );
}
