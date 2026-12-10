/**
 * Kelola Soal per Bank (rute banks/:bankId): daftar soal, pencarian,
 * pagination, tambah/ubah/hapus soal dengan formulir dinamis per tipe soal.
 */
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ChevronLeft, Plus, SquarePen, Trash2 } from 'lucide-react';
import { useAuth } from '../../lib/store';
import { DataTable, type Column } from '../../components/DataTable';
import {
  Alert, Button, Card, CardHeader, ConfirmDialog, EmptyState, ErrorState, Field, Input, Loading, Modal,
  PageIntro, SearchInput, Select, Textarea,
} from '../../components/ui';
import { BankStatusBadge, DifficultyBadge, QUESTION_TYPE_LABELS, errMessage } from './helpers';
import type { ExamQuestion, QuestionBank, QuestionType } from '../../lib/types';

const PAGE_SIZE = 10;
const LETTERS = ['A', 'B', 'C', 'D'];
const DIFFICULTY_OPTIONS: { value: ExamQuestion['difficulty']; label: string }[] = [
  { value: 'easy', label: 'Mudah' },
  { value: 'medium', label: 'Sedang' },
  { value: 'hard', label: 'Sulit' },
];

interface QuestionForm {
  type: QuestionType;
  text: string;
  options: string[];
  answerKey: string;
  score: string;
  difficulty: ExamQuestion['difficulty'];
}

const EMPTY_FORM: QuestionForm = {
  type: 'multiple_choice',
  text: '',
  options: ['', '', '', ''],
  answerKey: '',
  score: '10',
  difficulty: 'easy',
};

