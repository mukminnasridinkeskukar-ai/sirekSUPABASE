/**
 * Sanggah: pengajuan keberatan atas hasil tahap seleksi + riwayat sanggahan.
 * Sanggahan hanya dapat diajukan bila memiliki pendaftaran aktif dan di dalam
 * masa sanggah (divalidasi adapter).
 */
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Gavel, Send } from 'lucide-react';
import { useAuth } from '../../lib/store';
import { STAGE_LABELS } from '../../lib/stages';
import { Alert, Badge, Button, Card, CardBody, CardHeader, EmptyState, ErrorState, Field, Input, Loading, PageIntro, Select, Textarea } from '../../components/ui';
import { errMsg, fmtDateTime } from './helpers';
import type { Tone } from './helpers';
import type { Application, Objection } from '../../lib/types';

const OBJ_STATUS_META: Record<Objection['status'], { label: string; tone: Tone }> = {
  submitted: { label: 'Terkirim', tone: 'blue' },
  in_review: { label: 'Ditinjau', tone: 'sky' },
  accepted: { label: 'Diterima', tone: 'green' },
  rejected: { label: 'Ditolak', tone: 'red' },
};

/** Tahap yang dapat disanggah: semua kecuali registration dan published. */
const OBJECTION_STAGES: Array<Exclude<Application['stage'], 'registration' | 'published'>> = [
  'verification',
  'objection',
  'cbt',
  'health',
  'interview',
  'recap',
  'approval',
];

export default function ObjectionPage() {
  const { ds } = useAuth();
  const [apps, setApps] = useState<Application[]>([]);
  const [objections, setObjections] = useState<Objection[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [stage, setStage] = useState<(typeof OBJECTION_STAGES)[number]>('verification');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [saving, setSaving] = useState(false);
  const [formMsg, setFormMsg] = useState<{ tone: 'success' | 'error' | 'info'; text: string } | null>(null);

  const load = useCallback(async () => {
    if (!ds) return;
    setLoading(true);
    setError('');
    try {
      const [myApps, myObjections] = await Promise.all([ds.listMyApplications(), ds.listMyObjections()]);
      setApps(myApps);
      setObjections(myObjections);
    } catch (e) {
      setError(errMsg(e, 'Gagal memuat data sanggahan.'));
    } finally {
      setLoading(false);
    }
  }, [ds]);

  useEffect(() => {
    load();
  }, [load]);

  const app = apps[0];

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setFormMsg(null);
    if (!ds) return;
    if (!app) {
      setFormMsg({ tone: 'error', text: 'Anda belum memiliki pendaftaran aktif. Sanggah hanya dapat diajukan setelah mendaftar lowongan.' });
      return;
    }
    if (subject.trim().length < 5) {
      setFormMsg({ tone: 'error', text: 'Subjek sanggahan minimal 5 karakter agar jelas bagi verifikator.' });
      return;
    }
    if (message.trim().length < 10) {
      setFormMsg({ tone: 'error', text: 'Uraian sanggahan minimal 10 karakter. Jelaskan keberatan Anda secara rinci.' });
      return;
    }
    setSaving(true);
    try {
      await ds.createObjection({ applicationId: app.id, stage, subject: subject.trim(), message: message.trim() });
      setFormMsg({
        tone: 'success',
        text: 'Sanggahan berhasil dikirim dan akan ditinjau oleh verifikator. Status dapat dipantau pada riwayat di bawah.',
      });
      setSubject('');
      setMessage('');
      setObjections(await ds.listMyObjections());
    } catch (err) {
      setFormMsg({ tone: 'error', text: errMsg(err, 'Gagal mengirim sanggahan.') });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <PageIntro
        title="Sanggah"
        desc="Ajukan keberatan atas hasil tahap seleksi sesuai mekanisme sanggahan resmi."
      />

      {error ? <Alert tone="error" onClose={() => setError('')}>{error}</Alert> : null}

      {loading ? (
        <Loading label="Memuat data sanggahan..." />
      ) : (
        <>
          {app ? (
            <Alert tone="info">
              Sanggahan ditujukan untuk pendaftaran <b>{app.registrationNumber}</b> - {app.vacancyTitle} (
              {app.institutionName}).
            </Alert>
          ) : (
            <Alert tone="warning">
              Anda belum mendaftar lowongan sehingga belum dapat mengajukan sanggahan. Silakan daftar pada menu
              Lowongan Tersedia terlebih dahulu.
            </Alert>
          )}

          {/* Form pengajuan */}
          <Card>
            <CardHeader
              title="Ajukan Sanggahan"
              desc="Sertakan tahap yang disanggah, subjek, dan uraian keberatan. Masa sanggah mengikuti periode rekrutmen."
              action={<Gavel size={16} className="text-brand-600 dark:text-brand-400" />}
            />
            <CardBody>
              {formMsg ? (
                <div className="mb-3">
                  <Alert tone={formMsg.tone} onClose={() => setFormMsg(null)}>{formMsg.text}</Alert>
                </div>
              ) : null}
              <form className="space-y-4" onSubmit={submit}>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Tahap yang Disanggah" required>
                    <Select value={stage} onChange={(e) => setStage(e.target.value as (typeof OBJECTION_STAGES)[number])}>
                      {OBJECTION_STAGES.map((s) => (
                        <option key={s} value={s}>
                          {STAGE_LABELS[s]}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <Field label="Subjek" required hint="Ringkas dan jelas, misalnya: Keberatan hasil verifikasi ijazah.">
                    <Input value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={120} placeholder="Judul sanggahan" />
                  </Field>
                </div>
                <Field label="Uraian Sanggahan" required hint="Jelaskan dasar keberatan beserta rujukan dokumen pendukung.">
                  <Textarea
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    rows={5}
                    placeholder="Tuliskan uraian keberatan Anda..."
                  />
                </Field>
                <div>
                  <Button type="submit" loading={saving} disabled={!app} icon={<Send size={15} />}>
                    Kirim Sanggahan
                  </Button>
                </div>
              </form>
            </CardBody>
          </Card>

          {/* Riwayat */}
          <Card>
            <CardHeader title="Riwayat Sanggahan" desc={`Total ${objections.length} sanggahan pernah diajukan.`} />
            <CardBody className="max-h-96 overflow-y-auto">
              {objections.length === 0 ? (
                <EmptyState
                  icon={<Gavel size={34} />}
                  title="Belum ada sanggahan"
                  message="Riwayat sanggahan yang pernah Anda ajukan akan tampil di sini."
                />
              ) : (
                <ul className="space-y-3">
                  {objections.map((o) => {
                    const meta = OBJ_STATUS_META[o.status];
                    return (
                      <li key={o.id} className="rounded-lg border border-line px-4 py-3 dark:border-line-dark">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">{o.subject}</p>
                          <Badge tone={meta.tone}>{meta.label}</Badge>
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                          <Badge tone="gray">{STAGE_LABELS[o.stage]}</Badge>
                          <span>Diajukan {fmtDateTime(o.createdAt)}</span>
                          {o.respondedAt ? <span>Ditanggapi {fmtDateTime(o.respondedAt)}</span> : null}
                        </div>
                        <p className="mt-2 whitespace-pre-line text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                          {o.message}
                        </p>
                      </li>
                    );
                  })}
                </ul>
              )}
            </CardBody>
          </Card>
        </>
      )}
    </div>
  );
}
