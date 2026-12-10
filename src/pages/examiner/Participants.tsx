/**
 * Peserta Jadwal CBT (rute schedules/:scheduleId): kehadiran, input nilai,
 * tambah peserta dari kandidat lolos verifikasi/CBT, dan keluarkan peserta.
 */
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ChevronLeft, MapPin, UserMinus, UserPlus, Users } from 'lucide-react';
import { useAuth } from '../../lib/store';
import { DataTable, type Column } from '../../components/DataTable';
import {
  Alert, Button, Card, CardBody, CardHeader, ConfirmDialog, EmptyState, ErrorState, Field, Input, Loading,
  Modal, PageIntro,
} from '../../components/ui';
import {
  PresenceBadge, ScheduleStatusBadge, errMessage, formatDateTime,
} from './helpers';
import type { Application, ExamParticipant, ExamSchedule } from '../../lib/types';

const PAGE_SIZE = 10;

export default function Participants() {
  const { scheduleId } = useParams<{ scheduleId: string }>();
  const { ds } = useAuth();

  /* Header jadwal */
  const [schedule, setSchedule] = useState<ExamSchedule | null>(null);
  const [scheduleError, setScheduleError] = useState('');
  const [passingGrade, setPassingGrade] = useState(60);

  /* Daftar peserta */
  const [rows, setRows] = useState<ExamParticipant[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  /* Kehadiran */
  const [presenceBusyId, setPresenceBusyId] = useState<string | null>(null);

  /* Input nilai */
  const [scoreTarget, setScoreTarget] = useState<ExamParticipant | null>(null);
  const [scoreValue, setScoreValue] = useState('');
  const [scoreError, setScoreError] = useState('');
  const [savingScore, setSavingScore] = useState(false);

  /* Tambah peserta */
  const [addOpen, setAddOpen] = useState(false);
  const [candidates, setCandidates] = useState<Application[]>([]);
  const [candidatesLoading, setCandidatesLoading] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [addError, setAddError] = useState('');
  const [adding, setAdding] = useState(false);

  /* Keluarkan peserta */
  const [removeTarget, setRemoveTarget] = useState<ExamParticipant | null>(null);
  const [removeError, setRemoveError] = useState('');
  const [removing, setRemoving] = useState(false);

  const loadSchedule = useCallback(async () => {
    if (!ds || !scheduleId) return;
    setScheduleError('');
    try {
      const res = await ds.listExamSchedules({ page: 1, pageSize: 500 });
      const found = res.rows.find((s) => s.id === scheduleId) ?? null;
      setSchedule(found);
      if (!found) setScheduleError('Jadwal CBT tidak ditemukan.');
    } catch (err) {
      setScheduleError(errMessage(err, 'Gagal memuat data jadwal.'));
    }
  }, [ds, scheduleId]);

  const loadPassingGrade = useCallback(async () => {
    if (!ds) return;
    try {
      const settings = await ds.listSettings();
      const val = settings.find((s) => s.key === 'exam_passing_grade')?.value;
      const n = Number(val);
      if (val !== undefined && Number.isFinite(n) && n > 0) setPassingGrade(n);
    } catch {
      /* biarkan nilai bawaan 60 */
    }
  }, [ds]);

  const load = useCallback(async (p: number) => {
    if (!ds || !scheduleId) return;
    setLoading(true);
    setError('');
    try {
      const res = await ds.listExamParticipants(scheduleId, { page: p, pageSize: PAGE_SIZE });
      setRows(res.rows);
      setTotal(res.total);
      setPage(p);
    } catch (err) {
      setError(errMessage(err, 'Gagal memuat daftar peserta.'));
    } finally {
      setLoading(false);
    }
  }, [ds, scheduleId]);

  useEffect(() => {
    loadSchedule();
    loadPassingGrade();
  }, [loadSchedule, loadPassingGrade]);

  useEffect(() => {
    load(1);
  }, [load]);

  /* ---- Kehadiran cepat ---- */
  const setPresence = async (p: ExamParticipant, status: ExamParticipant['status']) => {
    if (!ds) return;
    setPresenceBusyId(p.id);
    setNotice(null);
    try {
      await ds.setExamPresence(p.id, status);
      setNotice({ tone: 'success', text: `Kehadiran ${p.applicantName} diperbarui.` });
      await load(page);
    } catch (err) {
      setNotice({ tone: 'error', text: errMessage(err, 'Gagal memperbarui kehadiran.') });
    } finally {
      setPresenceBusyId(null);
    }
  };

  /* ---- Input nilai ---- */
  const openScore = (p: ExamParticipant) => {
    setScoreTarget(p);
    setScoreValue(p.score !== undefined ? String(p.score) : '');
    setScoreError('');
  };

  const submitScore = async (e: FormEvent) => {
    e.preventDefault();
    setScoreError('');
    if (!ds || !scoreTarget) return;
    const score = Number(scoreValue);
    if (scoreValue === '' || !Number.isFinite(score) || score < 0 || score > 100) {
      setScoreError('Nilai harus berupa angka dalam rentang 0-100.');
      return;
    }
    setSavingScore(true);
    try {
      await ds.submitExamScores(scoreTarget.id, score);
      setScoreTarget(null);
      setNotice({ tone: 'success', text: `Nilai ${score} untuk ${scoreTarget.applicantName} berhasil disimpan.` });
      await load(page);
    } catch (err) {
      setScoreError(errMessage(err, 'Gagal menyimpan nilai.'));
    } finally {
      setSavingScore(false);
    }
  };

  /* ---- Tambah peserta ---- */
  const openAdd = async () => {
    if (!ds || !scheduleId) return;
    setAddOpen(true);
    setAddError('');
    setSelectedIds(new Set());
    setCandidates([]);
    setCandidatesLoading(true);
    try {
      const [ver, cbt, parts] = await Promise.all([
        ds.listApplications({ page: 1, pageSize: 100, filters: { stage: 'verification', stageStatus: 'passed' } }),
        ds.listApplications({ page: 1, pageSize: 100, filters: { stage: 'cbt', stageStatus: 'passed' } }),
        ds.listExamParticipants(scheduleId, { page: 1, pageSize: 500 }),
      ]);
      const existing = new Set(parts.rows.map((p) => p.applicationId));
      const merged = new Map<string, Application>();
      for (const a of [...ver.rows, ...cbt.rows]) merged.set(a.id, a);
      setCandidates([...merged.values()].filter((a) => !existing.has(a.id)));
    } catch (err) {
      setAddError(errMessage(err, 'Gagal memuat daftar kandidat.'));
    } finally {
      setCandidatesLoading(false);
    }
  };

  const toggleSelect = (id: string, checked: boolean) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  };

  const submitAdd = async () => {
    if (!ds || !scheduleId) return;
    if (selectedIds.size === 0) {
      setAddError('Pilih minimal satu kandidat.');
      return;
    }
    setAdding(true);
    setAddError('');
    try {
      await ds.addExamParticipants(scheduleId, [...selectedIds]);
      setAddOpen(false);
      setNotice({ tone: 'success', text: `${selectedIds.size} peserta berhasil ditambahkan.` });
      await Promise.all([load(page), loadSchedule()]);
    } catch (err) {
      setAddError(errMessage(err, 'Gagal menambahkan peserta.'));
    } finally {
      setAdding(false);
    }
  };

  /* ---- Keluarkan peserta ---- */
  const confirmRemove = async () => {
    if (!ds || !removeTarget) return;
    setRemoving(true);
    setRemoveError('');
    try {
      await ds.removeExamParticipant(removeTarget.id);
      setRemoveTarget(null);
      setNotice({ tone: 'success', text: `${removeTarget.applicantName} dikeluarkan dari jadwal.` });
      await Promise.all([load(page), loadSchedule()]);
    } catch (err) {
      setRemoveError(errMessage(err, 'Gagal mengeluarkan peserta.'));
    } finally {
      setRemoving(false);
    }
  };

  if (!ds || (!schedule && !scheduleError)) return <Loading />;
  if (scheduleError) {
    return (
      <div className="space-y-4">
        <PageIntro title="Peserta CBT" />
        <ErrorState message={scheduleError} onRetry={loadSchedule} />
        <div className="text-center">
          <Link to="/exam/schedules">
            <Button variant="secondary" icon={<ChevronLeft size={15} />}>Kembali ke Jadwal</Button>
          </Link>
        </div>
      </div>
    );
  }

  const columns: Column<ExamParticipant>[] = [
    {
      key: 'seat',
      header: 'No. Kursi',
      render: (p) => <span className="font-semibold text-slate-800 dark:text-slate-100">{p.seatNumber}</span>,
    },
    { key: 'name', header: 'Peserta', render: (p) => p.applicantName },
    { key: 'reg', header: 'No. Registrasi', render: (p) => p.registrationNumber, hideOnMobile: true },
    {
      key: 'presence',
      header: 'Kehadiran',
      render: (p) => (
        <div className="flex flex-col items-start gap-1.5">
          <PresenceBadge status={p.status} />
          {p.status !== 'completed' ? (
            <div className="flex gap-1">
              {p.status !== 'present' ? (
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={presenceBusyId === p.id}
                  onClick={() => setPresence(p, 'present')}
                >
                  Hadir
                </Button>
              ) : null}
              {p.status !== 'absent' ? (
                <Button
                  size="sm"
                  variant="ghost"
                  className="text-red-600 dark:text-red-400"
                  disabled={presenceBusyId === p.id}
                  onClick={() => setPresence(p, 'absent')}
                >
                  Tidak Hadir
                </Button>
              ) : null}
            </div>
          ) : null}
        </div>
      ),
    },
    {
      key: 'score',
      header: 'Nilai',
      render: (p) => (p.score !== undefined ? <span className="font-semibold">{p.score}</span> : <span className="text-slate-400">-</span>),
    },
    {
      key: 'actions',
      header: 'Aksi',
      render: (p) => (
        <div className="flex flex-wrap items-center gap-1.5">
          {p.status === 'present' || p.status === 'completed' ? (
            <Button size="sm" variant="secondary" onClick={() => openScore(p)}>
              Input Nilai
            </Button>
          ) : null}
          <Button
            size="sm"
            variant="ghost"
            className="text-red-600 dark:text-red-400"
            icon={<UserMinus size={13} />}
            onClick={() => { setRemoveTarget(p); setRemoveError(''); }}
          >
            Keluarkan
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <nav aria-label="Breadcrumb" className="flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400">
        <Link to="/exam/schedules" className="inline-flex items-center gap-1 font-medium text-brand-700 hover:underline dark:text-brand-300">
          <ChevronLeft size={13} /> Jadwal CBT
        </Link>
        <span aria-hidden>/</span>
        <span className="truncate">{schedule?.name ?? 'Peserta'}</span>
      </nav>

      <PageIntro
        title={schedule?.name ?? 'Peserta CBT'}
        desc="Kelola kehadiran dan nilai peserta pada jadwal ini."
        action={
          <Button onClick={openAdd} icon={<UserPlus size={15} />}>Tambah Peserta</Button>
        }
      />

      {schedule ? (
        <Card>
          <CardHeader
            title={
              <span className="flex flex-wrap items-center gap-2">
                {schedule.name} <ScheduleStatusBadge status={schedule.status} />
              </span>
            }
            desc={schedule.vacancyTitle}
          />
          <CardBody>
            <div className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">Waktu</p>
                <p className="mt-0.5 font-medium text-slate-800 dark:text-slate-100">
                  {formatDateTime(schedule.startAt)}
                  {' s/d '}
                  {formatDateTime(schedule.endAt)}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">Lokasi</p>
                <p className="mt-0.5 flex items-center gap-1 font-medium text-slate-800 dark:text-slate-100">
                  <MapPin size={13} className="shrink-0 text-slate-400" />
                  <span className="truncate">{schedule.location || '-'}</span>
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">Kuota</p>
                <p className="mt-0.5 font-medium text-slate-800 dark:text-slate-100">{schedule.quota} peserta</p>
              </div>
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">Terisi</p>
                <p className="mt-0.5 flex items-center gap-1 font-medium text-slate-800 dark:text-slate-100">
                  <Users size={13} className="shrink-0 text-slate-400" />
                  {schedule.participantCount}/{schedule.quota}
                </p>
              </div>
            </div>
          </CardBody>
        </Card>
      ) : null}

      {notice ? <Alert tone={notice.tone} onClose={() => setNotice(null)}>{notice.text}</Alert> : null}
      {error ? <Alert tone="error" onClose={() => setError('')}>{error}</Alert> : null}

      <Card>
        <div className="px-1 pb-1 pt-2">
          <DataTable
            columns={columns}
            rows={rows}
            loading={loading}
            error={error || undefined}
            empty={<EmptyState title="Belum ada peserta" message="Klik Tambah Peserta untuk memilih kandidat yang lolos seleksi." />}
            page={page}
            pageSize={PAGE_SIZE}
            total={total}
            onPage={(p) => load(p)}
          />
        </div>
      </Card>

      {/* Modal input nilai */}
      <Modal
        open={Boolean(scoreTarget)}
        onClose={() => setScoreTarget(null)}
        title={`Input Nilai - ${scoreTarget?.applicantName ?? ''}`}
        footer={
          <>
            <Button variant="secondary" onClick={() => setScoreTarget(null)}>Batal</Button>
            <Button type="submit" form="score-form" loading={savingScore}>Simpan Nilai</Button>
          </>
        }
      >
        {scoreError ? <div className="mb-3"><Alert tone="error" onClose={() => setScoreError('')}>{scoreError}</Alert></div> : null}
        <form id="score-form" className="space-y-4" onSubmit={submitScore}>
          <div className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-300">
            Peserta: <b>{scoreTarget?.applicantName}</b> (No. kursi {scoreTarget?.seatNumber}) | Status: {scoreTarget?.status === 'completed' ? 'Sudah dinilai' : 'Hadir'}
          </div>
          <Field label="Nilai CBT (0-100)" required hint={`Passing grade: ${passingGrade}. Peserta dinyatakan LULUS bila nilai >= ${passingGrade}.`}>
            <Input
              type="number"
              min={0}
              max={100}
              step="1"
              value={scoreValue}
              onChange={(e) => setScoreValue(e.target.value)}
              placeholder="Contoh: 75"
              required
            />
          </Field>
        </form>
      </Modal>

      {/* Modal tambah peserta */}
      <Modal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        size="lg"
        title="Tambah Peserta"
        footer={
          <>
            <Button variant="secondary" onClick={() => setAddOpen(false)}>Batal</Button>
            <Button onClick={submitAdd} loading={adding} disabled={selectedIds.size === 0} icon={<UserPlus size={14} />}>
              Tambahkan ({selectedIds.size})
            </Button>
          </>
        }
      >
        {addError ? <div className="mb-3"><Alert tone="error" onClose={() => setAddError('')}>{addError}</Alert></div> : null}
        {schedule ? (
          <p className="mb-3 text-xs text-slate-500 dark:text-slate-400">
            Kuota {schedule.quota} | Terisi {schedule.participantCount} | Sisa slot {Math.max(0, schedule.quota - schedule.participantCount)}.
            Kandidat berasal dari pelamar dengan tahap Verifikasi atau CBT berstatus Lulus.
          </p>
        ) : null}
        <div className="max-h-96 overflow-y-auto rounded-lg border border-line dark:border-line-dark">
          {candidatesLoading ? (
            <Loading label="Memuat kandidat..." />
          ) : candidates.length === 0 ? (
            <EmptyState
              title="Tidak ada kandidat tersedia"
              message="Semua kandidat yang memenuhi syarat sudah menjadi peserta, atau belum ada pelamar yang lolos verifikasi/CBT."
            />
          ) : (
            <ul className="divide-y divide-line dark:divide-line-dark">
              {candidates.map((a) => (
                <li key={a.id}>
                  <label className="flex cursor-pointer items-center gap-3 px-3 py-2.5 text-sm hover:bg-slate-50 dark:hover:bg-slate-800/60">
                    <input
                      type="checkbox"
                      className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-600"
                      checked={selectedIds.has(a.id)}
                      onChange={(e) => toggleSelect(a.id, e.target.checked)}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium text-slate-800 dark:text-slate-100">{a.applicantName}</span>
                      <span className="block truncate text-xs text-slate-500 dark:text-slate-400">
                        {a.registrationNumber} | {a.vacancyTitle} | Tahap: {a.stage === 'verification' ? 'Verifikasi' : 'CBT'}
                      </span>
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Modal>

      {/* Konfirmasi keluarkan peserta */}
      <ConfirmDialog
        open={Boolean(removeTarget)}
        onClose={() => setRemoveTarget(null)}
        onConfirm={confirmRemove}
        title="Keluarkan Peserta"
        loading={removing}
        message={
          <span className="block space-y-2">
            <span className="block">
              Yakin ingin mengeluarkan <b>{removeTarget?.applicantName}</b> dari jadwal ini?
            </span>
            {removeError ? <Alert tone="error" onClose={() => setRemoveError('')}>{removeError}</Alert> : null}
          </span>
        }
      />
    </div>
  );
}
