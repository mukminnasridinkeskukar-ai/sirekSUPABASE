#!/usr/bin/env node
/* ==================================================================
   SIREK v2.4.0 — tools/verifikasi-migrasi-drive.mjs
   VALIDASI HASIL MIGRASI ke Google Drive (brief §4 & §11):
   1. Jumlah record: files/templates/avatar vs identitas Drive (drive_files).
   2. Ukuran berkas: meta Drive vs metadata Supabase (per berkas).
   3. Struktur folder: root → formasi → pelamar → 7 kategori resmi.
   4. Sampel isi (opsional): unduh dari Drive + dari Storage, bandingkan
      checksum SHA-256.
   5. Pelaporan: berhasil / gagal / perlu pemeriksaan + file JSON.
   TIDAK MENGUBAH/MENGHAPUS data apa pun (read-only).

   PAKAI:
     node --env-file=.env tools/verifikasi-migrasi-drive.mjs [--sample=N]
   Keluar 0 bila seluruh cek inti lulus.
   ================================================================== */
import fs from 'node:fs';
import {
  SB_URL,
  sbSelect, sbSelectAll,
  storageDownloadBytes,
  ensureRoots, driveList, driveMeta, driveDownloadBytes,
  sha256Hex, KATEGORI_NAMES,
} from './drive-lib.mjs';

const args = process.argv.slice(2);
const sampleArg = args.indexOf('--sample');
const SAMPLE = sampleArg >= 0 ? parseInt(args[sampleArg + 1], 10) : 0;

const issues = [];
function log(...a) { console.log(new Date().toISOString(), ...a); }

