-- ============================================================
-- SIREK v2 — SINKRONISASI SEQUENCE (Butir B.5 brief migrasi)
-- Jalankan di Supabase SQL Editor SETELAH alat migrasi selesai
-- (atau setelah 07-import-users-neon.sql). Idempotent — aman diulang.
-- ------------------------------------------------------------------
-- Tabel ber-kolom bigserial/identity (files, files_recycle,
-- questions_backup, backup_log, application_status_history,
-- document_access_logs) diimpor dengan ID LAMA eksplisit, sehingga
-- sequence-nya masih mulai dari 1. Tanpa langkah ini, pembuatan baris
-- baru di aplikasi berisiko benturan primary key:
--   duplicate key value violates unique constraint "files_pkey"
-- Skrip menyesuaikan SEMUA sequence milik schema public ke nilai
-- maksimum kolom masing-masing — generik, tanpa hard-code nama tabel.
-- ============================================================

do $$
declare
  r  record;
  mx bigint;
begin
  for r in
    select quote_ident(n.nspname) || '.' || quote_ident(c.relname) as tbl,
           a.attname as col,
           pg_get_serial_sequence(quote_ident(n.nspname) || '.' || quote_ident(c.relname), a.attname) as seq
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    join pg_attribute a on a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped
    where n.nspname = 'public'
      and c.relkind = 'r'
      and (a.attidentity in ('a', 'd')
           or pg_get_serial_sequence(quote_ident(n.nspname) || '.' || quote_ident(c.relname), a.attname) is not null)
  loop
    execute format('select coalesce(max(%I), 0) from %s', r.col, r.tbl) into mx;
    perform setval(r.seq, greatest(mx, 1), mx > 0);
    raise notice 'SYNC SEQ % → nilai berikutnya = %', r.seq, greatest(mx, 1) + 1;
  end loop;
end $$;

-- ============================================================
-- VERIFIKASI — nilai_terakhir = id_maks pada setiap tabel serial.
-- Jika sebuah tabel masih kosong, id_maks = 0 dan sequence = 1 (benar).
-- ============================================================
select 'files'                       as tabel, (select last_value from files_id_seq)                       as nilai_terakhir, (select coalesce(max(id), 0) from files)                       as id_maks
union all select 'files_recycle',            (select last_value from files_recycle_id_seq),            (select coalesce(max(id), 0) from files_recycle)
union all select 'questions_backup',         (select last_value from questions_backup_id_seq),         (select coalesce(max(id), 0) from questions_backup)
union all select 'backup_log',               (select last_value from backup_log_id_seq),               (select coalesce(max(id), 0) from backup_log)
union all select 'application_status_history', (select last_value from application_status_history_id_seq), (select coalesce(max(id), 0) from application_status_history)
union all select 'document_access_logs',     (select last_value from document_access_logs_id_seq),     (select coalesce(max(id), 0) from document_access_logs)
order by tabel;
