-- ============================================================
-- SIREK v2.0.4 — PAGINASI BANK SOAL (>1000 soal ikut termuat)
-- ============================================================
-- Latar: PostgREST (Supabase) memotong hasil seluruh endpoint — termasuk
--   hasil fungsi SETOF — pada db-max-rows (default 1000 baris). Bank soal
--   yang melewati 1000 baris diam-diam terpotong di sisi klien tanpa pesan
--   kesalahan.
--
-- Perbaikan: sirek_bank_soal() kini menerima parameter opsional:
--     p_limit int default null   → jumlah baris per halaman (NULL = tanpa batas)
--     p_off   int default null   → titik mulai halaman   (NULL = 0)
--   Klien (js/sync.js v2.0.4) memanggil berulang:
--     sirek_bank_soal(p_limit := 1000, p_off := 0, 1000, 2000, ...)
--   hingga halaman terakhir < 1000 baris.
--
-- Kompatibel mundur: pemanggilan lama TANPA parameter tetap berfungsi
--   persis seperti sebelumnya (NULL → tanpa batas di dalam fungsi).
--
-- CARA PAKAI: SQL Editor Supabase (project yang benar — pastikan URL
--   dashboard memuat ref xqaawnsyutlypkigrdlt) → tempel seluruh isi
--   berkas → Run. Idempotent — aman diulang.
-- ============================================================

create or replace function sirek_bank_soal(p_limit int default null, p_off int default null) returns setof json as $fn$
begin
  -- Bank Soal eksklusif Superadmin (kunci jawaban tidak boleh keluar)
  if not sirek_is_superadmin() then
    raise exception 'FORBIDDEN_BANK_SOAL: Bank Soal eksklusif Superadmin.';
  end if;
  return query select json_build_object(
    'id', q.id, 'lowongan_id', q.lowongan_id, 'prof_kode', q.prof_kode,
    'tingkat', q.tingkat, 'text', q.text, 'options', q.options,
    'answer', q.answer, 'nonaktif', q.nonaktif, 'created_at', q.created_at)
  from questions q order by q.created_at desc
  limit p_limit offset p_off;
end
$fn$ language plpgsql security definer stable set search_path = public, extensions;

-- Hak eksekusi seperti sebelumnya (03-rls-policies.sql → grant PUBLIC dkk.)
grant execute on function public.sirek_bank_soal(int, int) to anon, authenticated, service_role;

-- ============================================================
-- VERIFIKASI
-- ============================================================
-- 1) Definisi memuat parameter:
select proname, pg_get_function_arguments(oid) as argumen
from pg_proc where proname = 'sirek_bank_soal';
-- Harus memuat "p_limit integer DEFAULT NULL, p_off integer DEFAULT NULL".
--
-- 2) Uji cepat (superadmin): halaman pertama 10 soal
-- select * from sirek_bank_soal(10, 0);
