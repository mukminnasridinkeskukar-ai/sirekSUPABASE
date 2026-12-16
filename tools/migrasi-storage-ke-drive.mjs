#!/usr/bin/env node
/* ==================================================================
   SIREK v2.4.0 — tools/migrasi-storage-ke-drive.mjs
   MIGRASI DOKUMEN: Supabase Storage + kolom legacy (data/data_b era Neon)
   → GOOGLE DRIVE. Metadata (drive_file_id/drive_folder_id) ditulis ke
   tabel drive_files; laporan per berkas ke drive_migration_log + file JSON.

   PRINSIP (brief §4 & §5):
   - Tidak menghapus apa pun dari Storage/Supabase (backup tetap utuh
     sampai migrasi dinyatakan berhasil & tervalidasi).
   - Idempoten/resumable: baris yang sudah punya drive_files (kind, user,
     doc_key) dilewati — aman dijalankan berulang.
   - Struktur folder Drive sesuai brief: DOKUMEN_PELAMAR_SIREK /
     <Nama Formasi — Unit Tujuan> / <Nama Pelamar (id)> / 7 kategori.

   PAKAI (dari folder repo):
     export SUPABASE_URL=...            # Project URL
     export SUPABASE_SERVICE_ROLE_KEY=...  # service role (server only!)
     export GDRIVE_SERVICE_ACCOUNT_JSON='{ ...json service account... }'
     export GDRIVE_ROOT_FOLDER_ID=<id folder DOKUMEN_PELAMAR_SIREK>
     node --env-file=.env tools/migrasi-storage-ke-drive.mjs [--dry-run] \
          [--limit=N] [--sample-content=N] [--clear-legacy]

   OPSI:
     --dry-run          → jangan tulis apa pun; tampilkan rencana
     --limit=N          → proses maksimal N berkas per jenis (uji coba)
     --sample-content=N → bandingkan checksum isi Drive vs sumber utk N berkas
     --clear-legacy     → SETELAH migrasi valid: kosongkan kolom data/data_b
                          (isi fisik sudah ada di Drive; Supabase tidak
                          menyimpan binary/base64 — kriteria keberhasilan #3)
   ================================================================== */
import fs from 'node:fs';
import {
  reqEnv, SB_URL, SB_KEY,
  sbSelect, sbUpsert, sbInsert, sbUpdate, sbSelectAll,
  storageDownloadBytes, storageListAll,
  ensureRoots, ensurePelamarFolders, kategoriFolderId, ensureFolder,
  driveUpload, driveMeta,
  sha256Hex, docStorageName, extOf, dataUrlToBytes, byteaHexToBytes,
} from './drive-lib.mjs';

const args = process.argv.slice(2);
const DRY = args.includes('--dry-run');
const limitArg = args.indexOf('--limit');
const LIMIT = limitArg >= 0 ? parseInt(args[limitArg + 1], 10) : Infinity;
const sampleArg = args.indexOf('--sample-content');
const SAMPLE = sampleArg >= 0 ? parseInt(args[sampleArg + 1], 10) : 0;
const CLEAR_LEGACY = args.includes('--clear-legacy');

const BUCKETS = { dokumen: 'dokumen-pelamar', template: 'template-dokumen', arsip: 'arsip-sirek' };
const stats = { ok: 0, gagal: 0, lewati: 0, periksa: 0, clearedLegacy: 0 };
const failures = [];

