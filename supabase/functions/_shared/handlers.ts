/* ==================================================================
   SIREK v2.4.0 — _shared/handlers.ts
   Logika seluruh endpoint Edge Functions dokumen SIREK (backend Drive).
   ------------------------------------------------------------------
   Prinsip:
   - Frontend GitHub Pages TIDAK pernah memegang service_role maupun
     kredensial Drive; hanya memanggil endpoint ini dengan JWT pengguna.
   - Drive File ID / Folder ID TIDAK dikembalikan ke klien — cukup
     metadata logis (storage_path, ukuran, mime).
   - Setiap pratinjau divalidasi role/unit/kepemilikan di server dan
     dicatat ke document_access_logs (parity perilaku lama).
   - Fallback berlapis pada masa migrasi: drive_files → Supabase Storage
     (baris lama) → kolom legacy data/data_b (era Neon) → 404 EMPTY_FILE.
   ================================================================== */

import {
  sbSelect, sbSelectOne, sbUpsert, sbUpdate, sbInsert, sbDelete,
  storageDownloadBytes, storageRecycleObject, jsonValue,
} from './supadb.ts';
import {
  downloadFile, uploadFile, moveNode, getFileMeta, listFolder,
} from './gdrive.ts';
import {
  resolveActor, canReadDokumen, canWriteDokumen, canReadTemplate,
  canWriteTemplate, canReadAvatar, logDocumentAccess,
  rowStr, rowNum, safeSel, type Actor,
} from './authz.ts';
import {
  ensureRootFolders, ensurePelamarFolders, kategoriFolderFor,
  ensureAvatarFolder, ensureRecycleFolder, ensureTemplateRoot,
} from './folders.ts';
import {
  validateDokumen, validateTemplate, validateAvatar,
  docStorageName, extOf, sha256Hex, b64ToBytes, MAX_BYTES,
} from './validate.ts';
import { corsHeaders, json, err, readJson, bytesToDataUrl } from './http.ts';

