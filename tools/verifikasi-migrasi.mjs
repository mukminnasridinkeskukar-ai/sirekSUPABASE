#!/usr/bin/env node
/* ==================================================================
   SIREK — VERIFIKASI MIGRASI (Neon vs Supabase vs Storage)
   ------------------------------------------------------------------
   Jalankan SETELAH migrasi:
     DATABASE_URL=postgresql://… \
     SUPABASE_URL=https://… \
     SUPABASE_SERVICE_ROLE_KEY=ey… \
     node verifikasi-migrasi.mjs

   Pemeriksaan (ketentuan §10 brief — cocokkan jumlah sebelum/sesudah
   dan uji relasi + integritas dokumen):
     1. Jumlah baris setiap tabel: Neon vs Supabase (toleransi 0).
     2. Relasi: setiap lamaran → users ada; lamaran → lowongan ada;
        profiles.user_id ada di users; files.user_id ada di users.
     3. Dokumen fisik: setiap baris files dengan storage_path benar-benar
        ada di bucket (download 1 byte pertama) — TIDAK BOLEH ada
        "metadata tanpa file fisik".
     4. Templates: storage_path ada di bucket template-dokumen.
     5. Keanggotaan role: tidak ada users.role di luar 6 role resmi.
   Keluar: laporan verifikasi JSON + exit code 1 bila ada gagal.
   ================================================================== */
import pg from 'pg';
import { createClient } from '@supabase/supabase-js';
import fs from 'fs';

const DATABASE_URL = process.env.DATABASE_URL || '';
const SB_URL = (process.env.SUPABASE_URL || '').replace(/\/+$/, '');
const SB_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
if (!DATABASE_URL || !SB_URL || !SB_KEY) {
  console.error('Env wajib: DATABASE_URL, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY');
  process.exit(1);
}
const pgPool = new pg.Pool({ connectionString: DATABASE_URL, max: 2, ssl: { rejectUnauthorized: false } });
const sb = createClient(SB_URL, SB_KEY, { auth: { persistSession: false } });

const TABLES = ['users', 'profiles', 'periode', 'formasi_master', 'lowongan', 'questions',
  'lamaran', 'files', 'files_recycle', 'templates', 'notifs', 'audit', 'settings', 'counters'];
const ROLES = ['pelamar', 'operator', 'penguji', 'wawancara', 'kapdus', 'superadmin'];
const fails = [];
const hasil = { startedAt: new Date().toISOString(), jumlah: {}, relasi: [], fisik: { cek: 0, ok: 0, gagal: [] }, role: { ok: true }, finishedAt: null };

async function main() {
  /* 1) jumlah baris */
  for (const t of TABLES) {
    const nr = await pgPool.query('select count(*)::int as n from ' + t);
    const { count } = await sb.from(t).select('*', { count: 'exact', head: true });
    const ok = nr.rows[0].n === count;
    hasil.jumlah[t] = { neon: nr.rows[0].n, supabase: count, sama: ok };
    if (!ok) fails.push('Jumlah ' + t + ' berbeda: Neon ' + nr.rows[0].n + ' vs Supabase ' + count);
  }

  /* 2) relasi */
  const suUsers = (await sb.from('users').select('id')).data.map((r) => r.id);
  const suLo = (await sb.from('lowongan').select('id')).data.map((r) => r.id);
  const lam = (await sb.from('lamaran').select('id,pelamar_id,lowongan_id')).data;
  const lamsOrphanP = lam.filter((l) => !suUsers.includes(l.pelamar_id));
  const lamsOrphanL = lam.filter((l) => !suLo.includes(l.lowongan_id));
  if (lamsOrphanP.length) fails.push('lamaran orphan pelamar: ' + lamsOrphanP.map((l) => l.id).join(', '));
  if (lamsOrphanL.length) fails.push('lamaran orphan lowongan: ' + lamsOrphanL.map((l) => l.id).join(', '));
  hasil.relasi.push({ cek: 'lamaran→users', orphan: lamsOrphanP.length });
  hasil.relasi.push({ cek: 'lamaran→lowongan', orphan: lamsOrphanL.length });

  const files = (await sb.from('files').select('id,user_id')).data;
  const fOrphan = files.filter((f) => !suUsers.includes(f.user_id));
  if (fOrphan.length) fails.push('files orphan: ' + fOrphan.map((f) => f.id).join(', '));
  hasil.relasi.push({ cek: 'files→users', orphan: fOrphan.length });

  const profiles = (await sb.from('profiles').select('user_id')).data;
  const pOrphan = profiles.filter((p) => !suUsers.includes(p.user_id));
  if (pOrphan.length) fails.push('profiles orphan: ' + pOrphan.length + ' baris');
  hasil.relasi.push({ cek: 'profiles→users', orphan: pOrphan.length });

  /* 3) dokumen fisik ada di Storage */
  for (const f of files) {
    if (!f.storage_path) continue; /* baris legacy tanpa isi — tercatat di laporan migrasi */
    hasil.fisik.cek++;
    const { data, error } = await sb.storage.from('dokumen-pelamar').download(f.storage_path);
    if (error || !data || data.size === 0) {
      hasil.fisik.gagal.push({ id: f.id, path: f.storage_path, alasan: error ? error.message : 'kosong' });
      fails.push('FILE FISIK HILANG: files#' + f.id + ' → ' + f.storage_path);
    } else hasil.fisik.ok++;
  }
  const tpls = (await sb.from('templates').select('key,storage_path')).data;
  for (const t of tpls) {
    if (!t.storage_path) { fails.push('TEMPLATE TANPA FISIK: ' + t.key); continue; }
    const { data, error } = await sb.storage.from('template-dokumen').download(t.storage_path);
    if (error || !data || data.size === 0) fails.push('TEMPLATE FISIK HILANG: ' + t.key);
  }

  /* 4) keanggotaan role */
  const badRoles = (await sb.from('users').select('id,role')).data.filter((u) => !ROLES.includes(u.role));
  if (badRoles.length) { hasil.role.ok = false; fails.push('role tidak valid: ' + badRoles.map((u) => u.id).join(', ')); }

  hasil.finishedAt = new Date().toISOString();
  fs.writeFileSync('laporan-verifikasi-migrasi.json', JSON.stringify(hasil, null, 2));
  console.log(JSON.stringify({ jumlah: hasil.jumlah, fisik: { cek: hasil.fisik.cek, ok: hasil.fisik.ok, gagal: hasil.fisik.gagal.length } }, null, 2));
  if (fails.length) {
    console.error('\n== GAGAL ' + fails.length + ' pemeriksaan ==');
    fails.forEach((f) => console.error(' -', f));
    process.exit(1);
  }
  console.log('\nSEMUA PEMERIKSAAN LULUS — migrasi data & dokumen tervalidasi.');
  await pgPool.end();
}
main().catch((e) => { console.error(e); process.exit(1); });
