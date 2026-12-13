#!/usr/bin/env node
/* ==================================================================
   SIREK — ALAT MIGRASI DATA: Neon PostgreSQL → Supabase
   ------------------------------------------------------------------
   Jalankan:  node migrasi-neon-ke-supabase.mjs
   Env (wajib — TIDAK PERNAH dipasang di frontend):
     DATABASE_URL              = postgresql://…   (connection string Neon, pooled)
     SUPABASE_URL              = https://xxxx.supabase.co
     SUPABASE_SERVICE_ROLE_KEY = ey…              (service role — SERVER-SIDE ONLY)
     SUPABASE_STORAGE_BASE     (opsional)         = https://xxxx.supabase.co/storage/v1

   Yang dilakukan (urutan mengikuti ketergantungan FK):
     1. periode            → periode
     2. formasi_master     → formasi_master
     3. users              → auth.users (bcrypt acak; laporan email→sandi)
                           → users (id, role, roles, units, active, dsb dipertahankan;
                             foto dataURL → Storage arsip-sirek/avatar/, kolom foto = path)
     4. profiles           → profiles
     5. lowongan           → lowongan
     6. questions          → questions
     7. lamaran            → lamaran (periode_id dipertahankan apa adanya)
     8. files              → Storage dokumen-pelamar + files (metadata + checksum SHA-256)
     9. files_recycle      → arsip fisik (bila isi tersedia) + files_recycle
    10. templates          → Storage template-dokumen + templates (metadata)
    11. notifs             → notifs
    12. audit              → audit
    13. settings, counters → idem
    14. Verifikasi jumlah baris sebelum/sesudah + laporan JSON.

   Catatan penting:
   - Akun lama TIDAK BISA memindahkan hash PBKDF2/legacy ke Supabase Auth
     (GoTrue memakai bcrypt). Setiap akun diberi kata sandi acak yang
     tercantum pada laporan JSON untuk disampaikan via kanal resmi; atau
     Superadmin menerbitkan token reset (fitur Reset Kata Sandi) — kedua
     jalur dipertahankan.
   - Skema Supabase WAJIB sudah dibuat (supabase/01…05) sebelum migrasi.
   - Neon TIDAK dimatikan oleh alat ini — tetap menjadi sumber cadangan
     sampai migrasi dinyatakan berhasil (ketentuan §10 brief).
   ================================================================== */
import pg from 'pg';
import { createClient } from '@supabase/supabase-js';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

const DATABASE_URL = process.env.DATABASE_URL || '';
const SB_URL = (process.env.SUPABASE_URL || '').replace(/\/+$/, '');
const SB_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

if (!DATABASE_URL || !SB_URL || !SB_KEY) {
  console.error('Env wajib: DATABASE_URL, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY');
  process.exit(1);
}

const pgPool = new pg.Pool({ connectionString: DATABASE_URL, max: 3, ssl: { rejectUnauthorized: false } });
const sb = createClient(SB_URL, SB_KEY, { auth: { persistSession: false } });

const OUT_DIR = path.resolve('laporan-migrasi');
fs.mkdirSync(OUT_DIR, { recursive: true });
const report = { startedAt: new Date().toISOString(), counts: {}, passwords: {}, storage: { uploaded: 0, skipped: 0, failed: 0 }, errors: [] };
const err = (msg) => { report.errors.push(msg); console.warn('[err]', msg); };

const b32 = (buf) => buf.toString('base64');
function randomPass() {
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789#%@$!';
  let out = '';
  for (let i = 0; i < 24; i++) out += abc[crypto.randomInt(abc.length)];
  return out;
}
function sha256Hex(buf) { return crypto.createHash('sha256').update(buf).digest('hex'); }

async function q(sql, params = []) {
  const r = await pgPool.query(sql, params);
  return r.rows;
}

