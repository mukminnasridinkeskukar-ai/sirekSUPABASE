/**
 * Dashboard VERIFIKATOR BERKAS: statistik antrian verifikasi, grafik antrian
 * per lowongan, dan pintasan cepat ke halaman proses utama.
 * Data hanya via DataSource (ds.getVerifierStats) — tanpa akses langsung.
 */
import { CheckCircle2, Clock, FileSearch, FileWarning, Gavel, ListChecks, XCircle } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../lib/store';
import { BarChart } from '../../components/charts';
import {
  Button, Card, CardBody, CardHeader, EmptyState, ErrorState, Loading, PageIntro, StatCard,
} from '../../components/ui';
import type { VerifierStats } from '../../lib/types';
import { useAsync } from './helpers';

export default function Dashboard() {
  const { ds } = useAuth();
  const navigate = useNavigate();

  const { data: stats, loading, error, reload } = useAsync<VerifierStats | null>(
    async () => (ds ? ds.getVerifierStats() : null),
    [ds],
  );

  if (!ds) return <Loading />;

  if (error) {
    return (
      <div className="space-y-4">
        <PageIntro title="Dashboard Verifikator" desc="Ringkasan antrian verifikasi berkas dan sanggahan masuk." />
        <Card>
          <ErrorState message={error} onRetry={reload} />
        </Card>
      </div>
    );
  }

  const v = (n: number | undefined) => (loading && !stats ? '-' : n ?? 0);

  return (
    <div className="space-y-5">
      <PageIntro
        title="Dashboard Verifikator"
        desc="Ringkasan antrian verifikasi berkas dan sanggahan masuk."
        action={
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => navigate('/verify/applicants')} icon={<ListChecks size={15} />}>
              Proses Antrian
            </Button>
            <Button variant="secondary" onClick={() => navigate('/verify/objections')} icon={<Gavel size={15} />}>
              Sanggahan
            </Button>
          </div>
        }
      />

      {/* Statistik utama */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-3">
        <StatCard
          label="Antrian Menunggu"
          value={v(stats?.pendingQueue)}
          sub="dokumen berstatus Diunggah"
          icon={<Clock size={18} />}
          tone="amber"
        />
        <StatCard
          label="Ditinjau Hari Ini"
          value={v(stats?.reviewedToday)}
          sub="keputusan verifikasi hari ini"
          icon={<FileSearch size={18} />}
          tone="sky"
        />
        <StatCard
          label="Disetujui"
          value={v(stats?.approvedDocs)}
          sub="dokumen terverifikasi"
          icon={<CheckCircle2 size={18} />}
          tone="green"
        />
        <StatCard
          label="Ditolak"
          value={v(stats?.rejectedDocs)}
          sub="dokumen ditolak"
          icon={<XCircle size={18} />}
          tone="red"
        />
        <StatCard
          label="Perlu Perbaikan"
          value={v(stats?.fixRequiredDocs)}
          sub="dokumen diminta perbaikan"
          icon={<FileWarning size={18} />}
          tone="purple"
        />
        <StatCard
          label="Sanggahan Terbuka"
          value={v(stats?.objectionsOpen)}
          sub="terkirim / sedang ditinjau"
          icon={<Gavel size={18} />}
          tone="teal"
        />
      </div>

      {/* Grafik antrian per lowongan */}
      <Card>
        <CardHeader
          title="Antrian Menunggu per Lowongan"
          desc="Jumlah dokumen berstatus Diunggah yang menunggu verifikasi, dikelompokkan per kode lowongan."
        />
        <CardBody>
          {loading && !stats ? (
            <Loading label="Memuat grafik..." />
          ) : stats && stats.queueByVacancy.length > 0 ? (
            <BarChart data={stats.queueByVacancy} />
          ) : (
            <EmptyState
              title="Antrian kosong"
              message="Tidak ada dokumen yang menunggu verifikasi saat ini."
            />
          )}
        </CardBody>
      </Card>
    </div>
  );
}
