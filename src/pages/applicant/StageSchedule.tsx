/**
 * Komponen bersama halaman tahap berjadwal (CBT, Tes Kesehatan, Wawancara):
 * kartu jadwal terdekat dari ds.getApplicantDashboard() + kartu hasil tahap
 * dari ds.getMyResults() yang difilter per tahap.
 */
import { useCallback, useEffect, useState } from 'react';
import { CalendarDays, Clock, MapPin } from 'lucide-react';
import { useAuth } from '../../lib/store';
import {
  Alert, Badge, Card, CardBody, CardHeader, EmptyState, ErrorState, Loading, PageIntro,
} from '../../components/ui';
import { errMsg, fmtDateTime, fmtScore } from './helpers';
import type { ApplicantDashboard, SelectionResult } from '../../lib/types';

export interface StageScheduleCopy {
  stage: 'cbt' | 'health' | 'interview';
  pageTitle: string;
  pageDesc: string;
  stageBadge: string;
  scheduleCardTitle: string;
  scheduleDesc: string;
  emptySchedule: string;
  emptyScheduleHint: string;
  resultCardTitle: string;
  resultDesc: string;
  emptyResult: string;
  infoText: string;
}

export function StageScheduleView({ copy }: { copy: StageScheduleCopy }) {
  const { ds } = useAuth();
  const [dash, setDash] = useState<ApplicantDashboard | null>(null);
  const [results, setResults] = useState<SelectionResult[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!ds) return;
    setLoading(true);
    setError('');
    try {
      const [d, r] = await Promise.all([ds.getApplicantDashboard(), ds.getMyResults()]);
      setDash(d);
      setResults(r.filter((x) => x.stage === copy.stage));
    } catch (e) {
      setError(errMsg(e, 'Gagal memuat data jadwal dan hasil.'));
    } finally {
      setLoading(false);
    }
  }, [ds, copy.stage]);

  useEffect(() => {
    load();
  }, [load]);

  const schedule =
    dash?.upcomingSchedule && dash.upcomingSchedule.type === copy.stage ? dash.upcomingSchedule : undefined;
  const app = dash?.application;

  return (
    <div className="space-y-4">
      <PageIntro
        title={copy.pageTitle}
        desc={copy.pageDesc}
        action={app ? <Badge tone="teal">{copy.stageBadge}</Badge> : undefined}
      />

      {loading ? (
        <Loading label="Memuat jadwal dan hasil..." />
      ) : error ? (
        <ErrorState message={error} onRetry={load} />
      ) : (
        <>
          {dash && !dash.hasApplication ? (
            <Alert tone="info">
              Anda belum mendaftar lowongan. Jadwal seleksi akan muncul setelah Anda mendaftar pada menu
              Lowongan Tersedia.
            </Alert>
          ) : null}
          <div className="grid gap-4 lg:grid-cols-2">
            {/* Jadwal terdekat */}
            <Card>
              <CardHeader title={copy.scheduleCardTitle} desc={copy.scheduleDesc} />
              <CardBody>
                {schedule ? (
                  <div className="space-y-3">
                    <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">{schedule.title}</p>
                    <div className="flex items-start gap-2 text-sm text-slate-600 dark:text-slate-300">
                      <CalendarDays size={15} className="mt-0.5 shrink-0 text-brand-600 dark:text-brand-400" />
                      <span>{schedule.at ? fmtDateTime(schedule.at) : 'Waktu akan diumumkan'}</span>
                    </div>
                    <div className="flex items-start gap-2 text-sm text-slate-600 dark:text-slate-300">
                      <MapPin size={15} className="mt-0.5 shrink-0 text-brand-600 dark:text-brand-400" />
                      <span>{schedule.location || 'Lokasi akan diumumkan'}</span>
                    </div>
                    {schedule.at ? (
                      <p className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                        <Clock size={13} />
                        Datang minimal 30 menit sebelum waktu tertera dan bawa kartu identitas.
                      </p>
                    ) : null}
                  </div>
                ) : (
                  <EmptyState icon={<CalendarDays size={34} />} title={copy.emptySchedule} message={copy.emptyScheduleHint} />
                )}
              </CardBody>
            </Card>

            {/* Hasil tahap */}
            <Card>
              <CardHeader title={copy.resultCardTitle} desc={copy.resultDesc} />
              <CardBody>
                {results.length === 0 ? (
                  <EmptyState title={copy.emptyResult} />
                ) : (
                  <ul className="space-y-3">
                    {results.map((r) => (
                      <li
                        key={r.id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line px-4 py-3 dark:border-line-dark"
                      >
                        <div>
                          <p className="text-xs text-slate-500 dark:text-slate-400">Nilai</p>
                          <p className="text-2xl font-bold text-slate-800 dark:text-slate-100">{fmtScore(r.score)}</p>
                          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                            Diinput {fmtDateTime(r.createdAt)}
                          </p>
                        </div>
                        <div className="text-right">
                          <Badge tone={r.passed ? 'green' : 'red'}>{r.passed ? 'Lulus' : 'Tidak Lulus'}</Badge>
                          <p className="mt-1.5 text-[10px] text-slate-400">
                            {r.publishedAt ? `Dipublikasi ${fmtDateTime(r.publishedAt)}` : 'Belum dipublikasi'}
                          </p>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
                <div className="mt-3">
                  <Alert tone="info">{copy.infoText}</Alert>
                </div>
              </CardBody>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