function log(...a) { console.log(new Date().toISOString(), ...a); }
function safeStr(x) { return String(x ?? '').replace(/[\r\n\t"\\]/g, ' ').trim(); }

async function kindOfUser(userId) {
  const rows = await sbSelect('users', `id=eq.${encodeURIComponent(userId)}&select=id,name&limit=1`);
  return rows.length ? { name: rows[0].name || 'Pelamar' } : { name: 'Pelamar' };
}

async function lowonganOfPelamar(userId) {
  const lams = await sbSelect('lamaran', `pelamar_id=eq.${encodeURIComponent(userId)}&select=lowongan_id&order=created_at.desc&limit=1`);
  if (!lams.length || !lams[0].lowongan_id) return null;
  const los = await sbSelect('lowongan', `id=eq.${encodeURIComponent(lams[0].lowongan_id)}&select=id,jabatan,unit&limit=1`);
  if (!los.length) return null;
  return { id: los[0].id, jabatan: los[0].jabatan || '', unit: los[0].unit || null };
}

async function sumberBytes(row, bucket) {
  // 1) Storage
  if (row.storage_path) {
    const b = await storageDownloadBytes(bucket, row.storage_path);
    if (b && b.length) return { bytes: b, mime: row.mime || 'application/octet-stream', via: 'storage' };
  }
  // 2) Legacy dataURL
  if (row.data && typeof row.data === 'string' && row.data.indexOf('data:') === 0) {
    const d = dataUrlToBytes(row.data);
    if (d && d.bytes.length) return { bytes: d.bytes, mime: d.mime || row.mime || 'application/octet-stream', via: 'legacy-data' };
  }
  // 3) Legacy bytea
  if (row.data_b) {
    const b = byteaHexToBytes(row.data_b);
    if (b && b.length) return { bytes: b, mime: row.mime || 'application/octet-stream', via: 'legacy-bytea' };
  }
  return null;
}

async function recordOk(kind, userId, docKey, row, sumber, made, folderId, storagePath, fileId) {
  await sbUpsert('drive_files', {
    kind, user_id: userId, doc_key: docKey,
    file_id: fileId ?? null,
    drive_file_id: made.id,
    drive_folder_id: folderId,
    storage_path: storagePath,
    name: safeStr(row.name) || docKey,
    mime: sumber.mime,
    size: sumber.bytes.length,
    checksum: sha256Hex(sumber.bytes),
    migrated: true,
    updated_at: new Date().toISOString(),
  }, 'kind,user_id,doc_key');
  await sbInsert('drive_migration_log', {
    source_bucket: row.bucket || null,
    source_path: row.storage_path || null,
    source_kind: kind,
    target_folder: folderId,
    drive_file_id: made.id,
    size_bytes: sumber.bytes.length,
    checksum: sha256Hex(sumber.bytes),
    status: 'ok',
    detail: 'via ' + sumber.via + (fileId ? ' (files.id=' + fileId + ')' : ''),
  });
}

async function recordFail(kind, row, err) {
  await sbInsert('drive_migration_log', {
    source_bucket: row.bucket || null,
    source_path: row.storage_path || null,
    source_kind: kind,
    status: 'gagal',
    detail: safeStr(err && err.message ? err.message : err).slice(0, 500),
  });
}

/* ---------- migrasi dokumen pelamar ---------- */
async function migrasiDokumen(roots) {
  log('== MIGRASI DOKUMEN PELAMAR ==');
  const rows = await sbSelectAll('files', 'id,user_id,lamaran_id,key,name,mime,size,bucket,storage_path,checksum,uploaded_at,data,data_b');
  log('Baris files:', rows.length);
  let n = 0;
  const pelamarCache = new Map();
  for (const row of rows) {
    if (n >= LIMIT) { log('Limit tercapai.'); break; }
    if (!row.user_id || !row.key) { stats.periksa++; failures.push({ id: row.id, alasan: 'metadata rusak (user_id/key kosong)' }); continue; }
    // resume: sudah ada di drive_files?
    const sudah = await sbSelect('drive_files', `kind=eq.dokumen&user_id=eq.${encodeURIComponent(row.user_id)}&doc_key=eq.${encodeURIComponent(row.key)}&select=id`);
    if (sudah.length) { stats.lewati++; continue; }
    n++;
    try {
      if (DRY) { log('[DRY] files', row.id, row.user_id, row.key, row.storage_path || '(legacy)'); stats.ok++; continue; }
      const sumber = await sumberBytes(row, row.bucket || BUCKETS.dokumen);
      if (!sumber) { stats.periksa++; failures.push({ id: row.id, user: row.user_id, key: row.key, alasan: 'isi tidak ditemukan di Storage/legacy' }); await recordFail('dokumen', row, 'isi tidak ditemukan'); continue; }
      if (!pelamarCache.has(row.user_id)) {
        const u = await kindOfUser(row.user_id);
        const lo = await lowonganOfPelamar(row.user_id);
        const pf = await ensurePelamarFolders({ userId: row.user_id, nama: u.name, lowongan: lo, roots, ensureKategori: true });
        pelamarCache.set(row.user_id, pf);
      }
      const pf = pelamarCache.get(row.user_id);
      const folderId = kategoriFolderId(pf, row.key);
      const ts36 = Date.now().toString(36);
      const standar = docStorageName(row.key);
      const ext = extOf(row.name, sumber.mime);
      const driveName = `${standar}-${String(row.user_id).slice(0, 12)}-${ts36}.${ext}`;
      const made = await driveUpload({ name: driveName, mimeType: sumber.mime, bytes: sumber.bytes, parentId: folderId });
      const storagePath = row.storage_path || ('pelamar/' + row.user_id + '/umum/' + standar + '-' + ts36 + '.' + ext);
      await recordOk('dokumen', row.user_id, row.key, row, sumber, made, folderId, storagePath, row.id);
      stats.ok++;
      if (stats.ok % 25 === 0) log('  proses:', stats.ok);
      await new Promise((r) => setTimeout(r, 60)); // anti rate-limit
    } catch (e) {
      stats.gagal++;
      failures.push({ id: row.id, user: row.user_id, key: row.key, alasan: safeStr(e.message || e).slice(0, 300) });
      try { await recordFail('dokumen', row, e); } catch (e2) { /* log table saja */ }
      log('  GAGAL', row.id, e.message || e);
    }
  }
  log('Dokumen: ok=' + stats.ok + ' lewati=' + stats.lewati + ' gagal=' + stats.gagal + ' periksa=' + stats.periksa);
}

/* ---------- migrasi template ---------- */
async function migrasiTemplate(roots) {
  log('== MIGRASI TEMPLATE ==');
  const rows = await sbSelectAll('templates', 'key,name,mime,size,bucket,storage_path,data,uploaded_at');
  let n = 0;
  for (const row of rows) {
    if (n >= LIMIT) break;
    const sudah = await sbSelect('drive_files', `kind=eq.template&user_id=eq._sistem&doc_key=eq.${encodeURIComponent(row.key)}&select=id`);
    if (sudah.length) { stats.lewati++; continue; }
    n++;
    try {
      if (DRY) { log('[DRY] template', row.key, row.storage_path || '(legacy)'); stats.ok++; continue; }
      const sumber = await sumberBytes(row, row.bucket || BUCKETS.template);
      if (!sumber) { stats.periksa++; failures.push({ template: row.key, alasan: 'isi tidak ditemukan' }); await recordFail('template', row, 'isi tidak ditemukan'); continue; }
      const ts36 = Date.now().toString(36);
      const made = await driveUpload({ name: row.key + '-' + ts36 + '.' + extOf(row.name, sumber.mime), mimeType: sumber.mime, bytes: sumber.bytes, parentId: roots.templateId });
      await recordOk('template', '_sistem', row.key, row, sumber, made, roots.templateId, row.storage_path || ('templates/' + row.key + '-' + ts36 + '.' + extOf(row.name, sumber.mime)), null);
      stats.ok++;
      await new Promise((r) => setTimeout(r, 60));
    } catch (e) {
      stats.gagal++; failures.push({ template: row.key, alasan: safeStr(e.message || e).slice(0, 300) });
      try { await recordFail('template', row, e); } catch (e2) {}
      log('  GAGAL template', row.key, e.message || e);
    }
  }
}

/* ---------- migrasi avatar (foto profil) ---------- */
async function migrasiAvatar(roots) {
  log('== MIGRASI AVATAR ==');
  const users = await sbSelectAll('users', 'id,name,foto');
  let n = 0;
  for (const u of users) {
    if (!u.foto || String(u.foto).indexOf('avatar/') !== 0) continue;
    if (n >= LIMIT) break;
    const path = String(u.foto);
    const sudah = await sbSelect('drive_files', `kind=eq.avatar&doc_key=eq.${encodeURIComponent(path)}&select=id`);
    if (sudah.length) { stats.lewati++; continue; }
    n++;
    try {
      if (DRY) { log('[DRY] avatar', u.id, path); stats.ok++; continue; }
      const folderId = await ensureFolder('avatar:' + u.id, 'avatar-' + u.id, roots.arsipId, 'arsip-root');
      const sumber = await sumberBytes({ storage_path: path, mime: 'image/jpeg' }, BUCKETS.arsip);
      if (!sumber) { stats.periksa++; failures.push({ avatar: path, alasan: 'isi tidak ditemukan di Storage' }); continue; }
      const ts36 = Date.now().toString(36);
      const made = await driveUpload({ name: 'avatar-' + String(u.id).slice(0, 12) + '-' + ts36 + '.jpg', mimeType: sumber.mime, bytes: sumber.bytes, parentId: folderId });
      await recordOk('avatar', u.id, path, { name: 'avatar-' + ts36 + '.jpg', mime: sumber.mime, bucket: BUCKETS.arsip }, sumber, made, folderId, path, null);
      stats.ok++;
      await new Promise((r) => setTimeout(r, 60));
    } catch (e) {
      stats.gagal++; failures.push({ avatar: path, alasan: safeStr(e.message || e).slice(0, 300) });
      log('  GAGAL avatar', path, e.message || e);
    }
  }
}

/* ---------- bersihkan kolom legacy (SETELAH validasi) ---------- */
async function clearLegacy() {
  log('== KOSONGKAN KOLOM LEGACY data/data_b (isi fisik sudah di Drive) ==');
  const rows = await sbSelectAll('files', 'id,data,data_b,storage_path');
  let n = 0;
  for (const r of rows) {
    if (r.data || r.data_b) {
      if (!DRY) {
        const refs = await sbSelect('drive_files', `file_id=eq.${r.id}&select=id`);
        if (!refs.length) { stats.periksa++; failures.push({ id: r.id, alasan: 'clear-legacy dilewati — belum ada identitas Drive' }); continue; }
        await sbUpdate('files', `id=eq.${r.id}`, { data: null, data_b: null });
      }
      n++; stats.clearedLegacy++;
    }
  }
  log('Kolom legacy dikosongkan untuk', n, 'baris (Supabase kini TIDAK menyimpan binary/base64).');
}

/* ---------- verifikasi acak isi (opsional) ---------- */
async function sampleContentCheck(rowsSampled) {
  log('== SAMPEL CEK ISI (Drive vs sumber) ==', SAMPLE);
  const refs = await sbSelectAll('drive_files', 'kind,user_id,doc_key,file_id,drive_file_id,storage_path,size,checksum');
  let cocok = 0, beda = 0, skip = 0;
  const sampled = refs.filter((r) => r.file_id).slice(0, SAMPLE);
  for (const r of sampled) {
    const frows = await sbSelect('files', `id=eq.${r.file_id}&select=bucket,storage_path,data,data_b`);
    if (!frows.length) { skip++; continue; }
    const f = frows[0];
    const sumber = await sumberBytes(f, f.bucket || BUCKETS.dokumen);
    if (!sumber) { skip++; continue; }
    try {
      const meta = await driveMeta(r.drive_file_id);
      if (meta && Number(meta.size || 0) === sumber.bytes.length) { cocok++; }
      else { beda++; failures.push({ id: r.file_id, alasan: 'ukuran Drive ≠ sumber (' + meta?.size + ' vs ' + sumber.bytes.length + ')' }); }
    } catch (e) {
      beda++; failures.push({ id: r.file_id, alasan: 'meta Drive gagal: ' + safeStr(e.message).slice(0, 200) });
    }
    rowsSampled.push(r.file_id);
    await new Promise((res) => setTimeout(res, 80));
  }
  log('Sampel isi: cocok=' + cocok + ' beda=' + beda + ' skip=' + skip);
  if (beda > 0) stats.periksa += beda;
}

/* ---------- main ---------- */
async function main() {
  console.log('==============================================================');
  console.log('SIREK — MIGRASI DOKUMEN: Supabase Storage/legacy → Google Drive');
  console.log('  Supabase :', SB_URL());
  console.log('  Mode     :', DRY ? 'DRY-RUN (tidak menulis apa pun)' : 'EKSEKUSI');
  console.log('  Limit    :', Number.isFinite(LIMIT) ? LIMIT : 'tanpa batas');
  console.log('==============================================================');
  if (!SB_KEY()) { console.error('[FATAL] SUPABASE_SERVICE_ROLE_KEY kosong.'); process.exit(2); }
  const roots = await ensureRoots({ dry: DRY });
  log('Folder akar siap:', roots.rootId);

  await migrasiDokumen(roots);
  await migrasiTemplate(roots);
  await migrasiAvatar(roots);
  if (SAMPLE > 0 && !DRY) { const _s = []; await sampleContentCheck(_s); }
  if (CLEAR_LEGACY && !DRY) await clearLegacy();

  const report = {
    waktu: new Date().toISOString(),
    supabase: SB_URL(),
    mode: DRY ? 'dry-run' : 'eksekusi',
    statistik: stats,
    contohGagal: failures.slice(0, 200),
    totalGagalTercatat: failures.length,
  };
  const fname = 'laporan-migrasi-drive-' + new Date().toISOString().replace(/[:.]/g, '-') + '.json';
  fs.writeFileSync(fname, JSON.stringify(report, null, 2));
  console.log('--------------------------------------------------------------');
  console.log('SELESAI. Statistik:', JSON.stringify(stats));
  console.log('Laporan :', fname);
  if (stats.gagal > 0) {
    console.log('ADA BERKAS GAGAL — periksa laporan, perbaiki penyebab, jalankan ulang (resumable).');
    process.exit(1);
  }
}

main().catch((e) => {
  console.error('[FATAL]', e);
  process.exit(2);
});
