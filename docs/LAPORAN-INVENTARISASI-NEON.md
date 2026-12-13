# Laporan Inventarisasi Database Neon — SIREK v2 (Butir B.2 Brief)

Template resmi inventarisasi. **Daftar tabel dihasilkan otomatis dari Neon** (bukan perkiraan, bukan dari menu aplikasi) — menjalankan audit SQL di §2 mencatat *seluruh* tabel user di database, termasuk tabel pendukung/tersembunyi yang tidak tampak di dashboard. Kolom "Jumlah Data Supabase" diisi otomatis dari `laporan-migrasi/laporan-migrasi.json` dan `laporan-verifikasi-migrasi.json` setelah alat migrasi dijalankan.

## 1. Format Wajib

| No. | Nama Tabel | Jumlah Data Neon | Jumlah Data Supabase | Status |
|---|---|---:|---:|---|
| 1 | users | *dari audit* | *dari verifikasi* | *BERHASIL / BELUM BERHASIL / PERLU PERHATIAN* |
| 2 | profiles | | | |
| 3 | periode | | | |
| 4 | lowongan | | | |
| 5 | questions | | | |
| 6 | lamaran | | | |
| 7 | files | | | |
| 8 | files_recycle | | | |
| 9 | templates | | | |
| 10 | notifs | | | |
| 11 | audit | | | |
| 12 | settings | | | |
| 13 | counters | | | |
| 14 | formasi_master | | | |
| 15 | questions_backup | | | |
| 16 | backup_log | | | |
| 17 | application_status_history | | | |
| 18 | document_access_logs | | | |
| … | *(hasil audit §2 — tambahkan baris untuk SETIAP tabel lain yang ditemukan)* | | | |

> 18 tabel di atas adalah parity skema SIREK v2 (01-schema.sql). Bila audit §2 menemukan tabel lain di Neon (sisa eksperimen, tabel pendukung lama), **wajib ditambahkan** ke laporan dan dimigrasikan kecuali disetujui pengecualiannya secara eksplisit (butir K: "setiap pengecualian telah diidentifikasi dan disetujui").

## 2. Audit Otomatis (jalankan di Neon)

Menghasilkan daftar **semua** tabel schema publik + jumlah baris eksak, satu baris notifikasi per tabel dengan format `NAMA | JUMLAH`. Salin output apa adanya ke lampiran laporan.

```sql
do $$
declare r record; n bigint;
begin
  for r in
    select quote_ident(n.nspname) || '.' || quote_ident(c.relname) as tbl
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r'
    order by c.relname
  loop
    execute format('select count(*) from %s', r.tbl) into n;
    raise notice 'INVENTARIS % | %', r.tbl, n;
  end loop;
end $$;
```

Pelengkap audit (jalankan di Neon, lampirkan hasilnya):

```sql
-- kolom per tabel (nama, tipe, nullable, default)
select table_name, column_name, data_type, is_nullable, column_default
from information_schema.columns
where table_schema = 'public'
order by table_name, ordinal_position;

-- constraint (PK/FK/unique/check) dan index
select conrelid::regclass as tabel, conname, contype, pg_get_constraintdef(oid)
from pg_constraint where connamespace = 'public'::regnamespace order by conrelid::regclass::text, conname;
select tablename, indexname, indexdef from pg_indexes
where schemaname = 'public' order by tablename, indexname;

-- view, function, trigger, sequence
select table_name, table_type from information_schema.tables
where table_schema = 'public' order by table_name;
select proname, prokind from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public';
select event_object_table, trigger_name from information_schema.triggers
where trigger_schema = 'public' order by event_object_table;
select sequencename, last_value from pg_sequences where schemaname = 'public';
```

## 3. Legenda Status (Butir B.6)

| Status | Syarat |
|---|---|
| **BERHASIL** | Jumlah baris identik DAN checksum `09-verifikasi-checksum.sql` identik pada seluruh kolom yang diverifikasi |
| **BELUM BERHASIL** | Ada selisih baris/checksum yang **belum dijelaskan** — migrasi belum boleh dinyatakan selesai |
| **PERLU PERHATIAN** | Selisih yang penyebabnya dijelaskan & disetujui pemilik (contoh sah: `files.data`/`data_b` legacy yang isinya pindah ke fisik Storage dan dinolkan menurut desain; kolom hash sandi lama yang memang tak dapat dipakai GoTrue) |

## 4. Kolom Selain Jumlah Baris

Verifikasi tidak berhenti di jumlah baris (butir B.6 poin 4–12). `09-verifikasi-checksum.sql` melengkapi setiap tabel dengan `nulls` (jumlah NULL per kolom) dan `ts_rentang` (min/max tiap timestamp); relasi antartabel (tanpa orphan) diverifikasi `tools/verifikasi-migrasi.mjs`; struktur (PK/FK/unique/check/index) dipertahankan 1:1 oleh `01-schema.sql` — bedakan dengan audit §2 di Neon bila ada objek yang tidak tercatat di sana.