/* ---------- error berlabel ---------- */
export class HttpError extends Error {
  status: number;
  code?: string;
  constructor(status: number, message: string, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function rethrow(e: unknown): Response {
  if (e instanceof HttpError) return err(e.status, e.message, e.code);
  const msg = String((e as Error)?.message || e || 'Kesalahan tidak terduga.');
  return err(502, msg);
}

/* ==================================================================
   1) DRIVE-UPLOAD (POST)
   Body: { kind:'dokumen'|'template'|'avatar', key?, name?, mime,
           dataB64, uploadedAt?, lowonganId? }
   Hasil: { ok, storagePath, name, mime, size, checksum }
   ================================================================== */
export async function handleUpload(req: Request): Promise<Response> {
  const actor = await resolveActor(req);
  if (!actor) return err(401, 'Sesi tidak sah — masuk kembali ke SIREK.', 'UNAUTHENTICATED');
  const body = await readJson(req);
  if (!body) return err(400, 'Body unggahan tidak valid.', 'BAD_REQUEST');

  const kind = String(body.kind || '');
  const claimedMime = String(body.mime || '');
  const nameIn = String(body.name || '');
  let dataB64 = String(body.dataB64 || body.data || '');
  const dm = /^data:[^;,]+(;base64)?,(.+)$/.exec(dataB64);
  if (dm) dataB64 = dm[2];
  const bytes = b64ToBytes(dataB64);
  if (!bytes || !bytes.length) return err(400, 'Isi berkas tidak terbaca — unggah ulang berkas yang sah.', 'FILE_VALIDATION');
  if (bytes.length > MAX_BYTES * 8) return err(400, 'Ukuran berkas terlalu besar.', 'FILE_VALIDATION');

  await ensureRootFolders();

  /* ---------- dokumen pelamar ---------- */
  if (kind === 'dokumen') {
    const key = String(body.key || '');
    const v = validateDokumen(key, claimedMime, bytes);
    if (!v.ok) return err(v.status, v.message || 'Berkas ditolak.', v.code);
    // Pelamar mengunggah dokumen MILIKNYA SENDIRI (parity files_write_own);
    // superadmin memakai jalur admin — endpoint ini selalu milik aktor.
    const ownerId = actor.appId as string;
    const ts36 = Date.now().toString(36);
    const standar = docStorageName(key);
    const ext = extOf(nameIn, v.mime);
    const storagePath = 'pelamar/' + ownerId + '/umum/' + standar + '-' + ts36 + '.' + ext;
    const driveName = standar + '-' + ownerId.slice(0, 12) + '-' + ts36 + '.' + ext;

    // Folder pengajuan: bila pengajuan sudah ada, lowonganId diberikan
    // klien dan DIVERIFIKASI ulang server (klien tidak dipercaya).
    let lowongan: { id: string; jabatan: string; unit: string | null } | null = null;
    const lowonganId = String(body.lowonganId || '');
    if (lowonganId) {
      const lam = await safeSel('lamaran', 'pelamar_id=eq.' + encodeURIComponent(ownerId) +
        '&lowongan_id=eq.' + encodeURIComponent(lowonganId) + '&select=lowongan_id&limit=1');
      if (lam.length) {
        const lo = await safeSel('lowongan', 'id=eq.' + encodeURIComponent(lowonganId) + '&select=id,jabatan,unit&limit=1');
        if (lo.length) lowongan = {
          id: String(lo[0].id),
          jabatan: String(lo[0].jabatan || ''),
          unit: rowStr(lo[0], 'unit'),
        };
      }
    }
    if (!lowongan) {
      // Verifikasi ulang dari lamaran milik pelamar (server-side truth)
      const lam = await safeSel('lamaran', 'pelamar_id=eq.' + encodeURIComponent(ownerId) +
        '&select=lowongan_id&order=created_at.desc&limit=1');
      if (lam.length && lam[0].lowongan_id) {
        const lo = await safeSel('lowongan', 'id=eq.' + encodeURIComponent(String(lam[0].lowongan_id)) + '&select=id,jabatan,unit&limit=1');
        if (lo.length) lowongan = {
          id: String(lo[0].id),
          jabatan: String(lo[0].jabatan || ''),
          unit: rowStr(lo[0], 'unit'),
        };
      }
    }

    const pf = await ensurePelamarFolders({
      userId: ownerId,
      nama: actor.name,
      lowongan,
      ensureKategori: true,
    });
    const folderId = kategoriFolderFor(pf, key);
    const made = await uploadFile({ name: driveName, mimeType: v.mime, bytes, parentId: folderId });
    const checksum = await sha256Hex(bytes);
    await sbUpsert('drive_files', {
      kind: 'dokumen',
      user_id: ownerId,
      doc_key: key,
      file_id: null,
      drive_file_id: made.id,
      drive_folder_id: folderId,
      storage_path: storagePath,
      name: nameIn || (standar + '.' + ext),
      mime: v.mime,
      size: bytes.length,
      checksum,
      migrated: false,
      updated_at: new Date().toISOString(),
    }, 'kind,user_id,doc_key');
    await logDocumentAccess({
      file_id: null, user_id: ownerId, actor_id: actor.appId, actor_role: actor.role,
      action: 'UPLOAD_DRIVE (' + key + ')', ok: true,
    });
    return json(200, { ok: true, storagePath, name: nameIn || (standar + '.' + ext), mime: v.mime, size: bytes.length, checksum });
  }

  /* ---------- template panitia ---------- */
  if (kind === 'template') {
    if (!canWriteTemplate(actor)) return err(403, 'Hanya Superadmin yang dapat mengunggah template dokumen.', 'FORBIDDEN');
    const key = String(body.key || '');
    if (!/^[a-z0-9][a-z0-9-]{0,59}$/i.test(key)) return err(400, 'Kunci template tidak valid.', 'BAD_REQUEST');
    const v = validateTemplate(claimedMime, bytes);
    if (!v.ok) return err(v.status, v.message || 'Template ditolak.', v.code);
    const rootId = await ensureTemplateRoot();
    const ts36 = Date.now().toString(36);
    const storagePath = 'templates/' + key + '-' + ts36 + '.' + extOf(nameIn, v.mime);
    const made = await uploadFile({ name: key + '-' + ts36 + '.' + extOf(nameIn, v.mime), mimeType: v.mime, bytes, parentId: rootId });
    const checksum = await sha256Hex(bytes);
    await sbUpsert('drive_files', {
      kind: 'template',
      user_id: '_sistem',
      doc_key: key,
      file_id: null,
      drive_file_id: made.id,
      drive_folder_id: rootId,
      storage_path: storagePath,
      name: nameIn || (key + '-template'),
      mime: v.mime,
      size: bytes.length,
      checksum,
      migrated: false,
      updated_at: new Date().toISOString(),
    }, 'kind,user_id,doc_key');
    return json(200, { ok: true, storagePath, name: nameIn || (key + '-template'), mime: v.mime, size: bytes.length, checksum });
  }

  /* ---------- avatar profil ---------- */
  if (kind === 'avatar') {
    const v = validateAvatar(claimedMime, bytes);
    if (!v.ok) return err(v.status, v.message || 'Foto ditolak.', v.code);
    const ownerId = actor.appId as string;
    const folderId = await ensureAvatarFolder(ownerId);
    const ts36 = Date.now().toString(36);
    const storagePath = 'avatar/' + ownerId + '/' + ts36 + '.jpg';
    const made = await uploadFile({ name: 'avatar-' + ownerId.slice(0, 12) + '-' + ts36 + '.jpg', mimeType: v.mime, bytes, parentId: folderId });
    const checksum = await sha256Hex(bytes);
    await sbUpsert('drive_files', {
      kind: 'avatar',
      user_id: ownerId,
      doc_key: storagePath,
      file_id: null,
      drive_file_id: made.id,
      drive_folder_id: folderId,
      storage_path: storagePath,
      name: 'avatar-' + ts36 + '.jpg',
      mime: v.mime,
      size: bytes.length,
      checksum,
      migrated: false,
      updated_at: new Date().toISOString(),
    }, 'kind,user_id,doc_key');
    return json(200, { ok: true, storagePath, mime: v.mime, size: bytes.length });
  }

  return err(400, 'Jenis unggahan tidak dikenal (kind).', 'BAD_KIND');
}

/* ==================================================================
   Sumber berkas berlapis (migrasi aman) — mengembalikan bytes + mime.
   ================================================================== */
interface SourceResult { bytes: Uint8Array; mime: string; via: string }

function legacySource(f: Record<string, unknown>, dfltMime: string): SourceResult | null {
  const data = rowStr(f, 'data');
  if (data && data.indexOf('data:') === 0) {
    const m = /^data:([^;,]+)?(;base64)?,(.*)$/.exec(data);
    if (m) {
      const b = b64ToBytes(m[3]);
      if (b && b.length) return { bytes: b, mime: m[1] || dfltMime, via: 'legacy-data' };
    }
  }
  const dataB = rowStr(f, 'data_b');
  if (dataB) {
    const hex = dataB.replace(/^\\x/, '').replace(/^\\/, '');
    if (/^[0-9a-f]+$/i.test(hex) && hex.length > 2) {
      const out = new Uint8Array(hex.length / 2);
      for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.substr(i * 2, 2), 16);
      return { bytes: out, mime: dfltMime, via: 'legacy-bytea' };
    }
  }
  return null;
}

async function dokumenSource(f: Record<string, unknown>): Promise<SourceResult | null> {
  const fid = rowNum(f, 'id');
  const owner = rowStr(f, 'user_id') || '';
  const key = rowStr(f, 'key') || '';
  // 1) Drive (baris baru hasil unggahan EF / hasil migrasi)
  let refs: Record<string, unknown>[] = [];
  if (fid != null) {
    refs = await safeSel('drive_files', 'file_id=eq.' + fid + '&select=drive_file_id,mime,name&limit=1');
  }
  if (!refs.length) {
    refs = await safeSel('drive_files', 'kind=eq.dokumen&user_id=eq.' + encodeURIComponent(owner) +
      '&doc_key=eq.' + encodeURIComponent(key) + '&select=drive_file_id,mime,name&limit=1');
  }
  if (refs.length) {
    try {
      const bytes = await downloadFile(String(refs[0].drive_file_id));
      if (bytes.length) return { bytes, mime: rowStr(refs[0], 'mime') || rowStr(f, 'mime') || 'application/octet-stream', via: 'drive' };
    } catch (_e) {
      // Berkas Drive tidak terjangkau/hilang → jatuh ke sumber berikutnya
      // (jangan gagalkan pratinjau bila masih ada salinan migrasi/legacy).
    }
  }
  // 2) Storage (baris lama belum dimigrasikan)
  const spath = rowStr(f, 'storage_path');
  const bucket = rowStr(f, 'bucket') || 'dokumen-pelamar';
  if (spath) {
    const bytes = await storageDownloadBytes(bucket, spath);
    if (bytes && bytes.length) return { bytes, mime: rowStr(f, 'mime') || 'application/octet-stream', via: 'storage' };
  }
  return null;
}

/* ==================================================================
   2) DRIVE-PREVIEW (GET)
   ?kind=dokumen&id=<files.id>[&mode=dataurl]
   ?kind=template&key=<templates.key>[&mode=dataurl]
   ?kind=avatar&path=<path avatar>[&mode=dataurl]
   ================================================================== */
export async function handlePreview(req: Request): Promise<Response> {
  const actor = await resolveActor(req);
  if (!actor) return err(401, 'Mode publik tidak memiliki akses ke dokumen.', 'UNAUTHENTICATED');
  const u = new URL(req.url);
  const kind = u.searchParams.get('kind') || 'dokumen';
  const mode = u.searchParams.get('mode') || '';
  const cors = corsHeaders(req);

  /* ---------- dokumen pelamar ---------- */
  if (kind === 'dokumen') {
    const idRaw = u.searchParams.get('id');
    if (!/^\d{1,12}$/.test(String(idRaw || ''))) return err(400, 'ID berkas tidak valid.', 'BAD_ID');
    const f = await sbSelectOne('files', 'id=eq.' + idRaw + '&select=id,user_id,key,name,mime,size,bucket,storage_path,checksum,uploaded_at');
    if (!f) return err(404, 'Berkas tidak ditemukan.', 'NO_FILE');
    const owner = rowStr(f, 'user_id') || '';
    const auth = await canReadDokumen(actor, owner);
    if (!auth.ok) return err(auth.status, auth.code === 'UNIT_FORBIDDEN'
      ? 'Akses ditolak — berkas berada di luar kewenangan unit Anda.'
      : 'Anda tidak memiliki akses ke berkas tersebut.', auth.code);
    await logDocumentAccess({
      file_id: Number(idRaw), user_id: owner, actor_id: actor.appId, actor_role: actor.role,
      action: 'PRATINJAU_DRIVE', ok: true,
    });
    let src = await dokumenSource(f);
    if (!src) {
      // Sumber terakhir: kolom legacy era Neon (dipanggil hanya bila perlu)
      const legacy = await sbSelectOne('files', 'id=eq.' + idRaw + '&select=data,data_b');
      if (legacy) src = legacySource(legacy, rowStr(f, 'mime') || 'application/octet-stream');
    }
    if (!src) return err(404, 'Isi berkas tidak tersedia di penyimpanan — metadata tercatat tetapi dokumen hilang. Cek Monitor Dokumen (Superadmin).', 'EMPTY_FILE');
    if (mode === 'dataurl') {
      return json(200, { ok: true, id: Number(idRaw), key: rowStr(f, 'key'), name: rowStr(f, 'name'), mime: src.mime,
        size: src.bytes.length, checksum: rowStr(f, 'checksum'), integrity: 'ok', source: src.via,
        uploadedAt: rowStr(f, 'uploaded_at'), dataUrl: bytesToDataUrl(src.bytes, src.mime) }, cors);
    }
    const nm = String(rowStr(f, 'name') || 'dokumen').replace(/[\r\n\t"\\]/g, ' ').trim();
    return new Response(src.bytes.slice().buffer as ArrayBuffer, {
      status: 200,
      headers: Object.assign({}, cors, {
        'Content-Type': src.mime,
        'Content-Disposition': "inline; filename*=UTF-8''" + encodeURIComponent(nm || 'dokumen'),
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      }),
    });
  }

  /* ---------- template panitia ---------- */
  if (kind === 'template') {
    if (!canReadTemplate(actor)) return err(403, 'Masuk dengan akun SIREK untuk mengakses template.', 'FORBIDDEN');
    const key = String(u.searchParams.get('key') || '').trim();
    if (!/^[a-z0-9][a-z0-9-]{0,59}$/i.test(key)) return err(400, 'Kunci template tidak valid.', 'BAD_KEY');
    const t = await sbSelectOne('templates', 'key=eq.' + encodeURIComponent(key) + '&select=key,name,mime,size,bucket,storage_path,uploaded_at');
    if (!t) return err(404, 'Template belum diunggah panitia.', 'NO_FILE');
    let src: SourceResult | null = null;
    const refs = await safeSel('drive_files', 'kind=eq.template&user_id=eq._sistem&doc_key=eq.' +
      encodeURIComponent(key) + '&select=drive_file_id,mime,name&limit=1');
    if (refs.length) {
      try {
        const bytes = await downloadFile(String(refs[0].drive_file_id));
        if (bytes.length) src = { bytes, mime: rowStr(refs[0], 'mime') || rowStr(t, 'mime') || 'application/pdf', via: 'drive' };
      } catch (_e) { /* jatuh ke fallback Storage/legacy */ }
    }
    if (!src) {
      const spath = rowStr(t, 'storage_path');
      if (spath) {
        const bytes = await storageDownloadBytes(rowStr(t, 'bucket') || 'template-dokumen', spath);
        if (bytes && bytes.length) src = { bytes, mime: rowStr(t, 'mime') || 'application/pdf', via: 'storage' };
      }
    }
    if (!src) return err(404, 'Berkas template tidak tersedia — minta panitia mengunggah ulang.', 'EMPTY_FILE');
    const nm = String(rowStr(t, 'name') || (key + '-template')).replace(/[\r\n\t"\\]/g, ' ').trim();
    if (mode === 'dataurl') {
      return json(200, { ok: true, key, name: nm, mime: src.mime, size: src.bytes.length, source: src.via, dataUrl: bytesToDataUrl(src.bytes, src.mime) }, cors);
    }
    const ascii = nm.replace(/[^\x20-\x7E]/g, '_').replace(/"/g, '');
    return new Response(src.bytes.slice().buffer as ArrayBuffer, {
      status: 200,
      headers: Object.assign({}, cors, {
        'Content-Type': src.mime,
        'Content-Disposition': 'attachment; filename="' + ascii + '"; filename*=UTF-8\'\'' + encodeURIComponent(nm),
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      }),
    });
  }

  /* ---------- avatar ---------- */
  if (kind === 'avatar') {
    const path = String(u.searchParams.get('path') || '').trim();
    if (!/^avatar\/[A-Za-z0-9._-]+\/[A-Za-z0-9._-]+$/.test(path)) return err(400, 'Path avatar tidak valid.', 'BAD_PATH');
    const m = /^avatar\/([^/]+)\//.exec(path);
    const owner = m ? m[1] : '';
    if (!canReadAvatar(actor, owner)) return err(403, 'Anda tidak memiliki akses ke foto profil tersebut.', 'FORBIDDEN_FILE');
    let src: SourceResult | null = null;
    const refs = await safeSel('drive_files', 'kind=eq.avatar&doc_key=eq.' + encodeURIComponent(path) +
      '&select=drive_file_id,mime&limit=1');
    if (refs.length) {
      try {
        const bytes = await downloadFile(String(refs[0].drive_file_id));
        if (bytes.length) src = { bytes, mime: rowStr(refs[0], 'mime') || 'image/jpeg', via: 'drive' };
      } catch (_e) { /* jatuh ke fallback Storage */ }
    }
    if (!src) {
      const bytes = await storageDownloadBytes('arsip-sirek', path);
      if (bytes && bytes.length) src = { bytes, mime: 'image/jpeg', via: 'storage' };
    }
    if (!src) return err(404, 'Foto profil tidak tersedia.', 'EMPTY_FILE');
    return new Response(src.bytes.slice().buffer as ArrayBuffer, {
      status: 200,
      headers: Object.assign({}, cors, {
        'Content-Type': src.mime,
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      }),
    });
  }

  return err(400, 'Jenis pratinjau tidak dikenal (kind).', 'BAD_KIND');
}

/* ==================================================================
   3) DRIVE-RECYCLE (POST) — penghapusan dengan jaring pengaman
   Body: { kind:'dokumen', id?, userKey?, key? } | { kind:'template', key }
   ================================================================== */
export async function handleRecycle(req: Request): Promise<Response> {
  const actor = await resolveActor(req);
  if (!actor) return err(401, 'Sesi tidak sah — masuk kembali ke SIREK.', 'UNAUTHENTICATED');
  const body = await readJson(req);
  if (!body) return err(400, 'Body tidak valid.', 'BAD_REQUEST');
  const kind = String(body.kind || 'dokumen');

  if (kind === 'dokumen') {
    const idRaw = body.id != null ? String(body.id) : '';
    const userKey = String(body.userKey || '');
    const key = String(body.key || '');
    let f: Record<string, unknown> | null = null;
    if (/^\d{1,12}$/.test(idRaw)) {
      f = await sbSelectOne('files', 'id=eq.' + idRaw + '&select=id,user_id,key,name,mime,bucket,storage_path');
    } else if (userKey && key) {
      if (!canWriteDokumen(actor, userKey)) return err(403, 'Anda tidak memiliki akses ke berkas tersebut.', 'FORBIDDEN_FILE');
      f = await sbSelectOne('files', 'user_id=eq.' + encodeURIComponent(userKey) + '&key=eq.' +
        encodeURIComponent(key) + '&lamaran_id=is.null&order=id.desc&select=id,user_id,key,name,mime,bucket,storage_path');
    }
    if (!f) return err(404, 'Berkas tidak ditemukan.', 'NO_FILE');
    const owner = rowStr(f, 'user_id') || '';
    if (!canWriteDokumen(actor, owner)) return err(403, 'Anda tidak memiliki akses ke berkas tersebut.', 'FORBIDDEN_FILE');
    const fileId = rowNum(f, 'id');

    let recycled = 'none';
    const refs = await safeSel('drive_files', 'file_id=eq.' + fileId + '&kind=eq.dokumen&select=drive_file_id&limit=1');
    if (!refs.length) {
      const rk = await safeSel('drive_files', 'kind=eq.dokumen&user_id=eq.' + encodeURIComponent(owner) +
        '&doc_key=eq.' + encodeURIComponent(rowStr(f, 'key') || '') + '&select=drive_file_id&limit=1');
      if (rk.length) refs.push(rk[0]);
    }
    if (refs.length) {
      const driveId = String(refs[0].drive_file_id);
      const recFolder = await ensureRecycleFolder(String(fileId));
      const meta = await getFileMeta(driveId);
      const removeParents = meta && meta.parents && meta.parents.length ? meta.parents[0] : undefined;
      await moveNode(driveId, { addParents: recFolder, removeParents });
      recycled = 'drive';
      try {
        await sbInsert('drive_recycle', {
          user_id: owner,
          doc_key: rowStr(f, 'key') || '',
          kind: 'dokumen',
          drive_file_id: driveId,
          drive_recycle_path: 'ARSIP_SIREK/recycle/' + fileId,
          name: rowStr(f, 'name'),
          mime: rowStr(f, 'mime'),
          size: rowNum(f, 'size'),
          recycled_by: actor.appId,
        });
      } catch (_e) { /* catatan recycle best-effort */ }
      try { await sbUpdate('drive_files', 'drive_file_id=eq.' + driveId, { file_id: null, updated_at: new Date().toISOString() }); } catch (_e) {}
    } else {
      // Baris lama belum di Drive → parity mekanisme lama (Storage recycle)
      const spath = rowStr(f, 'storage_path');
      if (spath) {
        const okRec = await storageRecycleObject(rowStr(f, 'bucket') || 'dokumen-pelamar', spath, 'arsip-sirek', 'recycle/' + fileId + '/' + String(rowStr(f, 'name') || rowStr(f, 'key') || 'berkas'));
        recycled = okRec ? 'storage' : 'none';
      }
    }
    // Hapus baris metadata via service (trigger files_recycle menyelamatkan otomatis)
    try { await sbDelete('files', 'id=eq.' + fileId); } catch (_e) { /* baris mungkin sudah dihapus klien */ }
    return json(200, { ok: true, recycled });
  }

  if (kind === 'template') {
    if (!canWriteTemplate(actor)) return err(403, 'Hanya Superadmin yang dapat menghapus template.', 'FORBIDDEN');
    const key = String(body.key || '');
    const t = await sbSelectOne('templates', 'key=eq.' + encodeURIComponent(key) + '&select=key,name,bucket,storage_path');
    if (!t) return json(200, { ok: true, recycled: 'none' });
    let recycled = 'none';
    const refs = await safeSel('drive_files', 'kind=eq.template&user_id=eq._sistem&doc_key=eq.' +
      encodeURIComponent(key) + '&select=drive_file_id&limit=1');
    if (refs.length) {
      const driveId = String(refs[0].drive_file_id);
      const recFolder = await ensureRecycleFolder('tpl-' + key);
      const meta = await getFileMeta(driveId);
      const removeParents = meta && meta.parents && meta.parents.length ? meta.parents[0] : undefined;
      await moveNode(driveId, { addParents: recFolder, removeParents });
      recycled = 'drive';
    } else if (rowStr(t, 'storage_path')) {
      const okRec = await storageRecycleObject(rowStr(t, 'bucket') || 'template-dokumen', rowStr(t, 'storage_path') as string, 'arsip-sirek', 'recycle/tpl-' + key + '/' + String(rowStr(t, 'name') || key));
      recycled = okRec ? 'storage' : 'none';
    }
    try { await sbUpdate('drive_files', 'kind=eq.template&user_id=eq._sistem&doc_key=eq.' + encodeURIComponent(key), { file_id: null, updated_at: new Date().toISOString() }); } catch (_e) {}
    return json(200, { ok: true, recycled });
  }

  return err(400, 'Jenis recycle tidak dikenal (kind).', 'BAD_KIND');
}

/* ==================================================================
   4) DRIVE-REPARENT (POST) — pindahkan folder pelamar ke folder
   pengajuan (formasi) setelah lamaran disubmit.
   Body: { lowonganId } (pelamar milik sendiri) | { userKey, lowonganId }
   ================================================================== */
export async function handleReparent(req: Request): Promise<Response> {
  const actor = await resolveActor(req);
  if (!actor) return err(401, 'Sesi tidak sah.', 'UNAUTHENTICATED');
  const body = await readJson(req);
  if (!body) return err(400, 'Body tidak valid.', 'BAD_REQUEST');
  const lowonganId = String(body.lowonganId || '');
  if (!/^[A-Za-z0-9_-]{1,80}$/.test(lowonganId)) return err(400, 'lowonganId tidak valid.', 'BAD_REQUEST');
  const userKey = String(body.userKey || '') || (actor.appId as string);
  if (userKey !== actor.appId && !actor.isSuper) return err(403, 'Tidak berwenang.', 'FORBIDDEN');

  const lo = await sbSelectOne('lowongan', 'id=eq.' + encodeURIComponent(lowonganId) + '&select=id,jabatan,unit');
  if (!lo) return err(404, 'Lowongan tidak ditemukan.', 'NO_LO');
  const lam = await safeSel('lamaran', 'pelamar_id=eq.' + encodeURIComponent(userKey) +
    '&lowongan_id=eq.' + encodeURIComponent(lowonganId) + '&select=id&limit=1');
  if (!lam.length) return err(404, 'Pengajuan (lamaran) tidak ditemukan untuk pasangan pelamar-lowongan ini.', 'NO_LAMARAN');

  const owner = await safeSel('users', 'id=eq.' + encodeURIComponent(userKey) + '&select=id,name&limit=1');
  const pf = await ensurePelamarFolders({
    userId: userKey,
    nama: owner.length ? String(owner[0].name || '') : 'Pelamar',
    lowongan: { id: String(lo.id), jabatan: String(lo.jabatan || ''), unit: rowStr(lo, 'unit') },
    ensureKategori: true,
  });
  // Bila folder pelamar tadinya di BELUM-PENGAJUAN → pindahkan ke folder formasi.
  const reg = await sbSelectOne('drive_folders', 'drive_key=eq.' + encodeURIComponent(pf.pelamarKey) + '&select=folder_id,parent_key');
  let moved = false;
  if (reg && reg.parent_key === 'belumpengajuan-root' && pf.formasiFolderId) {
    const belumId = await resolveBelumParentId();
    await moveNode(String(reg.folder_id), { addParents: pf.formasiFolderId, removeParents: belumId });
    await sbUpdate('drive_folders', 'drive_key=eq.' + encodeURIComponent(pf.pelamarKey), { parent_key: pf.formasiKey });
    moved = true;
  }
  return json(200, { ok: true, moved, folderKey: pf.pelamarKey });
}

async function resolveBelumParentId(): Promise<string | undefined> {
  const reg = await sbSelectOne('drive_folders', 'drive_key=eq.belumpengajuan-root&select=folder_id');
  return reg && reg.folder_id ? String(reg.folder_id) : undefined;
}

/* ==================================================================
   5) DRIVE-AUDIT (GET, superadmin) — pemetaan fisik Drive untuk
   Monitor Dokumen (parity storageMapOf versi Storage).
   ================================================================== */
export async function handleAudit(req: Request): Promise<Response> {
  const actor = await resolveActor(req);
  if (!actor) return err(401, 'Sesi tidak sah.', 'UNAUTHENTICATED');
  if (!actor.isSuper) return err(403, 'Monitor dokumen hanya dapat diakses oleh Superadmin.', 'FORBIDDEN');
  const roots = await ensureRootFolders();

  const mapByPath: Record<string, { name: string; size: number; mime: string; driveFileId: string }> = {};
  const list: { id: string; name: string; size: number; mime: string; path: string }[] = [];

  async function walk(folderId: string, prefix: string, depth: number): Promise<void> {
    if (depth > 4) return;
    let pageToken: string | undefined = undefined;
    do {
      const page = await listFolder(folderId, pageToken);
      for (const f of page.files) {
        const isFolder = f.mimeType === 'application/vnd.google-apps.folder';
        const p = prefix + f.name + (isFolder ? '/' : '');
        if (!isFolder) {
          const size = Number(f.size || 0);
          list.push({ id: f.id, name: f.name, size, mime: f.mimeType, path: p });
        }
        if (isFolder) await walk(f.id, p, depth + 1);
      }
      pageToken = page.nextPageToken;
    } while (pageToken);
  }
  await walk(roots.rootId, 'DOKUMEN_PELAMAR_SIREK/', 1);
  await walk(roots.templateId, 'TEMPLATE_DOKUMEN_SIREK/', 1);
  await walk(roots.arsipId, 'ARSIP_SIREK/', 1);

  // Petakan metadata drive_files → path logis (untuk docMonScan parity)
  let off = 0;
  for (;;) {
    const rows = await sbSelect('drive_files', 'select=kind,user_id,doc_key,file_id,drive_file_id,storage_path,mime,size&order=id.asc&limit=1000&offset=' + off);
    for (const r of rows) {
      const p = rowStr(r, 'storage_path');
      if (!p) continue;
      mapByPath[p] = {
        name: rowStr(r, 'doc_key') || '',
        size: Number(r.size || 0),
        mime: rowStr(r, 'mime') || '',
        driveFileId: rowStr(r, 'drive_file_id') || '',
      };
    }
    if (rows.length < 1000) break;
    off += 1000;
  }

  return json(200, { ok: true, driveCount: list.length, metadataRows: Object.keys(mapByPath).length, mapByPath, list });
}

/* ==================================================================
   6) DRIVE-BIND (POST) — sambungkan baris files (hasil upsert klien)
   dengan identitas Drive yang dibuat drive-upload.
   Body: { userKey, key } | { templateKey } | { avatarPath }
   ================================================================== */
export async function handleBind(req: Request): Promise<Response> {
  const actor = await resolveActor(req);
  if (!actor) return err(401, 'Sesi tidak sah.', 'UNAUTHENTICATED');
  const body = await readJson(req);
  if (!body) return err(400, 'Body tidak valid.', 'BAD_REQUEST');

  const userKey = String(body.userKey || '');
  const key = String(body.key || '');
  if (userKey && key) {
    if (userKey !== actor.appId && !actor.isSuper) return err(403, 'Tidak berwenang.', 'FORBIDDEN');
    const f = await sbSelectOne('files', 'user_id=eq.' + encodeURIComponent(userKey) + '&key=eq.' +
      encodeURIComponent(key) + '&lamaran_id=is.null&order=id.desc&select=id,user_id,key');
    if (!f) return json(200, { ok: true, bound: false, note: 'Baris files belum ada — bind dapat diulang.' });
    const upd = await sbUpdate('drive_files', 'kind=eq.dokumen&user_id=eq.' + encodeURIComponent(userKey) +
      '&doc_key=eq.' + encodeURIComponent(key) + '&file_id=is.null', { file_id: Number(f.id), updated_at: new Date().toISOString() });
    return json(200, { ok: true, bound: upd.length > 0, fileId: Number(f.id) });
  }

  const avatarPath = String(body.avatarPath || '');
  if (avatarPath) {
    if (actor.appId && !actor.isSuper && avatarPath.indexOf('avatar/' + actor.appId + '/') !== 0) {
      return err(403, 'Tidak berwenang.', 'FORBIDDEN');
    }
    await sbUpdate('drive_files', 'kind=eq.avatar&doc_key=eq.' + encodeURIComponent(avatarPath), { updated_at: new Date().toISOString() });
    return json(200, { ok: true, bound: true });
  }

  return err(400, 'Parameter bind tidak lengkap.', 'BAD_REQUEST');
}

/* ---------- util tipe yang menunggu dipakai handler lain ---------- */
export type { Actor };
export { jsonValue };
