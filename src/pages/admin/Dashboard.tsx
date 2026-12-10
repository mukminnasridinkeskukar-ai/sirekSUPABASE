/**
 * Dashboard Super Admin: statistik global, corong seleksi, pendaftar per
 * lowongan, dan aktivitas sistem terbaru dari audit log.
 */
import { useEffect, useState } from 'react';
import {
  ClipboardList, FileSearch, GraduationCap, LayoutList, MessagesSquare, RefreshCw, ShieldCheck, UserCircle, Users,
} from 'lucide-react';
import { useAuth } from '../../lib/store';
import { ROLES } from '../../lib/rbac';
import { BarChart, FunnelChart } from '../../components/charts';
import {
  Button, Card, CardBody, CardHeader, EmptyState, ErrorState, Loading, PageIntro, StatCard,
} from '../../components/ui';
import type { AdminStats, RoleId } from '../../lib/types';

function fmtDateTime(v?: string): string {
  if (!v) return '-';
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return v;
  return d.toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' });
}

export default function Dashboard() {
  const { ds } = useAuth();
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!ds) return;
    let alive = true;
    setLoading(true);
    setError('');
    ds.getAdminStats()
      .then((s) => { if (alive) setStats(s); })
      .catch((e) => { if (alive) setError(e instanceof Error ? e.message : 'Gagal memuat statistik dashboard.'); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [ds, reloadKey]);

  const reload = () => setReloadKey((k) => k + 1);

  return (
    <div className="space-y-5">
      <PageIntro
        title="Dashboard Super Admin"
        desc="Ringkasan aktivitas rekrutmen kesehatan di seluruh sistem."
        action={
          <Button variant="secondary" size="sm" icon={<RefreshCw size={14} />} onClick={reload}>
            Muat ulang
          </Button>
        }
      />

      {error ? <ErrorState message={error} onRetry={reload} /> : null}

      {loading ? (
        <Card>
          <Loading />
        </Card>
      ) : stats ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard label="Total Pelamar" value={stats.totalApplicants} icon={<Users size={18} />} tone="teal" />
            <StatCard label="Total Lowongan" value={stats.totalVacancies} icon={<LayoutList size={18} />} tone="blue" />
            <StatCard label="Total Pengguna" value={stats.totalUsers} icon={<UserCircle size={18} />} tone="purple" />
            <StatCard label="Dokumen Menunggu Verifikasi" value={stats.pendingDocuments} icon={<FileSearch size={18} />} tone="amber" />
            <StatCard label="Peserta CBT" value={stats.examParticipants} icon={<ClipboardList size={18} />} tone="sky" />
            <StatCard label="Peserta Wawancara" value={stats.interviewParticipants} icon={<MessagesSquare size={18} />} tone="purple" />
            <StatCard label="Tingkat Kelulusan" value={`${stats.graduationRate}%`} icon={<GraduationCap size={18} />} tone="green" />
            <StatCard label="Lolos Verifikasi" value={stats.passedVerification} icon={<ShieldCheck size={18} />} tone="teal" />
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader title="Corong Seleksi" desc="Jumlah peserta pada setiap tahapan seleksi." />
              <CardBody>
                {stats.stageFunnel.length === 0 ? (
                  <EmptyState title="Belum ada data corong" message="Corong seleksi terisi setelah ada pendaftar." />
                ) : (
                  <FunnelChart data={stats.stageFunnel} />
                )}
              </CardBody>
            </Card>
            <Card>
              <CardHeader title="Pendaftar per Lowongan" desc="Lowongan dengan pendaftar terbanyak." />
              <CardBody>
                {stats.vacanciesTop.length === 0 ? (
                  <EmptyState title="Belum ada pendaftar" message="Data pendaftar per lowongan muncul di sini." />
                ) : (
                  <BarChart data={stats.vacanciesTop.slice(0, 10)} />
                )}
              </CardBody>
            </Card>
          </div>

          <Card>
            <CardHeader title="Aktivitas Sistem Terbaru" desc="Delapan aktivitas terakhir yang tercatat pada audit log." />
            <CardBody>
              {stats.recentActivity.length === 0 ? (
                <EmptyState title="Belum ada aktivitas" message="Aktivitas pengguna akan tercatat di sini." />
              ) : (
                <ul className="divide-y divide-line dark:divide-line-dark">
                  {stats.recentActivity.map((a) => (
                    <li key={a.id} className="flex flex-wrap items-start justify-between gap-2 py-2.5 first:pt-0 last:pb-0">
                      <div className="min-w-0">
                        <p className="flex flex-wrap items-center gap-2 text-sm font-medium text-slate-800 dark:text-slate-100">
                          {a.actorName}
                          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-500 dark:bg-slate-800 dark:text-slate-300">
                            {ROLES[a.actorRole as RoleId]?.label ?? a.actorRole}
                          </span>
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{a.summary}</p>
                      </div>
                      <span className="shrink-0 text-[10px] text-slate-400">{fmtDateTime(a.createdAt)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </CardBody>
          </Card>
        </>
      ) : !error ? (
        <EmptyState title="Statistik belum tersedia" message="Data akan muncul setelah ada aktivitas rekrutmen." />
      ) : null}
    </div>
  );
}
