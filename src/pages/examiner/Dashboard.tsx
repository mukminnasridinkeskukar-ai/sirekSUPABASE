/**
 * Dashboard Tim Penguji: statistik pengujian, rekap hasil per jadwal,
 * dan pintasan ke modul utama.
 */
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CalendarCheck2, ClipboardList, GraduationCap, LayoutList, NotebookPen, Star, Users,
} from 'lucide-react';
import { useAuth } from '../../lib/store';
import { BarChart } from '../../components/charts';
import {
  Button, Card, CardBody, CardHeader, EmptyState, ErrorState, Loading, PageIntro, StatCard,
} from '../../components/ui';
import type { ExaminerStats } from '../../lib/types';

export default function Dashboard() {
  const { ds } = useAuth();
  const [stats, setStats] = useState<ExaminerStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!ds) return;
    setLoading(true);
    setError('');
    try {
      const s = await ds.getExaminerStats();
      setStats(s);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat statistik.');
    } finally {
      setLoading(false);
    }
  }, [ds]);

  useEffect(() => {
    load();
  }, [load]);

  if (!ds || loading) return <Loading />;
  if (error) return <ErrorState message={error} onRetry={load} />;
  if (!stats) return <EmptyState title="Statistik belum tersedia" />;

  const passedChart = stats.scheduleRecap.map((r) => ({ label: r.label, value: r.passed }));

  return (
    <div className="space-y-5">
      <PageIntro
        title="Dashboard Tim Penguji"
        desc="Ringkasan bank soal, jadwal CBT, peserta, dan hasil pengujian."
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Bank Soal" value={stats.totalBanks} icon={<ClipboardList size={18} />} tone="teal" />
        <StatCard label="Total Soal" value={stats.totalQuestions} icon={<NotebookPen size={18} />} tone="sky" />
        <StatCard label="Jadwal Aktif" value={stats.activeSchedules} icon={<LayoutList size={18} />} tone="amber" sub="Terjadwal / Berlangsung" />
        <StatCard label="Jadwal Selesai" value={stats.completedSchedules} icon={<CalendarCheck2 size={18} />} tone="gray" />
        <StatCard label="Total Peserta" value={stats.participantsTotal} icon={<Users size={18} />} tone="purple" />
        <StatCard label="Lulus CBT" value={stats.participantsPassed} icon={<GraduationCap size={18} />} tone="green" />
        <StatCard
          label="Rata-rata Nilai"
          value={stats.avgScore}
          icon={<Star size={18} />}
          tone="blue"
          sub="Skala 0-100"
        />
        <Card className="flex flex-col justify-center gap-2 p-4">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Pintasan Cepat</p>
          <div className="flex flex-wrap gap-2">
            <Link to="/exam/banks">
              <Button size="sm" icon={<ClipboardList size={14} />}>Bank Soal</Button>
            </Link>
            <Link to="/exam/schedules">
              <Button size="sm" variant="secondary" icon={<LayoutList size={14} />}>Jadwal CBT</Button>
            </Link>
          </div>
        </Card>
      </div>

      <Card>
        <CardHeader
          title="Rekap Hasil per Jadwal CBT"
          desc="Batang menunjukkan jumlah peserta Lulus. Jumlah peserta Gagal tercantum pada teks di bawah."
        />
        <CardBody>
          {stats.scheduleRecap.length === 0 ? (
            <EmptyState
              title="Belum ada jadwal CBT"
              message="Buat jadwal CBT terlebih dahulu pada menu Jadwal & Peserta CBT."
              action={
                <Link to="/exam/schedules">
                  <Button size="sm" variant="secondary">Buka Jadwal CBT</Button>
                </Link>
              }
            />
          ) : (
            <div className="space-y-4">
              <BarChart data={passedChart} />
              <ul className="divide-y divide-line rounded-lg border border-line text-xs dark:divide-line-dark dark:border-line-dark">
                {stats.scheduleRecap.map((r) => (
                  <li key={r.label} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                    <span className="min-w-0 truncate font-medium text-slate-700 dark:text-slate-200" title={r.label}>
                      {r.label}
                    </span>
                    <span className="flex shrink-0 gap-3">
                      <span className="text-emerald-600 dark:text-emerald-400">Lulus: {r.passed}</span>
                      <span className="text-red-600 dark:text-red-400">Gagal: {r.failed}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
