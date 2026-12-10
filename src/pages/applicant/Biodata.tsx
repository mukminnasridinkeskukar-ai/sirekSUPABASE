/**
 * Biodata Pelamar: form data diri, pendidikan, dan profesi.
 * Disimpan melalui ds.updateMyProfile({ fullName, phone, applicant }).
 */
import { useEffect, useState, type FormEvent } from 'react';
import { Save } from 'lucide-react';
import { useAuth } from '../../lib/store';
import { Alert, Button, Card, CardBody, CardHeader, Field, Input, Loading, PageIntro, Select } from '../../components/ui';
import { errMsg } from './helpers';
import type { ApplicantData } from '../../lib/types';

export default function BiodataPage() {
  const { user, ds, setUser } = useAuth();
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [bio, setBio] = useState<Partial<ApplicantData>>({});
  const [msg, setMsg] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (user) {
      setFullName(user.fullName);
      setPhone(user.phone ?? '');
      setBio(user.applicant ? { ...user.applicant } : {});
    }
  }, [user]);

  if (!user || !ds) return <Loading label="Memuat biodata..." />;

  const b = bio as Record<string, string | number | undefined>;
  const setB = (k: string, v: string | number) =>
    setBio((prev) => ({ ...(prev as Record<string, string | number>), [k]: v }));

  const save = async (e: FormEvent) => {
    e.preventDefault();
    setMsg(null);
    setSaving(true);
    try {
      const applicant: Partial<ApplicantData> = {
        ...bio,
        gender: b.gender === 'P' ? 'P' : 'L',
        graduationYear: Number(b.graduationYear) || 0,
        gpa: b.gpa === '' || b.gpa === undefined ? undefined : Number(b.gpa),
        workExperienceYears: Number(b.workExperienceYears) || 0,
        strNumber: b.strNumber ? String(b.strNumber) : undefined,
        strExpiry: b.strExpiry ? String(b.strExpiry) : undefined,
        currentEmployer: b.currentEmployer ? String(b.currentEmployer) : undefined,
      };
      const acc = await ds.updateMyProfile({ fullName: fullName.trim(), phone, applicant });
      setUser(acc);
      setMsg({ tone: 'success', text: 'Biodata berhasil disimpan. Data akan dipakai dalam proses verifikasi berkas.' });
    } catch (err) {
      setMsg({ tone: 'error', text: errMsg(err, 'Gagal menyimpan biodata.') });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <PageIntro
        title="Biodata Pelamar"
        desc="Data wajib sesuai dokumen resmi. Pastikan NIK, STR, dan data pendidikan identik dengan berkas yang diunggah."
      />

      {msg ? <Alert tone={msg.tone} onClose={() => setMsg(null)}>{msg.text}</Alert> : null}

      <form className="space-y-4" onSubmit={save}>
        <Card>
          <CardHeader title="Data Diri" desc="Sesuai Kartu Tanda Penduduk (KTP)." />
          <CardBody>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Nama Lengkap" required>
                <Input value={fullName} onChange={(e) => setFullName(e.target.value)} required />
              </Field>
              <Field label="Nomor Telepon / WA">
                <Input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="08xxxxxxxxxx" inputMode="tel" />
              </Field>
              <Field label="NIK" hint="16 digit sesuai KTP.">
                <Input value={b.nik ?? ''} onChange={(e) => setB('nik', e.target.value)} maxLength={16} inputMode="numeric" />
              </Field>
              <Field label="Tempat Lahir">
                <Input value={b.placeOfBirth ?? ''} onChange={(e) => setB('placeOfBirth', e.target.value)} />
              </Field>
              <Field label="Tanggal Lahir">
                <Input type="date" value={b.dateOfBirth ?? ''} onChange={(e) => setB('dateOfBirth', e.target.value)} />
              </Field>
              <Field label="Jenis Kelamin">
                <Select value={String(b.gender ?? 'L')} onChange={(e) => setB('gender', e.target.value)}>
                  <option value="L">Laki-laki</option>
                  <option value="P">Perempuan</option>
                </Select>
              </Field>
              <Field label="Agama">
                <Input value={b.religion ?? ''} onChange={(e) => setB('religion', e.target.value)} />
              </Field>
              <Field label="Status Perkawinan">
                <Select value={String(b.maritalStatus ?? 'Belum Menikah')} onChange={(e) => setB('maritalStatus', e.target.value)}>
                  <option>Belum Menikah</option>
                  <option>Menikah</option>
                  <option>Cerai</option>
                </Select>
              </Field>
              <Field label="Alamat" hint="Alamat domisili sesuai KTP.">
                <Input value={b.address ?? ''} onChange={(e) => setB('address', e.target.value)} />
              </Field>
              <Field label="Kota/Kabupaten">
                <Input value={b.city ?? ''} onChange={(e) => setB('city', e.target.value)} />
              </Field>
              <Field label="Provinsi">
                <Input value={b.province ?? ''} onChange={(e) => setB('province', e.target.value)} />
              </Field>
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Pendidikan dan Profesi" desc="Sesuai ijazah dan Surat Tanda Registrasi (STR)." />
          <CardBody>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Jenjang Pendidikan Terakhir">
                <Select value={String(b.education ?? 'S1')} onChange={(e) => setB('education', e.target.value)}>
                  <option value="">Pilih jenjang</option>
                  <option value="D3">D3</option>
                  <option value="D4">D4</option>
                  <option value="S1">S1</option>
                  <option value="S2">S2</option>
                  <option value="Profesi">Profesi</option>
                </Select>
              </Field>
              <Field label="Universitas/Institusi">
                <Input value={b.university ?? ''} onChange={(e) => setB('university', e.target.value)} />
              </Field>
              <Field label="Jurusan">
                <Input value={b.major ?? ''} onChange={(e) => setB('major', e.target.value)} />
              </Field>
              <Field label="Tahun Lulus">
                <Input
                  type="number"
                  min={1970}
                  max={2100}
                  value={b.graduationYear ?? ''}
                  onChange={(e) => setB('graduationYear', Number(e.target.value))}
                />
              </Field>
              <Field label="IPK / Nilai Akhir">
                <Input
                  type="number"
                  step="0.01"
                  min={0}
                  max={4}
                  value={b.gpa ?? ''}
                  onChange={(e) => setB('gpa', e.target.value ? Number(e.target.value) : '')}
                />
              </Field>
              <Field label="Nomor STR" hint="Kosongkan jika tidak memiliki STR.">
                <Input value={b.strNumber ?? ''} onChange={(e) => setB('strNumber', e.target.value)} />
              </Field>
              <Field label="Masa Berlaku STR">
                <Input type="date" value={b.strExpiry ?? ''} onChange={(e) => setB('strExpiry', e.target.value)} />
              </Field>
              <Field label="Pengalaman Kerja (Tahun)">
                <Input
                  type="number"
                  min={0}
                  max={50}
                  value={b.workExperienceYears ?? 0}
                  onChange={(e) => setB('workExperienceYears', Number(e.target.value))}
                />
              </Field>
              <Field label="Instansi Kerja Saat Ini" hint="Kosongkan jika belum bekerja.">
                <Input
                  value={b.currentEmployer ?? ''}
                  onChange={(e) => setB('currentEmployer', e.target.value)}
                  placeholder="Contoh: RSUD Harapan Sehat"
                />
              </Field>
            </div>
            <div className="mt-4">
              <Button type="submit" loading={saving} icon={<Save size={15} />}>
                Simpan Biodata
              </Button>
            </div>
          </CardBody>
        </Card>
      </form>
    </div>
  );
}