async function main() {
  console.log('==============================================================');
  console.log('SIREK — VERIFIKASI MIGRASI DOKUMEN KE GOOGLE DRIVE');
  console.log('  Supabase :', SB_URL());
  console.log('==============================================================');
  const roots = await ensureRoots();

  /* ---------- 1) jumlah record ---------- */
  const filesRows = await sbSelectAll('files', 'id,user_id,key,name,mime,size,bucket,storage_path');
  const tplRows = await sbSelectAll('templates', 'key,name,mime,size,bucket,storage_path');
  const avatarRows = (await sbSelectAll('users', 'id,name,foto')).filter((u) => u.foto && String(u.foto).indexOf('avatar/') === 0);
  const refs = await sbSelectAll('drive_files', 'kind,user_id,doc_key,file_id,drive_file_id,storage_path,size,name,mime,migrated');

  const refDoc = refs.filter((r) => r.kind === 'dokumen');
  const refTpl = refs.filter((r) => r.kind === 'template');
  const refAv = refs.filter((r) => r.kind === 'avatar');

  const refByFileId = new Map(refDoc.map((r) => [String(r.file_id), r]));
  const refByTplKey = new Map(refTpl.map((r) => [String(r.doc_key), r]));
  const refByAvatarPath = new Map(refAv.map((r) => [String(r.doc_key), r]));

  let fileTanpaRef = 0;
  for (const f of filesRows) {
    if (!refByFileId.has(String(f.id))) {
      // baris tanpa isi fisik (metadata kosong) — dihitung terpisah
      if (f.storage_path) { fileTanpaRef++; issues.push({ jenis: 'files', id: f.id, user: f.user_id, key: f.key, alasan: 'tanpa identitas Drive (belum termigrasi)' }); }
    }
  }
  let tplTanpaRef = 0;
  for (const t of tplRows) if (!refByTplKey.has(String(t.key))) { tplTanpaRef++; issues.push({ jenis: 'template', key: t.key, alasan: 'tanpa identitas Drive' }); }
  let avTanpaRef = 0;
  for (const u of avatarRows) if (!refByAvatarPath.has(String(u.foto))) { avTanpaRef++; issues.push({ jenis: 'avatar', path: u.foto, alasan: 'tanpa identitas Drive' }); }

  /* ---------- 2) ukuran meta Drive vs metadata ---------- */
  let cocokSize = 0, bedaSize = 0, metaGagal = 0;
  for (const r of refDoc) {
    if (r.file_id == null) continue;
    const frows = await sbSelect('files', `id=eq.${r.file_id}&select=size,storage_path`);
    if (!frows.length) continue;
    const f = frows[0];
    try {
      const meta = await driveMeta(r.drive_file_id);
      if (!meta) { metaGagal++; issues.push({ jenis: 'files', id: f.id, alasan: 'meta Drive tidak ditemukan (file dihapus?)' }); continue; }
      const refSize = Number(r.size || 0);
      const fSize = Number(f.size || 0);
      if (refSize > 0 && fSize > 0 && refSize !== fSize) {
        bedaSize++; issues.push({ jenis: 'files', id: f.id, alasan: 'ukuran drive_files ≠ files (' + refSize + ' vs ' + fSize + ')' });
      } else if (Number(meta.size || 0) !== fSize && fSize > 0) {
        bedaSize++; issues.push({ jenis: 'files', id: f.id, alasan: 'ukuran Drive ≠ files (' + meta.size + ' vs ' + fSize + ')' });
      } else cocokSize++;
    } catch (e) {
      metaGagal++; issues.push({ jenis: 'files', id: f.id, alasan: 'meta gagal: ' + String(e.message || e).slice(0, 160) });
    }
    await new Promise((res) => setTimeout(res, 40));
  }

  /* ---------- 3) struktur folder ---------- */
  log('== STRUKTUR FOLDER ==');
  let formasiCount = 0, pelamarCount = 0, kategoriMissing = 0;
  const page1 = await driveList(roots.rootId);
  for (const f of page1.files || []) {
    if (f.mimeType !== 'application/vnd.google-apps.folder') continue;
    if (f.name === 'BELUM-PENGAJUAN') continue;
    formasiCount++;
    const page2 = await driveList(f.id);
    for (const g of page2.files || []) {
      if (g.mimeType !== 'application/vnd.google-apps.folder') continue;
      pelamarCount++;
      const page3 = await driveList(g.id);
      const names = new Set((page3.files || []).map((x) => x.name));
      for (const kat of KATEGORI_NAMES) {
        if (!names.has(kat)) { kategoriMissing++; issues.push({ jenis: 'folder', formasi: f.name, pelamar: g.name, alasan: 'folder kategori hilang: ' + kat }); }
      }
    }
    await new Promise((res) => setTimeout(res, 50));
  }
  log('Formasi folder:', formasiCount, '· folder pelamar:', pelamarCount, '· kategori hilang:', kategoriMissing);

  /* ---------- 4) sampel isi ---------- */
  let sampelCocok = 0, sampelBeda = 0;
  if (SAMPLE > 0) {
    log('== SAMPEL ISI (Drive vs Storage) ==', SAMPLE);
    const cands = refDoc.filter((r) => r.file_id != null).slice(0, SAMPLE);
    for (const r of cands) {
      const frows = await sbSelect('files', `id=eq.${r.file_id}&select=bucket,storage_path`);
      if (!frows.length || !frows[0].storage_path) continue;
      const f = frows[0];
      const fromStorage = await storageDownloadBytes(f.bucket || 'dokumen-pelamar', f.storage_path);
      if (!fromStorage) continue; // storage mungkin sudah tidak ada — skip
      try {
        const fromDrive = await driveDownloadBytes(r.drive_file_id);
        const h1 = sha256Hex(fromDrive);
        const h2 = sha256Hex(fromStorage);
        if (h1 === h2) sampelCocok++; else { sampelBeda++; issues.push({ jenis: 'files', id: r.file_id, alasan: 'checksum Drive ≠ Storage' }); }
      } catch (e) {
        sampelBeda++; issues.push({ jenis: 'files', id: r.file_id, alasan: 'unduh Drive gagal: ' + String(e.message || e).slice(0, 160) });
      }
      await new Promise((res) => setTimeout(res, 80));
    }
    log('Sampel isi: cocok=' + sampelCocok + ' beda=' + sampelBeda);
  }

  /* ---------- ringkasan ---------- */
  const ringkasan = {
    waktu: new Date().toISOString(),
    supabase: SB_URL(),
    files: { total: filesRows.length, denganDrive: refDoc.filter((r) => r.file_id != null).length, tanpaDrive: fileTanpaRef },
    templates: { total: tplRows.length, denganDrive: refTpl.length, tanpaDrive: tplTanpaRef },
    avatar: { total: avatarRows.length, denganDrive: refAv.length, tanpaDrive: avTanpaRef },
    folder: { formasi: formasiCount, pelamar: pelamarCount, kategoriHilang: kategoriMissing },
    ukuran: { cocok: cocokSize, beda: bedaSize, metaGagal },
    sampelIsi: SAMPLE > 0 ? { cocok: sampelCocok, beda: sampelBeda } : null,
    totalMasalah: issues.length,
    masalah: issues.slice(0, 300),
  };
  const fname = 'laporan-verifikasi-drive-' + new Date().toISOString().replace(/[:.]/g, '-') + '.json';
  fs.writeFileSync(fname, JSON.stringify(ringkasan, null, 2));
  console.log('--------------------------------------------------------------');
  console.log(JSON.stringify({ files: ringkasan.files, templates: ringkasan.templates, avatar: ringkasan.avatar, folder: ringkasan.folder, ukuran: ringkasan.ukuran }, null, 2));
  console.log('Laporan :', fname);

  const gagalInti = fileTanpaRef + tplTanpaRef + avTanpaRef + bedaSize + metaGagal + kategoriMissing + sampelBeda;
  if (gagalInti > 0) {
    console.log('HASIL: BELUM LOLOS —', gagalInti, 'masalah perlu ditangani (lihat laporan). Jalankan ulang migrasi (resumable).');
    process.exit(1);
  }
  console.log('HASIL: LOLOS — migrasi konsisten. Boleh lanjut cutover docsBackend=drive.');
}

main().catch((e) => { console.error('[FATAL]', e); process.exit(2); });