export default function Questions() {
  const { bankId } = useParams<{ bankId: string }>();
  const { ds } = useAuth();

  const [bank, setBank] = useState<QuestionBank | null>(null);
  const [bankError, setBankError] = useState('');

  const [rows, setRows] = useState<ExamQuestion[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');

  /* Form tambah/ubah soal */
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<ExamQuestion | null>(null);
  const [form, setForm] = useState<QuestionForm>(EMPTY_FORM);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  /* Hapus */
  const [deleteTarget, setDeleteTarget] = useState<ExamQuestion | null>(null);
  const [deleteError, setDeleteError] = useState('');
  const [deleting, setDeleting] = useState(false);

  /* Muat info bank (header halaman) */
  const loadBank = useCallback(async () => {
    if (!ds || !bankId) return;
    setBankError('');
    try {
      const res = await ds.listBanks({ page: 1, pageSize: 100 });
      const found = res.rows.find((b) => b.id === bankId) ?? null;
      setBank(found);
      if (!found) setBankError('Bank soal tidak ditemukan.');
    } catch (err) {
      setBankError(errMessage(err, 'Gagal memuat data bank soal.'));
    }
  }, [ds, bankId]);

  const load = useCallback(async (p: number, q: string) => {
    if (!ds || !bankId) return;
    setLoading(true);
    setError('');
    try {
      const res = await ds.listQuestions(bankId, { page: p, pageSize: PAGE_SIZE, search: q || undefined });
      setRows(res.rows);
      setTotal(res.total);
      setPage(p);
    } catch (err) {
      setError(errMessage(err, 'Gagal memuat daftar soal.'));
    } finally {
      setLoading(false);
    }
  }, [ds, bankId]);

  useEffect(() => {
    loadBank();
  }, [loadBank]);

  useEffect(() => {
    load(1, search);
  }, [load, search]);

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setFormError('');
    setFormOpen(true);
  };

  const openEdit = (q: ExamQuestion) => {
    setEditing(q);
    const opts = q.type === 'multiple_choice'
      ? [...[q.options[0] ?? '', q.options[1] ?? '', q.options[2] ?? '', q.options[3] ?? '']]
      : ['', '', '', ''];
    setForm({
      type: q.type,
      text: q.text,
      options: opts,
      answerKey: q.answerKey,
      score: String(q.score),
      difficulty: q.difficulty,
    });
    setFormError('');
    setFormOpen(true);
  };

  const changeType = (type: QuestionType) => {
    setForm((f) => ({
      ...f,
      type,
      answerKey: '',
      options: type === 'multiple_choice' ? f.options : ['', '', '', ''],
    }));
  };

  const submitForm = async (e: FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!bankId) return;
    if (!form.text.trim()) {
      setFormError('Teks soal wajib diisi.');
      return;
    }
    if (form.type === 'multiple_choice') {
      const filled = form.options.map((o) => o.trim());
      if (filled.some((o) => !o)) {
        setFormError('Semua opsi jawaban A-D wajib diisi.');
        return;
      }
      if (!filled.includes(form.answerKey.trim())) {
        setFormError('Kunci jawaban harus dipilih dari opsi A-D.');
        return;
      }
    } else if (form.type === 'true_false') {
      if (!form.answerKey) {
        setFormError('Kunci jawaban Benar/Salah wajib dipilih.');
        return;
      }
    } else if (!form.answerKey.trim()) {
      setFormError('Pedoman jawaban untuk soal essai wajib diisi.');
      return;
    }
    const score = Number(form.score);
    if (!Number.isFinite(score) || score <= 0) {
      setFormError('Bobot nilai harus berupa angka lebih dari 0.');
      return;
    }
    if (!ds) return;
    setSaving(true);
    try {
      await ds.saveQuestion({
        id: editing?.id,
        bankId,
        type: form.type,
        text: form.text.trim(),
        options: form.type === 'multiple_choice' ? form.options.map((o) => o.trim()) : [],
        answerKey: form.answerKey.trim(),
        score,
        difficulty: form.difficulty,
      });
      setFormOpen(false);
      await Promise.all([load(page, search), loadBank()]);
    } catch (err) {
      setFormError(errMessage(err, 'Gagal menyimpan soal.'));
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!ds || !deleteTarget) return;
    setDeleting(true);
    setDeleteError('');
    try {
      await ds.deleteQuestion(deleteTarget.id);
      setDeleteTarget(null);
      await Promise.all([load(page, search), loadBank()]);
    } catch (err) {
      setDeleteError(errMessage(err, 'Gagal menghapus soal.'));
    } finally {
      setDeleting(false);
    }
  };

  if (!ds || (loading && !bank && !bankError)) return <Loading />;
  if (bankError) {
    return (
      <div className="space-y-4">
        <PageIntro title="Kelola Soal" />
        <ErrorState message={bankError} onRetry={loadBank} />
        <div className="text-center">
          <Link to="/exam/banks">
            <Button variant="secondary" icon={<ChevronLeft size={15} />}>Kembali ke Bank Soal</Button>
          </Link>
        </div>
      </div>
    );
  }

  const columns: Column<ExamQuestion>[] = [
    {
      key: 'text',
      header: 'Teks Soal',
      render: (q) => (
        <div className="min-w-0 max-w-md">
          <p className="line-clamp-2 text-slate-700 dark:text-slate-200">{q.text}</p>
          {q.type === 'multiple_choice' && q.options.length > 0 ? (
            <p className="mt-0.5 truncate text-xs text-slate-400" title={`Kunci: ${q.answerKey}`}>
              Kunci: {q.answerKey || '-'}
            </p>
          ) : null}
        </div>
      ),
    },
    { key: 'type', header: 'Tipe', render: (q) => QUESTION_TYPE_LABELS[q.type] },
    { key: 'score', header: 'Bobot', render: (q) => <span className="font-semibold">{q.score}</span> },
    { key: 'difficulty', header: 'Tingkat', render: (q) => <DifficultyBadge level={q.difficulty} /> },
    {
      key: 'actions',
      header: 'Aksi',
      render: (q) => (
        <div className="flex flex-wrap items-center gap-1.5">
          <Button size="sm" variant="secondary" icon={<SquarePen size={13} />} onClick={() => openEdit(q)}>
            Ubah
          </Button>
          <Button size="sm" variant="ghost" className="text-red-600 dark:text-red-400" icon={<Trash2 size={13} />} onClick={() => { setDeleteTarget(q); setDeleteError(''); }}>
            Hapus
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <nav aria-label="Breadcrumb" className="flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400">
        <Link to="/exam/banks" className="inline-flex items-center gap-1 font-medium text-brand-700 hover:underline dark:text-brand-300">
          <ChevronLeft size={13} /> Bank Soal
        </Link>
        <span aria-hidden>/</span>
        <span className="truncate">{bank?.name ?? 'Soal'}</span>
      </nav>

      <PageIntro
        title={bank?.name ?? 'Kelola Soal'}
        desc="Tambah, ubah, dan hapus soal CBT pada bank ini."
        action={
          <Button onClick={openCreate} icon={<Plus size={15} />}>Tambah Soal</Button>
        }
      />

      {bank ? (
        <Card>
          <CardHeader
            title={
              <span className="flex flex-wrap items-center gap-2">
                {bank.name} <BankStatusBadge status={bank.status} />
              </span>
            }
            desc={`Subjek: ${bank.subject || '-'} | Jumlah soal: ${total}`}
          />
        </Card>
      ) : null}

      {error ? <Alert tone="error" onClose={() => setError('')}>{error}</Alert> : null}

      <Card>
        <div className="border-b border-line px-4 py-3 dark:border-line-dark">
          <SearchInput value={search} onChange={setSearch} placeholder="Cari teks soal..." className="max-w-sm" />
        </div>
        <div className="px-1 pb-1">
          <DataTable
            columns={columns}
            rows={rows}
            loading={loading}
            error={error || undefined}
            empty={<EmptyState title="Belum ada soal" message="Klik Tambah Soal untuk membuat soal pertama pada bank ini." />}
            page={page}
            pageSize={PAGE_SIZE}
            total={total}
            onPage={(p) => load(p, search)}
          />
        </div>
      </Card>

      {/* Modal tambah/ubah soal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        size="lg"
        title={editing ? 'Ubah Soal' : 'Tambah Soal'}
        footer={
          <>
            <Button variant="secondary" onClick={() => setFormOpen(false)}>Batal</Button>
            <Button type="submit" form="question-form" loading={saving}>Simpan</Button>
          </>
        }
      >
        {formError ? <div className="mb-3"><Alert tone="error" onClose={() => setFormError('')}>{formError}</Alert></div> : null}
        <form id="question-form" className="space-y-4" onSubmit={submitForm}>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Tipe Soal" required>
              <Select value={form.type} onChange={(e) => changeType(e.target.value as QuestionType)}>
                <option value="multiple_choice">Pilihan Ganda (PG)</option>
                <option value="essay">Essai</option>
                <option value="true_false">Benar-Salah</option>
              </Select>
            </Field>
            <Field label="Bobot Nilai" required>
              <Input type="number" min={1} max={100} value={form.score} onChange={(e) => setForm({ ...form, score: e.target.value })} required />
            </Field>
            <Field label="Tingkat Kesulitan" required>
              <Select value={form.difficulty} onChange={(e) => setForm({ ...form, difficulty: e.target.value as ExamQuestion['difficulty'] })}>
                {DIFFICULTY_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>{o.label}</option>
                ))}
              </Select>
            </Field>
          </div>

          <Field label="Teks Soal" required>
            <Textarea
              rows={4}
              value={form.text}
              onChange={(e) => setForm({ ...form, text: e.target.value })}
              placeholder="Tulis pertanyaan soal di sini..."
              required
            />
          </Field>

          {form.type === 'multiple_choice' ? (
            <>
              <div className="grid gap-3 sm:grid-cols-2">
                {LETTERS.map((letter, i) => (
                  <Field key={letter} label={`Opsi ${letter}`} required>
                    <Input
                      value={form.options[i] ?? ''}
                      onChange={(e) => {
                        const next = [...form.options];
                        next[i] = e.target.value;
                        setForm({ ...form, options: next });
                      }}
                      placeholder={`Teks opsi ${letter}`}
                      required
                    />
                  </Field>
                ))}
              </div>
              <Field label="Kunci Jawaban" required hint="Pilih salah satu opsi sebagai jawaban benar.">
                <Select value={form.answerKey} onChange={(e) => setForm({ ...form, answerKey: e.target.value })}>
                  <option value="" disabled>Pilih kunci jawaban...</option>
                  {form.options.map((opt, i) => (
                    <option key={LETTERS[i]} value={opt}>{`${LETTERS[i]}. ${opt}`}</option>
                  ))}
                </Select>
              </Field>
            </>
          ) : null}

          {form.type === 'true_false' ? (
            <Field label="Kunci Jawaban" required>
              <Select value={form.answerKey} onChange={(e) => setForm({ ...form, answerKey: e.target.value })}>
                <option value="" disabled>Pilih kunci jawaban...</option>
                <option value="Benar">Benar</option>
                <option value="Salah">Salah</option>
              </Select>
            </Field>
          ) : null}

          {form.type === 'essay' ? (
            <Field label="Kunci Jawaban (Pedoman Jawaban)" required hint="Pedoman poin jawaban yang diharapkan dari peserta.">
              <Input
                value={form.answerKey}
                onChange={(e) => setForm({ ...form, answerKey: e.target.value })}
                placeholder="Contoh: Menyebutkan 3 syarat sterilisasi alat..."
              />
            </Field>
          ) : null}
        </form>
      </Modal>

      {/* Konfirmasi hapus soal */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
        title="Hapus Soal"
        loading={deleting}
        message={
          <span className="block space-y-2">
            <span className="block">
              Yakin ingin menghapus soal berikut? Tindakan ini tidak dapat dibatalkan.
              <span className="mt-1 block line-clamp-2 text-xs text-slate-500 dark:text-slate-400">{deleteTarget?.text}</span>
            </span>
            {deleteError ? <Alert tone="error" onClose={() => setDeleteError('')}>{deleteError}</Alert> : null}
          </span>
        }
      />
    </div>
  );
}
