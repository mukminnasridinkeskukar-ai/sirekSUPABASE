-- ============================================================
-- SIREK — SEED DATA REFERENSI (seed.sql)
-- Jalankan TERAKHIR. Data referensi — BUKAN data pelamar fiktif
-- ============================================================
-- ============================================================
-- SIREK 0011 — Seed data referensi (bukan data pelamar fiktif)
-- ============================================================

-- Peran
insert into public.roles (key, label, description) values
  ('applicant',  'Pelamar',        'Pengguna yang mendaftar dan mengikuti seleksi'),
  ('recruiter',  'Tim Rekrutmen',  'Verifikator / penilai sesuai penugasan unit dan periode'),
  ('superadmin', 'Superadmin',     'Pengelola penuh platform SIREK')
on conflict (key) do nothing;

-- Tahapan seleksi
insert into public.selection_stages (code, name, order_no) values
  ('administrasi', 'Seleksi Administrasi', 1),
  ('cbt',          'Uji Kompetensi (CBT)', 2),
  ('skill',        'Tes Skill / Praktik',  3),
  ('wawancara',    'Wawancara',            4),
  ('kesehatan',    'Tes Kesehatan',        5)
on conflict (code) do nothing;

-- Jenis dokumen bawaan
insert into public.document_types (code, name, description, max_size_mb, is_mandatory_default) values
  ('ktp',        'KTP',                      'Kartu Tanda Penduduk', 5, true),
  ('ijazah',     'Ijazah',                   'Ijazah pendidikan terakhir', 5, true),
  ('transkrip',  'Transkrip Nilai',          'Transkrip nilai pendidikan terakhir', 5, false),
  ('str',        'STR',                      'Surat Tanda Registrasi (jika dipersyaratkan)', 5, false),
  ('surat_lamaran', 'Surat Lamaran',         'Surat lamaran kerja', 5, true),
  ('cv',         'Curriculum Vitae',         'Riwayat hidup', 5, true),
  ('pas_foto',   'Pas Foto',                 'Pas foto terbaru 3x4', 3, true),
  ('sertifikat_kompetensi', 'Sertifikat Kompetensi', 'Sertifikat kompetensi profesi', 5, false),
  ('sertifikat_pelatihan',  'Sertifikat Pelatihan',  'Sertifikat pelatihan relevan', 5, false),
  ('surat_pengalaman',      'Surat Pengalaman Kerja','Surat keterangan pengalaman kerja', 5, false),
  ('dokumen_tambahan',      'Dokumen Tambahan',      'Dokumen pendukung lainnya', 5, false)
on conflict (code) do nothing;

-- Profesi kesehatan umum (dapat diubah/ditambah superadmin)
insert into public.healthcare_professions (code, name, requires_str, description) values
  ('dokter_umum',   'Dokter Umum',      true,  'Dokter umum dengan STR aktif'),
  ('dokter_gigi',   'Dokter Gigi',      true,  'Dokter gigi dengan STR aktif'),
  ('perawat',       'Perawat',          true,  'Perawat dengan STR aktif'),
  ('bidan',         'Bidan',            true,  'Bidan dengan STR aktif'),
  ('ahli_gizi',     'Ahli Gizi',        false, 'Ahli gizi / nutrisionis'),
  ('ahli_farmasi',  'Apoteker',         true,  'Apoteker dengan STRA aktif'),
  ('sanitarian',    'Sanitarian',       false, 'Ahli sanitasi lingkungan'),
  ('ahli_lab',      'ATLM',             false, 'Ahli teknologi laboratorium medik'),
  ('peminjaman_kesehatan_masyarakat', 'Ahli Kesehatan Masyarakat', false, 'Ahli kesehatan masyarakat')
on conflict (code) do nothing;

-- Pengaturan sistem awal
insert into public.system_settings (key, value, description, is_public) values
  ('platform', '{"name":"SIREK","long_name":"Sistem Rekrutmen Kesehatan","org":"Dinas Kesehatan Kabupaten Kutai Kartanegara"}',
   'Identitas platform', true),
  ('cbt', '{"autosave_interval_s":20,"max_question_count":200,"grace_period_s":0}',
   'Pengaturan CBT', false),
  ('documents', '{"default_max_size_mb":5,"allowed_mime":["application/pdf","image/jpeg","image/png"]}',
   'Pengaturan dokumen', false),
  ('registration', '{"one_active_vacancy_required":true}',
   'Pengaturan pendaftaran', false)
on conflict (key) do nothing;