async function ensureAuthUser(au, plainPass) {
  /* Buat akun Supabase Auth untuk satu baris users Neon. */
  const { data: existing, error: e1 } = await sb.from('users').select('auth_uid').eq('id', au.id).maybeSingle();
  if (e1) throw e1;
  if (existing && existing.auth_uid) return existing.auth_uid;
  const newId = crypto.randomUUID();
  const meta = { name: au.name };
  const { error: e2 } = await sb.auth.admin.createUser({
    id: newId,
    email: au.email.toLowerCase(),
    password: plainPass,
    email_confirm: true,
    user_metadata: meta
  });
  if (e2) {
    /* email sudah terdaftar di auth.users (migrasi parsial sebelumnya) → pakai uid yang ada */
    const { data: list } = await sb.auth.admin.listUsers({ perPage: 1000, page: 1 });
    const hit = (list.users || []).find((u) => u.email && u.email.toLowerCase() === au.email.toLowerCase());
    if (!hit) throw e2;
    return hit.id;
  }
  return newId;
}

async function uploadBuffer(bucket, path_, buf, mime) {
  const { error } = await sb.storage.from(bucket).upload(path_, buf, { contentType: mime || 'application/octet-stream', upsert: true });
  if (error) throw error;
  report.storage.uploaded++;
}

function decodeFileBytes(row) {
  /* Sumber isi file Neon: data (dataURL teks) atau data_b (bytea hex / SIREKENC1 terenkripsi).
     Enkripsi v1.13.0 memakai kunci server (DOCS_ENC_KEY) yang tidak tersedia di sini;
     baris terenkripsi TANPA kunci dilaporkan dan fisiknya diambil dari mirror dataURL bila ada. */
  if (row.data && typeof row.data === 'string' && row.data.startsWith('data:')) {
    const m = /^data:([^;,]+)?(;base64)?,(.*)$/.exec(row.data);
    if (!m) return null;
    const mime = (m[1] || 'application/octet-stream');
    const buf = m[2] ? Buffer.from(m[3], 'base64') : Buffer.from(decodeURIComponent(m[3]), 'utf8');
    return { buf, mime };
  }
  if (row.data_b) {
    let hex = typeof row.data_b === 'string' ? row.data_b : row.data_b.toString('hex');
    if (hex.startsWith('\\x')) hex = hex.slice(2);
    const buf = Buffer.from(hex, 'hex');
    if (buf.length > 9 && buf.slice(0, 9).toString('utf8') === 'SIREKENC1') {
      return { buf: null, mime: row.mime, encrypted: true };
    }
    return { buf, mime: row.mime || 'application/octet-stream' };
  }
  return null;
}

