/**
 * Dashboard Eksekutif Kepala Dinas: statistik seluruh tahapan seleksi,
 * corong tahapan (funnel), dan rekapitulasi pendaftar per lowongan.
 */
import { useCallback, useEffect, useState } from 'react';
import {
  ClipboardCheck, ClipboardList, FileText, GraduationCap, ShieldCheck,
  Stethoscope, Target, TrendingUp, Users,
} from 'lucide-react';
import { useAuth } from '../../lib/store';
import { Card, CardBody, CardHeader, ErrorState, Loading, PageIntro, StatCard } from '../../components/ui';
import { FunnelChart } from '../../components/charts';
import type { HeadStats } from '../../lib/types';

export default function Dashboard() {
  const { ds } = useAuth();
  const [stats, setStats] = useState<HeadStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!ds) return;
    setLoading(true);
    setError(null);
    try {
      setStats(await ds.getHeadStats());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat statistik eksekutif.');
    } finally {
      setLoading(false);
    }
  }, [ds]);

  useEffect(() => { void load(); }, [load]);

  if (loading && !stats) return <Loading />;
  if (error && !stats) return <ErrorState message={error} onRetry={() => void load()} />;
  if (!stats) return null;

  const statItems = [
    { label: 'Total Pendaftar', value: stats.totalApplicants, icon: <Users size={18} />, tone: 'teal' as const },
    { label: 'Total Lowongan', value: stats.totalVacancies, icon: <FileText size={18} />, tone: 'blue' as const },
    { label: 'Total Kuota', value: stats.quotaTotal, icon: <Target size={18} />, tone: 'purple' as const },
    { label: 'Lolos Verifikasi', value: stats.passedVerification, icon: <ShieldCheck size={18} />, tone: 'green' as const },
    { label: 'Peserta CBT', value: stats.examParticipants, icon: <ClipboardList size={18} />, tone: 'sky' as const },
    { label: 'Lulus CBT', value: stats.examPassed, icon: <ClipboardCheck size={18} />, tone: 'green' as const },
    { label: 'Peserta Wawancara', value: stats.interviewParticipants, icon: <Users size={18} />, tone: 'purple' as const },
    { label: 'Sehat', value: stats.healthPassed, icon: <Stethoscope size={18} />, tone: 'green' as const },
    { label: 'Hasil Akhir Lulus', value: stats.finalPassed, icon: <GraduationCap size={18} />, tone: 'green' as const },
    { label: 'Dipublikasi', value: stats.publishedCount, icon: <FileText size={18} />, tone: 'teal' as const },
    { label: 'Tingkat Kelulusan', value: `${stats.graduationRate}%`, icon: <TrendingUp size={18} />, tone: 'amber' as const },
  ];

  return (
    <div className="space-y-5">
      <PageIntro
        title="Dashboard Eksekutif"
        desc="Ringkasan menyeluruh proses rekrutmen pada periode berjalan."
      />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {statItems.map((s) => (
          <StatCard key={s.label} label={s.label} value={s.value} icon={s.icon} tone={s.tone} />
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader
            title="Corong Tahapan Seleksi"
            desc="Jumlah pelamar yang tersisa pada setiap tahapan."
          />
          <CardBody className="p-4">
            <FunnelChart data={stats.stageFunnel} />
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title="Rekapitulasi per Lowongan"
            desc="Perbandingan jumlah pendaftar terhadap kuota setiap lowongan."
          />
          <CardBody className="max-h-96 overflow-y-auto p-0">
            <table className="w-full border-collapse">
              <thead>
                <tr className="border-b border-line dark:border-line-dark">
                  <th className="th">Lowongan</th>
                  <th className="th text-right">Pendaftar</th>
                  <th className="th text-right">Kuota</th>
                  <th className="th text-right">Rasio</th>
                </tr>
              </thead>
              <tbody>
                {stats.vacancyRecap.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-6 text-center text-sm text-slate-400">
                      Belum ada data lowongan.
                    </td>
                  </tr>
                ) : (
                  stats.vacancyRecap.map((v) => (
                    <tr
                      key={v.label}
                      className="border-b border-line/70 transition-colors last:border-0 hover:bg-slate-50 dark:border-line-dark/70 dark:hover:bg-slate-800/50"
                    >
                      <td className="td max-w-[240px] truncate" title={v.label}>{v.label}</td>
                      <td className="td text-right tabular-nums">{v.applicants}</td>
                      <td className="td text-right tabular-nums">{v.quota}</td>
                      <td className="td text-right tabular-nums">
                        {v.quota > 0 ? `${Math.round((v.applicants / v.quota) * 100)}%` : '-'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
