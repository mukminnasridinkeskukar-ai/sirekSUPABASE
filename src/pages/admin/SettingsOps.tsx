/**
 * Pengaturan Sistem (admin operasional): nilai konfigurasi aplikasi yang dikelompokkan
 * per kategori (Umum, Dokumen, Seleksi, Sistem). Setiap baris dapat disimpan
 * individual; perubahan tercatat pada audit log.
 */
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { ClipboardCheck, FileText, Save, Settings, ShieldCheck } from 'lucide-react';
import { useAuth } from '../../lib/store';
import {
  Alert, Button, Card, CardBody, CardHeader, ErrorState, Input, Loading, PageIntro, Select,
} from '../../components/ui';
import type { SystemSetting } from '../../lib/types';

const CATEGORY_ORDER = ['Umum', 'Dokumen', 'Seleksi', 'Sistem'] as const;

const CATEGORY_META: Record<string, { icon: ReactNode; desc: string }> = {
  Umum: { icon: <Settings size={15} />, desc: 'Identitas aplikasi dan kontak resmi.' },
  Dokumen: { icon: <FileText size={15} />, desc: 'Batasan unggah dokumen pelamar.' },
  Seleksi: { icon: <ClipboardCheck size={15} />, desc: 'Parameter penilaian dan masa sanggah.' },
  Sistem: { icon: <ShieldCheck size={15} />, desc: 'Status operasional sistem.' },
};

const BOOLEAN_KEYS = ['maintenance_mode'];

export default function SettingsOps() {
  const { ds } = useAuth();
  const [settings, setSettings] = useState<SystemSetting[]>([]);
  const [values, setValues] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [cardMsg, setCardMsg] = useState<Record<string, { tone: 'success' | 'error'; text: string } | null>>({});

  const load = useCallback(async () => {
    if (!ds) return;
    setLoading(true);
    setError(null);
    try {
      const res = await ds.listSettings();
      setSettings(res);
      setValues(Object.fromEntries(res.map((s) => [s.key, s.value])));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Gagal memuat pengaturan sistem.');
    } finally {
      setLoading(false);
    }
  }, [ds]);

  useEffect(() => {
    load();
  }, [load]);

  const grouped = useMemo(() => {
    const map = new Map<string, SystemSetting[]>();
    for (const s of settings) {
      const list = map.get(s.category) ?? [];
      list.push(s);
      map.set(s.category, list);
    }
    const known = CATEGORY_ORDER.filter((c) => map.has(c));
    const extra = [...map.keys()].filter((c) => !CATEGORY_ORDER.includes(c as (typeof CATEGORY_ORDER)[number]));
    return [...known, ...extra].map((c) => ({ category: c, items: map.get(c) ?? [] }));
  }, [settings]);

  const setValue = (key: string, v: string) => {
    setValues((prev) => ({ ...prev, [key]: v }));
    setCardMsg((prev) => ({ ...prev, [key]: null }));
  };

  const saveSetting = async (category: string, s: SystemSetting) => {
    if (!ds) return;
    setSavingKey(s.key);
    try {
      const updated = await ds.updateSetting(s.key, values[s.key] ?? s.value);
      setSettings((prev) => prev.map((x) => (x.key === s.key ? updated : x)));
      setCardMsg((prev) => ({
        ...prev,
        [category]: { tone: 'success', text: `Pengaturan "${s.label}" berhasil disimpan.` },
      }));
    } catch (e) {
      setCardMsg((prev) => ({
        ...prev,
        [category]: {
          tone: 'error',
          text: e instanceof Error ? e.message : `Gagal menyimpan pengaturan "${s.label}".`,
        },
      }));
    } finally {
      setSavingKey(null);
    }
  };

  if (loading) return <Loading label="Memuat pengaturan sistem..." />;
  if (error) return <ErrorState message={error} onRetry={load} />;

  return (
    <div className="space-y-4">
      <PageIntro
        title="Pengaturan Sistem"
        desc="Konfigurasi global aplikasi. Perubahan berlaku segera dan tercatat pada audit log."
      />

      {grouped.length === 0 ? (
        <Alert tone="warning">Belum ada pengaturan sistem yang terdaftar.</Alert>
      ) : null}

      <div className="space-y-4">
        {grouped.map(({ category, items }) => {
          const meta = CATEGORY_META[category];
          const msg = cardMsg[category];
          return (
            <Card key={category}>
              <CardHeader
                title={
                  <span className="inline-flex items-center gap-2">
                    {meta?.icon}
                    {category}
                  </span>
                }
                desc={meta?.desc}
              />
              <CardBody>
                {msg ? (
                  <div className="mb-3">
                    <Alert tone={msg.tone} onClose={() => setCardMsg((prev) => ({ ...prev, [category]: null }))}>
                      {msg.text}
                    </Alert>
                  </div>
                ) : null}
                <div className="divide-y divide-line dark:divide-line-dark">
                  {items.map((s) => {
                    const isBoolean = BOOLEAN_KEYS.includes(s.key);
                    return (
                      <div key={s.key} className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-end sm:gap-3">
                        <div className="min-w-0 flex-1">
                          <label className="mb-1 block text-xs font-medium text-slate-500 dark:text-slate-400" htmlFor={`setting-${s.key}`}>
                            {s.label}
                          </label>
                          {isBoolean ? (
                            <Select
                              id={`setting-${s.key}`}
                              value={values[s.key] ?? s.value}
                              onChange={(e) => setValue(s.key, e.target.value)}
                              aria-label={s.label}
                              className="sm:max-w-xs"
                            >
                              <option value="true">Aktif (true)</option>
                              <option value="false">Nonaktif (false)</option>
                            </Select>
                          ) : (
                            <Input
                              id={`setting-${s.key}`}
                              value={values[s.key] ?? s.value}
                              onChange={(e) => setValue(s.key, e.target.value)}
                              aria-label={s.label}
                            />
                          )}
                          <p className="mt-1 font-mono text-[10px] text-slate-400">
                            {s.key}
                            {s.updatedAt
                              ? ` - diperbarui ${new Date(s.updatedAt).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })}`
                              : ''}
                          </p>
                        </div>
                        <div className="shrink-0">
                          <Button
                            size="sm"
                            variant="secondary"
                            icon={<Save size={13} />}
                            loading={savingKey === s.key}
                            onClick={() => saveSetting(category, s)}
                            aria-label={`Simpan ${s.label}`}
                          >
                            Simpan
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </CardBody>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