async function migrate() {
  console.log('== SIREK Migrasi Neon → Supabase ==');

  /* 1) periode */
  const periodes = await q('select * from periode order by created_at');
  for (const p of periodes) {
    const { error } = await sb.from('periode').upsert({
      id: p.id, nama: p.nama, mulai: p.mulai, selesai: p.selesai, aktif: p.aktif, created_at: p.created_at
    }, { onConflict: 'id' });
    if (error) err('periode ' + p.id + ': ' + error.message);
  }
  report.counts.periode = { neon: periodes.length };

  /* 2) formasi_master */
  const fm = await q('select * from formasi_master');
  for (const f of fm) {
    const { error } = await sb.from('formasi_master').upsert({
      id: f.id, nama: f.nama, kode: f.kode, aktif: f.aktif, created_by: f.created_by, created_at: f.created_at, updated_at: f.updated_at
    }, { onConflict: 'id' });
    if (error) err('formasi ' + f.id + ': ' + error.message);
  }
  report.counts.formasi_master = { neon: fm.length };

  /* 3) users → auth.users + users (+ avatar ke Storage) */
  const users = await q('select * from users order by created_at');
  const usersMap = {};
  for (const u of users) {
    try {
      const pass = randomPass();
      const authUid = await ensureAuthUser(u, pass);
      report.passwords[u.email] = pass;
      usersMap[u.id] = authUid;
      let fotoPath = null;
      if (u.foto && typeof u.foto === 'string' && u.foto.startsWith('data:')) {
        const m = /^data:([^;,]+)?(;base64)?,(.*)$/.exec(u.foto);
        if (m && m[2]) {
          const buf = Buffer.from(m[3], 'base64');
          fotoPath = `avatar/${u.id}/${Date.now().toString(36)}.jpg`;
          try { await uploadBuffer('arsip-sirek', fotoPath, buf, 'image/jpeg'); }
          catch (e) { err('avatar ' + u.id + ': ' + e.message); fotoPath = null; }
        }
      }
      const { error } = await sb.from('users').upsert({
        id: u.id, auth_uid: authUid, name: u.name, email: u.email.toLowerCase(), role: u.role,
        roles: u.roles && Object.keys(u.roles).length ? u.roles : JSON.stringify([u.role]),
        units: u.units || JSON.stringify([]), active: u.active, pass: u.pass, foto: fotoPath,
        sess_ver: u.sess_ver || 0, last_login_at: u.last_login_at || null,
        created_at: u.created_at
      }, { onConflict: 'id' });
      if (error) err('users ' + u.id + ': ' + error.message);
    } catch (e) { err('users ' + u.id + ': ' + (e.message || e)); }
  }
  report.counts.users = { neon: users.length };

  /* 4) profiles */
  const profiles = await q('select * from profiles');
  for (const p of profiles) {
    const { error } = await sb.from('profiles').upsert({
      user_id: p.user_id, nik: p.nik, tempat_lahir: p.tempat_lahir, tgl_lahir: p.tgl_lahir,
      gender: p.gender, agama: p.agama, status_nikah: p.status_nikah, tinggi: p.tinggi, berat: p.berat,
      alamat: p.alamat, domisili: p.domisili, phone: p.phone,
      pendidikan: typeof p.pendidikan === 'string' ? p.pendidikan : JSON.stringify(p.pendidikan || []),
      pengalaman: typeof p.pengalaman === 'string' ? p.pengalaman : JSON.stringify(p.pengalaman || []),
      org: typeof p.org === 'string' ? p.org : JSON.stringify(p.org || []),
      provinsi: p.provinsi, kabupaten: p.kabupaten, kecamatan: p.kecamatan, kelurahan: p.kelurahan,
      profesi: p.profesi, str_no: p.str_no, str_expired: p.str_expired, updated_at: p.updated_at
    }, { onConflict: 'user_id' });
    if (error) err('profiles ' + p.user_id + ': ' + error.message);
  }
  report.counts.profiles = { neon: profiles.length };

  /* 5) lowongan */
  const lowongan = await q('select * from lowongan');
  for (const l of lowongan) {
    const { error } = await sb.from('lowongan').upsert({
      id: l.id, kode: l.kode, jabatan: l.jabatan, jalur: l.jalur, unit: l.unit, kuota: l.kuota,
      kualifikasi: l.kualifikasi, deskripsi: l.deskripsi, syarat: l.syarat, nakes: l.nakes,
      certs: typeof l.certs === 'string' ? l.certs : JSON.stringify(l.certs || []),
      prof_kode: l.prof_kode, deadline: l.deadline, buka: l.buka, periode_id: l.periode_id,
      status: l.status, created_at: l.created_at
    }, { onConflict: 'id' });
    if (error) err('lowongan ' + l.id + ': ' + error.message);
  }
  report.counts.lowongan = { neon: lowongan.length };

  /* 6) questions */
  const questions = await q('select * from questions');
  for (const qq of questions) {
    const { error } = await sb.from('questions').upsert({
      id: qq.id, lowongan_id: qq.lowongan_id, prof_kode: qq.prof_kode, text: qq.text,
      options: typeof qq.options === 'string' ? qq.options : JSON.stringify(qq.options || []),
      answer: qq.answer, tingkat: qq.tingkat, nonaktif: !!qq.nonaktif, created_at: qq.created_at
    }, { onConflict: 'id' });
    if (error) err('questions ' + qq.id + ': ' + error.message);
  }
  report.counts.questions = { neon: questions.length };

  /* 7) lamaran */
  const lamaran = await q('select * from lamaran');
  for (const l of lamaran) {
    const { error } = await sb.from('lamaran').upsert({
      id: l.id, pelamar_id: l.pelamar_id, lowongan_id: l.lowongan_id, periode_id: l.periode_id,
      stage: l.stage, created_at: l.created_at, submitted_at: l.submitted_at || null,
      snapshot: l.snapshot || null,
      berkas: typeof l.berkas === 'string' ? l.berkas : JSON.stringify(l.berkas || {}),
      sanggah: typeof l.sanggah === 'string' ? l.sanggah : JSON.stringify(l.sanggah || {}),
      kompetensi: typeof l.kompetensi === 'string' ? l.kompetensi : JSON.stringify(l.kompetensi || {}),
      wawancara: typeof l.wawancara === 'string' ? l.wawancara : JSON.stringify(l.wawancara || {}),
      kesehatan: typeof l.kesehatan === 'string' ? l.kesehatan : JSON.stringify(l.kesehatan || {}),
      hasil: typeof l.hasil === 'string' ? l.hasil : (l.hasil === null ? 'null' : JSON.stringify(l.hasil))
    }, { onConflict: 'id' });
    if (error) err('lamaran ' + l.id + ': ' + error.message);
  }
  report.counts.lamaran = { neon: lamaran.length };

  /* 8) files → Storage + metadata */
  const files = await q('select * from files order by id');
  for (const f of files) {
    try {
      const dec = decodeFileBytes(f);
      if (dec && dec.buf) {
        const path_ = `pelamar/${f.user_id}/umum/${f.key}-${Date.now().toString(36)}.${(f.name && /\.([a-z0-9]{1,5})$/i.exec(f.name)?.[1]?.toLowerCase()) || 'bin'}`;
        await uploadBuffer('dokumen-pelamar', path_, dec.buf, dec.mime);
        const { error } = await sb.from('files').upsert({
          id: f.id, user_id: f.user_id, lamaran_id: f.lamaran_id || null, key: f.key,
          name: f.name, mime: dec.mime, size: dec.buf.length,
          bucket: 'dokumen-pelamar', storage_path: path_, checksum: sha256Hex(dec.buf),
          uploaded_at: f.uploaded_at
        }, { onConflict: 'id' });
        if (error) err('files ' + f.id + ': ' + error.message);
      } else {
        /* metadata tanpa isi (atau terenkripsi tanpa kunci) — migrasi metadata apa adanya */
        const { error } = await sb.from('files').upsert({
          id: f.id, user_id: f.user_id, lamaran_id: f.lamaran_id || null, key: f.key,
          name: f.name, mime: f.mime, size: f.size, storage_path: null,
          checksum: f.checksum || null, uploaded_at: f.uploaded_at
        }, { onConflict: 'id' });
        if (error) err('files-meta ' + f.id + ': ' + error.message);
        if (dec && dec.encrypted) report.storage.failed++;
      }
    } catch (e) { err('files ' + f.id + ': ' + (e.message || e)); }
  }
  report.counts.files = { neon: files.length };

  /* 9) files_recycle → arsip fisik (bila ada isi) + metadata */
  const recycle = await q('select * from files_recycle order by id');
  for (const r of recycle) {
    try {
      const dec = decodeFileBytes(r);
      let arcPath = null;
      if (dec && dec.buf) {
        arcPath = `recycle/${r.id}/${(r.name || r.key).replace(/[\/\r\n\t"\\]/g, '_')}`;
        try { await uploadBuffer('arsip-sirek', arcPath, dec.buf, dec.mime || r.mime); }
        catch (e) { err('recycle-arc ' + r.id + ': ' + e.message); arcPath = null; }
      }
      const { error } = await sb.from('files_recycle').upsert({
        id: r.id, user_id: r.user_id, lamaran_id: r.lamaran_id || null, key: r.key,
        name: r.name, mime: r.mime, size: r.size, storage_path: arcPath, bucket: arcPath ? 'arsip-sirek' : null,
        checksum: null, data: null, uploaded_at: r.uploaded_at, recycled_at: r.recycled_at,
        recycled_by: r.recycled_by, reason: r.reason
      }, { onConflict: 'id' });
      if (error) err('files_recycle ' + r.id + ': ' + error.message);
    } catch (e) { err('files_recycle ' + r.id + ': ' + (e.message || e)); }
  }
  report.counts.files_recycle = { neon: recycle.length };

  /* 10) templates → Storage + metadata */
  const templates = await q('select * from templates');
  for (const t of templates) {
    try {
      let path_ = null;
      if (t.data && typeof t.data === 'string' && t.data.startsWith('data:')) {
        const m = /^data:([^;,]+)?(;base64)?,(.*)$/.exec(t.data);
        if (m && m[2]) {
          const buf = Buffer.from(m[3], 'base64');
          path_ = `templates/${t.key}-${Date.now().toString(36)}.${(t.name && /\.([a-z0-9]{1,5})$/i.exec(t.name)?.[1]?.toLowerCase()) || 'bin'}`;
          await uploadBuffer('template-dokumen', path_, buf, m[1] || t.mime);
        }
      }
      const { error } = await sb.from('templates').upsert({
        key: t.key, name: t.name, mime: t.mime, size: t.size, bucket: path_ ? 'template-dokumen' : 'template-dokumen',
        storage_path: path_, uploaded_at: t.uploaded_at
      }, { onConflict: 'key' });
      if (error) err('templates ' + t.key + ': ' + error.message);
    } catch (e) { err('templates ' + t.key + ': ' + (e.message || e)); }
  }
  report.counts.templates = { neon: templates.length };

  /* 11) notifs */
  const notifs = await q('select * from notifs');
  for (const n of notifs) {
    const { error } = await sb.from('notifs').upsert({
      id: n.id, user_id: n.user_id, title: n.title, body: n.body, ts: n.ts, read: n.read, type: n.type, link: n.link
    }, { onConflict: 'id' });
    if (error) err('notifs ' + n.id + ': ' + error.message);
  }
  report.counts.notifs = { neon: notifs.length };

  /* 12) audit */
  const auditRows = await q('select * from audit order by ts');
  for (let i = 0; i < auditRows.length; i += 500) {
    const batch = auditRows.slice(i, i + 500).map((a) => ({
      id: a.id, ts: a.ts, user_id: a.user_id, user_name: a.user_name, role: a.role,
      action: a.action, target: a.target, detail: a.detail, ip: a.ip, src: a.src,
      prev_hash: a.prev_hash, row_hash: a.row_hash
    }));
    const { error } = await sb.from('audit').upsert(batch, { onConflict: 'id' });
    if (error) err('audit batch ' + i + ': ' + error.message);
  }
  report.counts.audit = { neon: auditRows.length };

  /* 13) settings & counters */
  const settings = await q('select * from settings');
  for (const s of settings) {
    const { error } = await sb.from('settings').upsert({ id: s.id, data: typeof s.data === 'string' ? s.data : JSON.stringify(s.data) }, { onConflict: 'id' });
    if (error) err('settings: ' + error.message);
  }
  const counters = await q('select * from counters');
  for (const c of counters) {
    const { error } = await sb.from('counters').upsert({ key: c.key, value: c.value }, { onConflict: 'key' });
    if (error) err('counters: ' + error.message);
  }
  report.counts.settings = { neon: settings.length };
  report.counts.counters = { neon: counters.length };

  /* 14) Verifikasi jumlah */
  report.finishedAt = new Date().toISOString();
  const verifikasi = {};
  for (const t of ['users', 'profiles', 'periode', 'formasi_master', 'lowongan', 'questions', 'lamaran', 'files', 'files_recycle', 'templates', 'notifs', 'audit', 'settings', 'counters']) {
    const { count } = await sb.from(t).select('*', { count: 'exact', head: true });
    verifikasi[t] = { neon: report.counts[t]?.neon ?? null, supabase: count };
  }
  report.verifikasi = verifikasi;

  fs.writeFileSync(path.join(OUT_DIR, 'laporan-migrasi.json'), JSON.stringify(report, null, 2));
  /* Kata sandi akun disampaikan via kanal resmi — file dipisah agar mudah dibersihkan */
  fs.writeFileSync(path.join(OUT_DIR, 'sandi-awal-akun-RAHASIA.json'), JSON.stringify(report.passwords, null, 2));
  delete report.passwords;
  fs.writeFileSync(path.join(OUT_DIR, 'laporan-migrasi.json'), JSON.stringify(report, null, 2));

  console.table(verifikasi);
  console.log('Storage: ' + report.storage.uploaded + ' diunggah · ' + report.storage.failed + ' terenkripsi tanpa kunci (metadata saja)');
  if (report.errors.length) console.warn('Errors: ' + report.errors.length + ' (lihat laporan-migrasi/laporan-migrasi.json)');
  console.log('Selesai. Laporan: laporan-migrasi/');
  await pgPool.end();
}

migrate().catch((e) => { console.error(e); process.exit(1); });
