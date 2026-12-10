/**
 * Lowongan Tersedia: grid kartu lowongan aktif + modal konfirmasi pendaftaran
 * + tabel ringkas "Pendaftaran Saya".
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { BadgeCheck, CheckCircle2 } from 'lucide-react';
import { useAuth } from '../../lib/store';
import { STAGE_LABELS } from '../../lib/stages';
import { DataTable } from '../../components/DataTable';
import type { Column } from '../../components/DataTable';
import {
  Alert, Badge, Button, Card, CardBody, CardHeader, EmptyState, ErrorState, Loading,
  Modal, PageIntro, Pagination, SearchInput, Select,
} from '../../components/ui';
import {
  ASSIGNMENT_META, closingInfo, errMsg, fmtDate, fmtDateTime, OVERALL_META, STAGE_STATUS_META, VACANCY_STATUS_META,
} from './helpers';
import type { Application, Vacancy } from '../../lib/types';

const PAGE_SIZE = 12;

export default function VacanciesPage() {
  const { ds } = useAuth();
  const [vacancies, setVacancies] = useState<Vacancy[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [assign, setAssign] = useState('all');
  const [myApps, setMyApps] = useState<Application[]>([]);
  const [loading, setLoading] = useState(true);
  const [appsLoading, setAppsLoading] = useState(true);
  const [error, setError] = useState('');

  const [applyTarget, setApplyTarget] = useState<Vacancy | null>(null);
  const [applying, setApplying] = useState(false);
  const [modalErr, setModalErr] = useState('');
  const [modalOk, setModalOk] = useState('');

  const skipFirstFilter = useRef(true);

  const loadVacancies = useCallback(
    async (p: number, s: string, a: string) => {
      if (!ds) return;
      setLoading(true);
      setError('');
      try {
        const res = await ds.listOpenVacancies({
          page: p,
          pageSize: PAGE_SIZE,
          search: s || undefined,
          filters: { assignmentType: a },
        });
        setVacancies(res.rows);
        setTotal(res.total);
        setPage(p);
      } catch (e) {
        setError(errMsg(e, 'Gagal memuat daftar lowongan.'));
      } finally {
        setLoading(false);
      }
    },
    [ds],
  );

  const loadMyApps = useCallback(async () => {
    if (!ds) return;
    setAppsLoading(true);
    try {
      setMyApps(await ds.listMyApplications());
    } catch {
      /* tabel riwayat dibiarkan kosong bila gagal; kartu lowongan tetap tampil */
    } finally {
      setAppsLoading(false);
    }
  }, [ds]);

  useEffect(() => {
    loadVacancies(1, '', 'all');
    loadMyApps();
  }, [loadVacancies, loadMyApps]);

  useEffect(() => {
    if (skipFirstFilter.current) {
      skipFirstFilter.current = false;
      return;
    }
    loadVacancies(1, search, assign);
  }, [search, assign, loadVacancies]);

  const appliedVacancyIds = new Set(myApps.map((a) => a.vacancyId));

  const confirmApply = async () => {
    if (!ds || !applyTarget) return;
    setApplying(true);
    setModalErr('');
    try {
      const created = await ds.applyToVacancy(applyTarget.id);
      setModalOk(
        `Pendaftaran berhasil. Nomor registrasi Anda: ${created.registrationNumber}. ` +
          'Segera lengkapi dokumen persyaratan pada menu Dokumen Saya.',
      );
      await Promise.all([loadVacancies(page, search, assign), loadMyApps()]);
    } catch (e) {
      setModalErr(errMsg(e, 'Gagal melakukan pendaftaran.'));
    } finally {
      setApplying(false);
    }
  };

  const appColumns: Column<Application>[] = [
    {
      key: 'reg',
      header: 'No. Registrasi',
      render: (a) => <span className="font-mono text-xs font-semibold">{a.registrationNumber}</span>,
    },
    {
      key: 'vacancy',
      header: 'Lowongan',
      render: (a) => (
        <div className="min-w-0">
          <p className="truncate font-medium">{a.vacancyTitle}</p>
          <p className="text-xs text-slate-400">{a.vacancyCode}</p>
        </div>
      ),
    },
    { key: 'instansi', header: 'Instansi', hideOnMobile: true, render: (a) => a.institutionName },
    {
      key: 'tahap',
      header: 'Tahap',
      render: (a) => (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs">{STAGE_LABELS[a.stage]}</span>
          <Badge tone={STAGE_STATUS_META[a.stageStatus].tone}>{STAGE_STATUS_META[a.stageStatus].label}</Badge>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status Akhir',
      render: (a) => <Badge tone={OVERALL_META[a.overallStatus].tone}>{OVERALL_META[a.overallStatus].label}</Badge>,
    },
    {
      key: 'tanggal',
      header: 'Tanggal Daftar',
      hideOnMobile: true,
      render: (a) => fmtDateTime(a.submittedAt ?? a.createdAt),
    },
  ];

  return (
    <div className="space-y-4">
      <PageIntro title="Lowongan Tersedia" desc="Daftar lowongan aktif pada periode rekrutmen berjalan." />

      {error ? <Alert tone="error" onClose={() => setError('')}>{error}</Alert> : null}

      {/* Filter */}
      <Card className="p-3">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder="Cari nama jabatan atau kode lowongan..."
            className="flex-1"
          />
          <Select value={assign} onChange={(e) => setAssign(e.target.value)} className="sm:w-56" aria-label="Jenis penugasan">
            <option value="all">Semua Jenis Penugasan</option>
            <option value="umum">Umum</option>
            <option value="pkd">PKD (Khusus Daerah)</option>
          </Select>
        </div>
      </Card>

      {/* Grid lowongan */}
      {loading && vacancies.length === 0 ? (
        <Loading label="Memuat lowongan..." />
      ) : vacancies.length === 0 && !loading ? (
        <Card>
          <EmptyState
            title="Tidak ada lowongan yang cocok"
            message="Belum ada lowongan aktif sesuai kata kunci atau filter. Coba ubah pencarian Anda."
          />
        </Card>
      ) : (
        <>
          <div className={`grid gap-4 transition-opacity md:grid-cols-2 xl:grid-cols-3 ${loading ? 'opacity-60' : ''}`}>
            {vacancies.map((v) => {
              const closing = closingInfo(v.closeDate);
              const applied = appliedVacancyIds.has(v.id);
              return (
                <Card key={v.id} className="flex flex-col gap-2.5 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="text-sm font-bold leading-snug text-slate-800 dark:text-slate-100">{v.title}</h3>
                      <p className="mt-0.5 font-mono text-xs text-slate-400">{v.code}</p>
                    </div>
                    <Badge tone={VACANCY_STATUS_META[v.status].tone}>{VACANCY_STATUS_META[v.status].label}</Badge>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge tone={ASSIGNMENT_META[v.assignmentType].tone}>{ASSIGNMENT_META[v.assignmentType].label}</Badge>
                    <Badge tone="blue">Kuota: {v.quota}</Badge>
                    <Badge tone="blue">Pendaftar: {v.applicantCount}</Badge>
                    {v.requiresStr ? <Badge tone="teal">Wajib STR</Badge> : null}
                    {v.requiresPkd ? <Badge tone="teal">Dokumen PKD</Badge> : null}
                    <Badge tone="gray">{v.educationLevel}</Badge>
                  </div>

                  <div className="space-y-0.5 text-xs text-slate-600 dark:text-slate-300">
                    <p className="font-medium">
                      {v.institutionName} <span className="text-slate-400">({v.institutionCode})</span>
                    </p>
                    <p>Periode: {v.periodName}</p>
                    <p>
                      Pendaftaran: {fmtDate(v.openDate)} s.d. {fmtDate(v.closeDate)}
                    </p>
                  </div>

                  <div>
                    <Badge tone={closing.tone}>{closing.text}</Badge>
                  </div>

                  {v.description ? (
                    <p className="line-clamp-3 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                      {v.description}
                    </p>
                  ) : null}

                  <div className="mt-auto pt-1">
                    {applied ? (
                      <Button variant="secondary" className="w-full" disabled icon={<CheckCircle2 size={14} />}>
                        Sudah Terdaftar
                      </Button>
                    ) : (
                      <Button className="w-full" onClick={() => { setApplyTarget(v); setModalErr(''); setModalOk(''); }}>
                        Daftar
                      </Button>
                    )}
                  </div>
                </Card>
              );
            })}
          </div>
          <Pagination page={page} pageSize={PAGE_SIZE} total={total} onPage={(p) => loadVacancies(p, search, assign)} />
        </>
      )}

      {/* Pendaftaran Saya */}
      <Card>
        <CardHeader
          title="Pendaftaran Saya"
          desc="Riwayat pendaftaran lowongan beserta status tahapan saat ini."
          action={<BadgeCheck size={16} className="text-brand-600 dark:text-brand-400" />}
        />
        <CardBody className="pt-0">
          <DataTable
            columns={appColumns}
            rows={myApps}
            loading={appsLoading}
            empty={
              <EmptyState
                title="Anda belum mendaftar lowongan"
                message="Pilih salah satu lowongan di atas untuk memulai pendaftaran."
              />
            }
          />
        </CardBody>
      </Card>

      {/* Modal konfirmasi pendaftaran */}
      <Modal
        open={applyTarget !== null}
        onClose={() => setApplyTarget(null)}
        title="Konfirmasi Pendaftaran"
        footer={
          modalOk ? (
            <Button onClick={() => setApplyTarget(null)}>Selesai</Button>
          ) : (
            <>
              <Button variant="secondary" onClick={() => setApplyTarget(null)} disabled={applying}>
                Batal
              </Button>
              <Button onClick={confirmApply} loading={applying}>
                Konfirmasi Pendaftaran
              </Button>
            </>
          )
        }
      >
        {applyTarget ? (
          <div className="space-y-3">
            {modalErr ? <Alert tone="error" onClose={() => setModalErr('')}>{modalErr}</Alert> : null}
            {modalOk ? <Alert tone="success">{modalOk}</Alert> : null}
            {!modalOk ? (
              <>
                <div className="rounded-lg border border-line px-4 py-3 dark:border-line-dark">
                  <p className="text-sm font-bold text-slate-800 dark:text-slate-100">{applyTarget.title}</p>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    {applyTarget.code} - {applyTarget.institutionName} ({applyTarget.institutionCode})
                  </p>
                  <dl className="mt-3 grid gap-1.5 text-xs text-slate-600 dark:text-slate-300">
                    <div className="flex justify-between gap-3">
                      <dt>Jenis Penugasan</dt>
                      <dd className="font-semibold">{ASSIGNMENT_META[applyTarget.assignmentType].label}</dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt>Kuota</dt>
                      <dd className="font-semibold">{applyTarget.quota} orang</dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt>Jenjang Pendidikan</dt>
                      <dd className="font-semibold text-right">{applyTarget.educationLevel}</dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt>Periode</dt>
                      <dd className="font-semibold text-right">{applyTarget.periodName}</dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt>Batas Pendaftaran</dt>
                      <dd className="font-semibold">{fmtDate(applyTarget.closeDate)}</dd>
                    </div>
                    {applyTarget.requiresStr || applyTarget.requiresPkd ? (
                      <div className="flex justify-between gap-3">
                        <dt>Syarat Khusus</dt>
                        <dd className="font-semibold text-right">
                          {[
                            applyTarget.requiresStr ? 'Wajib STR' : null,
                            applyTarget.requiresPkd ? 'Dokumen PKD' : null,
                          ]
                            .filter(Boolean)
                            .join(', ')}
                        </dd>
                      </div>
                    ) : null}
                  </dl>
                </div>
                <Alert tone="warning">
                  Pastikan biodata dan dokumen persyaratan telah lengkap. Pendaftaran dengan data tidak sesuai
                  berkas dapat ditolak saat verifikasi.
                </Alert>
              </>
            ) : null}
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
