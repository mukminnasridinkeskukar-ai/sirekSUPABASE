/**
 * Dashboard Pelamar: sambutan, alur seleksi 9 tahap, ringkasan dokumen,
 * jadwal terdekat, pengumuman, dan pintasan menu.
 */
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle, CalendarDays, Check, FileText, FileUp, FileX, GraduationCap, LayoutList,
  MapPin, Megaphone, ShieldCheck, X,
} from 'lucide-react';
import { useAuth } from '../../lib/store';
import {
  Alert, Badge, Button, Card, CardBody, CardHeader, EmptyState, ErrorState, Loading, PageIntro, StatCard,
} from '../../components/ui';
import { errMsg, fmtDateTime, OVERALL_META, STAGE_STATUS_META } from './helpers';
import type { ApplicantDashboard } from '../../lib/types';

const SCHEDULE_TYPE_LABEL: Record<'cbt' | 'health' | 'interview', string> = {
  cbt: 'Computer Based Test (CBT)',
  health: 'Tes Kesehatan',
  interview: 'Wawancara',
};

export default function DashboardPage() {
  const { user, ds } = useAuth();
  const navigate = useNavigate();
  const [data, setData] = useState<ApplicantDashboard | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!ds) return;
    setLoading(true);
    setError('');
    try {
      setData(await ds.getApplicantDashboard());
    } catch (e) {
      setError(errMsg(e, 'Gagal memuat dashboard.'));
    } finally {
      setLoading(false);
    }
  }, [ds]);

  useEffect(() => {
    load();
  }, [load]);

  if (loading && !data) return <Loading label="Memuat dashboard..." />;
  if (!data) return <ErrorState message={error || 'Gagal memuat dashboard.'} onRetry={load} />;

  const app = data.application;
  const sum = data.documentSummary;
  const schedule = data.upcomingSchedule;

  return (
    <div className="space-y-4">
      <PageIntro title="Dashboard Pelamar" desc="Pantau progres seleksi, dokumen, dan jadwal Anda." />
      {error ? <Alert tone="error" onClose={() => setError('')}>{error}</Alert> : null}

      {/* Kartu sambutan */}
      <div className="card overflow-hidden">
        <div className="bg-gradient-to-r from-brand-700 via-brand-600 to-brand-500 px-5 py-6 text-white">
          <p className="text-xs font-medium uppercase tracking-wider opacity-80">Selamat datang di SIREK</p>
          <h3 className="mt-1 text-xl font-bold">{user?.fullName ?? 'Pelamar'}</h3>
          {app ? (
            <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
              <span className="rounded-lg bg-white/20 px-2.5 py-1 font-mono text-xs font-semibold">
                {app.registrationNumber}
              </span>
              <span className="font-medium">
                {app.vacancyTitle} - {app.institutionName}
              </span>
              <span className="rounded-full bg-white/20 px-2.5 py-0.5 text-xs font-semibold">
                {OVERALL_META[app.overallStatus].label}
              </span>
            </div>
          ) : (
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <p className="text-sm opacity-90">
                Anda belum mendaftar lowongan. Pilih lowongan yang tersedia dan lengkapi dokumen persyaratan.
              </p>
              <Button
                variant="outline"
                onClick={() => navigate('/app/vacancies')}
                icon={<LayoutList size={15} />}
              >
                Lihat Lowongan
              </Button>
            </div>
          )}
        </div>
      </div>

      {/* Pintasan */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Button variant="secondary" onClick={() => navigate('/app/vacancies')} icon={<LayoutList size={15} />}>
          Lowongan Tersedia
        </Button>
        <Button variant="secondary" onClick={() => navigate('/app/documents')} icon={<FileUp size={15} />}>
          Dokumen Saya
        </Button>
        <Button variant="secondary" onClick={() => navigate('/app/result')} icon={<GraduationCap size={15} />}>
          Hasil Seleksi
        </Button>
      </div>

      {/* Alur seleksi */}
      <Card>
        <CardHeader
          title="Alur Seleksi"
          desc="Posisi Anda pada 9 tahapan seleksi SIREK."
          action={app ? <Badge tone={OVERALL_META[app.overallStatus].tone}>{OVERALL_META[app.overallStatus].label}</Badge> : undefined}
        />
        <CardBody>
          {app ? (
            <div className="grid grid-cols-3 gap-x-1 gap-y-4 sm:grid-cols-5 lg:grid-cols-9">
              {data.timeline.map((t, i) => {
                const isCurrent = t.stage === app.stage;
                const failed = t.status === 'failed';
                const passed = t.status === 'passed' && !isCurrent;
                const circleCls = failed
                  ? 'bg-red-500 text-white'
                  : passed
                    ? 'bg-emerald-500 text-white'
                    : isCurrent
                      ? 'bg-brand-600 text-white ring-4 ring-brand-200 dark:ring-brand-900/50'
                      : 'bg-slate-200 text-slate-500 dark:bg-slate-800 dark:text-slate-400';
                const icon: ReactNode =
                  failed ? <X size={13} /> : passed ? <Check size={13} /> : <span className="text-[11px] font-bold">{i + 1}</span>;
                const labelCls = failed
                  ? 'text-red-600 dark:text-red-400'
                  : isCurrent
                    ? 'font-semibold text-brand-700 dark:text-brand-300'
                    : passed
                      ? 'text-slate-600 dark:text-slate-300'
                      : 'text-slate-400 dark:text-slate-500';
                return (
                  <div key={t.stage} className="flex flex-col items-center gap-1.5 text-center">
                    <div className={`flex h-9 w-9 items-center justify-center rounded-full ${circleCls}`}>{icon}</div>
                    <p className={`text-[11px] leading-tight ${labelCls}`}>{t.label}</p>
                    {isCurrent ? (
                      <Badge tone={STAGE_STATUS_META[app.stageStatus].tone}>
                        {STAGE_STATUS_META[app.stageStatus].label}
                      </Badge>
                    ) : null}
                  </div>
                );
              })}
            </div>
          ) : (
            <EmptyState
              icon={<LayoutList size={34} />}
              title="Belum ada pendaftaran"
              message="Alur seleksi akan tampil setelah Anda mendaftar pada salah satu lowongan."
              action={<Button size="sm" onClick={() => navigate('/app/vacancies')}>Daftar Lowongan</Button>}
            />
          )}
        </CardBody>
      </Card>

      {/* Ringkasan dokumen */}
      <div>
        <h3 className="mb-2 text-sm font-bold text-slate-700 dark:text-slate-200">Ringkasan Dokumen</h3>
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          <StatCard label="Total Dokumen" value={sum.total} tone="teal" icon={<FileText size={18} />} />
          <StatCard label="Terverifikasi" value={sum.verified} tone="green" icon={<ShieldCheck size={18} />} />
          <StatCard label="Perlu Perbaikan" value={sum.fixRequired} tone="amber" icon={<AlertTriangle size={18} />} />
          <StatCard label="Ditolak" value={sum.rejected} tone="red" icon={<FileX size={18} />} />
        </div>
        {sum.fixRequired + sum.rejected > 0 && app ? (
          <div className="mt-3">
            <Alert tone="warning">
              Terdapat dokumen yang perlu diperbaiki atau ditolak. Buka menu Dokumen Saya untuk mengunggah ulang
              sesuai catatan verifikator.
            </Alert>
          </div>
        ) : null}
      </div>

      {/* Jadwal terdekat + pengumuman */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="Jadwal Terdekat" desc="Jadwal seleksi berikutnya yang wajib Anda hadiri." />
          <CardBody>
            {schedule ? (
              <div className="space-y-3">
                <Badge tone="teal">{SCHEDULE_TYPE_LABEL[schedule.type]}</Badge>
                <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">{schedule.title}</p>
                <div className="flex items-start gap-2 text-sm text-slate-600 dark:text-slate-300">
                  <CalendarDays size={15} className="mt-0.5 shrink-0 text-brand-600 dark:text-brand-400" />
                  <span>{schedule.at ? fmtDateTime(schedule.at) : 'Waktu akan diumumkan'}</span>
                </div>
                <div className="flex items-start gap-2 text-sm text-slate-600 dark:text-slate-300">
                  <MapPin size={15} className="mt-0.5 shrink-0 text-brand-600 dark:text-brand-400" />
                  <span>{schedule.location || 'Lokasi akan diumumkan'}</span>
                </div>
              </div>
            ) : (
              <EmptyState
                icon={<CalendarDays size={34} />}
                title="Belum ada jadwal terdekat"
                message="Jadwal CBT, tes kesehatan, atau wawancara akan muncul di sini setelah ditetapkan panitia."
              />
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Pengumuman" desc="Informasi resmi untuk pelamar." />
          <CardBody className="max-h-96 overflow-y-auto">
            {data.announcements.length === 0 ? (
              <EmptyState icon={<Megaphone size={34} />} title="Belum ada pengumuman" />
            ) : (
              <ul className="space-y-3">
                {data.announcements.map((a) => (
                  <li key={a.id} className="rounded-lg border border-line px-4 py-3 dark:border-line-dark">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="flex items-center gap-1.5 text-sm font-semibold text-slate-800 dark:text-slate-100">
                        <Megaphone size={14} className="shrink-0 text-brand-600 dark:text-brand-400" />
                        {a.title}
                      </p>
                      <span className="text-[10px] text-slate-400">
                        {fmtDateTime(a.publishedAt ?? a.createdAt)}
                      </span>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">{a.body}</p>
                  </li>
                ))}
              </ul>
            )}
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
