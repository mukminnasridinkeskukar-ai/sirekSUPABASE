-- ============================================================
-- SIREK - MIGRATION 0004: SEED KONFIGURASI DASAR
-- Hanya konfigurasi standar (bukan data operasional).
-- Data instansi, periode, lowongan, dan pengguna dibuat melalui
-- aplikasi oleh Super Admin agar tidak ada data dummy produksi.
-- ============================================================

-- Tipe dokumen persyaratan
insert into public.document_types (code, name, required, max_size_mb, allowed_mimes, description) values
  ('KTP', 'KTP', true, 2, '{image/jpeg,image/png,application/pdf}', 'Kartu Tanda Penduduk yang masih berlaku.'),
  ('IJAZAH', 'Ijazah', true, 4, '{application/pdf}', 'Ijazah pendidikan terakhir sesuai jenjang lowongan.'),
  ('TRANSKRIP', 'Transkrip Nilai', true, 4, '{application/pdf}', 'Transkrip nilai pendidikan terakhir.'),
  ('STR', 'STR (Surat Tanda Registrasi)', true, 2, '{application/pdf,image/jpeg}', 'Wajib untuk lowongan profesi yang mensyaratkan STR.'),
  ('PKD', 'Sertifikat PKD', false, 2, '{application/pdf}', 'Sertifikat Penugasan Khusus Daerah, wajib untuk lowongan berstatus PKD.'),
  ('PENGALAMAN', 'Surat Pengalaman Kerja', false, 2, '{application/pdf}', 'Surat keterangan pengalaman kerja dari instansi sebelumnya.'),
  ('SERTIFIKAT', 'Sertifikat Kompetensi', false, 4, '{application/pdf}', 'Sertifikat pelatihan/pendukung lainnya.'),
  ('SEHAT', 'Surat Keterangan Sehat', false, 2, '{application/pdf}', 'Dokumen pendukung tahap tes kesehatan.')
on conflict (code) do nothing;

-- Pengaturan sistem bawaan
insert into public.system_settings (key, value, label, category) values
  ('app_name', 'SIREK', 'Nama Aplikasi', 'Umum'),
  ('app_full_name', 'Sistem Rekrutmen Kesehatan', 'Nama Panjang Sistem', 'Umum'),
  ('contact_email', '', 'Email Kontak', 'Umum'),
  ('contact_phone', '', 'Telepon Kontak', 'Umum'),
  ('upload_max_mb', '10', 'Maksimal Ukuran Dokumen (MB)', 'Dokumen'),
  ('exam_passing_grade', '60', 'Nilai Minimal Kelulusan CBT', 'Seleksi'),
  ('objection_window_days', '7', 'Masa Sanggah (Hari)', 'Seleksi'),
  ('maintenance_mode', 'false', 'Mode Pemeliharaan', 'Sistem')
on conflict (key) do nothing;
