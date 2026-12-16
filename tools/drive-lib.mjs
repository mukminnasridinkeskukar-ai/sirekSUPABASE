/* ==================================================================
   SIREK v2.4.0 — tools/drive-lib.mjs
   Pustaka bersama alat migrasi/verifikasi: klien Google Drive API
   (service account) + klien Supabase service_role + registry folder
   (tabel drive_folders, anti-duplikat — parity _shared/folders.ts).
   Dipakai oleh:
     - migrasi-storage-ke-drive.mjs
     - verifikasi-migrasi-drive.mjs
   ================================================================== */
import crypto from 'node:crypto';

/* ---------- env ---------- */
export function reqEnv(name) {
  const v = process.env[name];
  if (!v) {
    console.error(`[FATAL] Variabel lingkungan ${name} belum diisi. Lihat docs/PANDUAN-MIGRASI-DRIVE.md §Persiapan.`);
    process.exit(2);
  }
  return v;
}

export function serviceAccount() {
  return sa();
}

let SA = null;
function sa() {
  if (!SA) {
    const raw = process.env.GDRIVE_SERVICE_ACCOUNT_JSON || '';
    if (!raw) throw new Error('GDRIVE_SERVICE_ACCOUNT_JSON belum diisi.');
    SA = JSON.parse(raw.trim().startsWith('{') ? raw : (() => { throw new Error('GDRIVE_SERVICE_ACCOUNT_JSON harus JSON inline.'); })());
    if (!SA.client_email || !SA.private_key) throw new Error('GDRIVE_SERVICE_ACCOUNT_JSON tidak memuat client_email/private_key.');
    SA.private_key = SA.private_key.replace(/\\n/g, '\n');
  }
  return SA;
}

/* ---------- token (cache in-process) ---------- */
let TOKEN = null;
export async function accessToken() {
  const now = Date.now();
  if (TOKEN && TOKEN.exp - 60000 > now) return TOKEN.token;
  const s = sa();
  const head = Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT' })).toString('base64url');
  const body = Buffer.from(JSON.stringify({
    iss: s.client_email,
    scope: 'https://www.googleapis.com/auth/drive',
    aud: 'https://oauth2.googleapis.com/token',
    iat: Math.floor(now / 1000),
    exp: Math.floor(now / 1000) + 3600,
  })).toString('base64url');
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(head + '.' + body);
  const sig = signer.sign(s.private_key).toString('base64url');
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: head + '.' + body + '.' + sig,
    }).toString(),
  });
  if (!r.ok) throw new Error('DRIVE_AUTH ' + r.status + ': ' + (await r.text()).slice(0, 300));
  const j = await r.json();
  TOKEN = { token: j.access_token, exp: now + (j.expires_in || 3600) * 1000 };
  return TOKEN.token;
}

/* ---------- drive fetch dengan retry 429/5xx ---------- */
const API = 'https://www.googleapis.com/drive/v3';
const UPLOAD_API = 'https://www.googleapis.com/upload/drive/v3';

export async function driveFetch(url, init = {}, attempt = 0) {
  const token = await accessToken();
  const full = url.startsWith('http') ? url : API + url;
  const r = await fetch(full, {
    ...init,
    headers: { Authorization: 'Bearer ' + token, ...(init.headers || {}) },
  });
  if ((r.status === 429 || r.status >= 500) && attempt < 4) {
    const wait = 800 * Math.pow(2, attempt) + Math.floor(Math.random() * 300);
    await new Promise((res) => setTimeout(res, wait));
    return driveFetch(url, init, attempt + 1);
  }
  return r;
}

export async function driveDownloadBytes(fileId) {
  const r = await driveFetch(`/files/${encodeURIComponent(fileId)}?alt=media`);
  if (!r.ok) throw new Error('DRIVE_GET ' + r.status + ': ' + (await r.text()).slice(0, 200));
  return new Uint8Array(await r.arrayBuffer());
}

export async function driveMeta(fileId) {
  const r = await driveFetch(`/files/${encodeURIComponent(fileId)}?fields=id,name,mimeType,size,parents`);
  if (!r.ok) return null;
  return r.json();
}

export function buildMultipart(metaObj, bytes, mime) {
  const boundary = 'sirek-mig-' + crypto.randomBytes(8).toString('hex');
  const pre = Buffer.from(
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metaObj)}\r\n` +
    `--${boundary}\r\nContent-Type: ${mime || 'application/octet-stream'}\r\n\r\n`
  );
  const post = Buffer.from(`\r\n--${boundary}--\r\n`);
  return { boundary, body: Buffer.concat([pre, Buffer.from(bytes), post]) };
}

export async function driveUpload({ name, mimeType, bytes, parentId }) {
  const { boundary, body } = buildMultipart({ name, parents: parentId ? [parentId] : undefined }, bytes, mimeType);
  const r = await driveFetch(UPLOAD_API + '/files?uploadType=multipart&fields=id,name,mimeType,size,parents', {
    method: 'POST',
    headers: { 'Content-Type': 'multipart/related; boundary=' + boundary },
    body,
  });
  if (!r.ok) throw new Error('DRIVE_UPLOAD ' + r.status + ': ' + (await r.text()).slice(0, 300));
  return r.json();
}

export async function driveCreateFolder(name, parentId) {
  const r = await driveFetch('/files?fields=id,name,mimeType,parents', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, mimeType: 'application/vnd.google-apps.folder', parents: parentId ? [parentId] : undefined }),
  });
  if (!r.ok) throw new Error('DRIVE_MKDIR ' + r.status + ': ' + (await r.text()).slice(0, 300));
  return r.json();
}

export async function driveMove(fileId, { addParents, removeParents } = {}) {
  const qs = new URLSearchParams({ fields: 'id,name,parents', uploadType: 'media' });
  if (addParents) qs.set('addParents', addParents);
  if (removeParents) qs.set('removeParents', removeParents);
  const r = await driveFetch(`/files/${encodeURIComponent(fileId)}?` + qs.toString(), {
    method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: '{}',
  });
  if (!r.ok) throw new Error('DRIVE_MOVE ' + r.status + ': ' + (await r.text()).slice(0, 300));
  return r.json();
}

export async function driveList(folderId, pageToken) {
  const q = encodeURIComponent(`'${folderId}' in parents and trashed = false`);
  const tok = pageToken ? '&pageToken=' + encodeURIComponent(pageToken) : '';
  const r = await driveFetch('/files?q=' + q + '&fields=nextPageToken,files(id,name,mimeType,size)&pageSize=1000' + tok);
  if (!r.ok) throw new Error('DRIVE_LIST ' + r.status + ': ' + (await r.text()).slice(0, 300));
  return r.json();
}

export async function driveFindChild(parentId, name) {
  const q = encodeURIComponent(
    `'${parentId}' in parents and name = ${JSON.stringify(name)} and mimeType = 'application/vnd.google-apps.folder' and trashed = false`
  );
  const r = await driveFetch('/files?q=' + q + '&fields=files(id,name)&pageSize=5');
  if (!r.ok) throw new Error('DRIVE_FIND ' + r.status + ': ' + (await r.text()).slice(0, 300));
  const j = await r.json();
  return j.files && j.files.length ? j.files[0].id : null;
}

/* ---------- Supabase service_role REST ---------- */
export const SB_URL = () => String(process.env.SUPABASE_URL || '').replace(/\/+$/, '');
export const SB_KEY = () => String(process.env.SUPABASE_SERVICE_ROLE_KEY || '');

export async function sbRest(path, init = {}) {
  const r = await fetch(SB_URL() + '/rest/v1/' + path.replace(/^\/+/, ''), {
    ...init,
    headers: {
      apikey: SB_KEY(),
      Authorization: 'Bearer ' + SB_KEY(),
      'Content-Type': 'application/json',
      Accept: 'application/json',
      ...(init.headers || {}),
    },
  });
  return r;
}

export async function sbSelect(table, query) {
  const sep = query.indexOf('?') >= 0 ? '&' : '?';
  const r = await sbRest(table + sep + query);
  if (!r.ok) throw new Error('DB_SELECT ' + table + ' ' + r.status + ': ' + (await r.text()).slice(0, 300));
  return r.json();
}

export async function sbUpsert(table, row, onConflict) {
  const r = await sbRest(table + '?on_conflict=' + onConflict, {
    method: 'POST',
    headers: { Prefer: 'return=representation,resolution=merge-duplicates' },
    body: JSON.stringify(row),
  });
  if (!r.ok) throw new Error('DB_UPSERT ' + table + ' ' + r.status + ': ' + (await r.text()).slice(0, 300));
  return r.json();
}

export async function sbInsert(table, row) {
  const r = await sbRest(table, {
    method: 'POST',
    headers: { Prefer: 'return=representation' },
    body: JSON.stringify(row),
  });
  if (!r.ok) throw new Error('DB_INSERT ' + table + ' ' + r.status + ': ' + (await r.text()).slice(0, 300));
  return r.json();
}

export async function sbUpdate(table, query, patch) {
  const sep = query.indexOf('?') >= 0 ? '&' : '?';
  const r = await sbRest(table + sep + query, { method: 'PATCH', body: JSON.stringify(patch) });
  if (!r.ok) throw new Error('DB_UPDATE ' + table + ' ' + r.status + ': ' + (await r.text()).slice(0, 300));
  return r.json();
}

export async function sbSelectAll(table, sel, pageSize = 1000, maxRows = 200000) {
  const out = [];
  let off = 0;
  for (;;) {
    const rows = await sbSelect(table, `select=${sel}&limit=${pageSize}&offset=${off}`);
    out.push(...rows);
    if (rows.length < pageSize || out.length >= maxRows) break;
    off += pageSize;
  }
  return out;
}

/* ---------- Storage service_role ---------- */
export async function storageDownloadBytes(bucket, path) {
  const url = SB_URL() + '/storage/v1/object/' + encodeURIComponent(bucket) + '/' +
    path.split('/').map(encodeURIComponent).join('/');
  const r = await fetch(url, { headers: { apikey: SB_KEY(), Authorization: 'Bearer ' + SB_KEY() } });
  if (!r.ok) return null;
  const b = new Uint8Array(await r.arrayBuffer());
  return b.length ? b : null;
}

export async function storageListAll(bucket, prefix, max = 50000) {
  const out = [];
  let off = 0;
  for (;;) {
    const url = SB_URL() + `/storage/v1/object/list/${encodeURIComponent(bucket)}?prefix=${encodeURIComponent(prefix)}&limit=1000&offset=${off}`;
    const r = await fetch(url, {
      method: 'POST',
      headers: { apikey: SB_KEY(), Authorization: 'Bearer ' + SB_KEY(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ prefix, limit: 1000, offset: off, sortBy: { column: 'name', order: 'asc' } }),
    });
    if (!r.ok) break;
    const rows = await r.json();
    out.push(...(rows || []));
    if (!rows || rows.length < 1000 || out.length >= max) break;
    off += 1000;
  }
  return out;
}

/* ---------- registry folder (drive_folders) ---------- */
async function regGet(key) {
  const rows = await sbSelect('drive_folders', `drive_key=eq.${encodeURIComponent(key)}&select=folder_id`);
  return rows.length ? rows[0].folder_id : null;
}
async function regPut(key, name, folderId, parentKey) {
  await sbUpsert('drive_folders', { drive_key: key, parent_key: parentKey, name, folder_id: folderId }, 'drive_key');
}

export async function ensureFolder(key, name, parentId, parentKey, dry = false) {
  const cached = await regGet(key);
  if (cached) return cached;
  if (parentId) {
    const found = await driveFindChild(parentId, name).catch(() => null);
    if (found) { if (!dry) await regPut(key, name, found, parentKey); return found; }
  }
  const made = await driveCreateFolder(name, parentId || '');
  if (!dry) await regPut(key, name, made.id, parentKey);
  return made.id;
}

export async function ensureRoots({ dry = false } = {}) {
  const rootId = process.env.GDRIVE_ROOT_FOLDER_ID || '';
  if (!rootId) throw new Error('GDRIVE_ROOT_FOLDER_ID belum diisi (folder DOKUMEN_PELAMAR_SIREK).');
  if (!dry) await regPut('root', 'DOKUMEN_PELAMAR_SIREK', rootId, null);
  let templateId = process.env.GDRIVE_TEMPLATE_ROOT_ID || '';
  if (!templateId) templateId = await ensureFolder('template-root', 'TEMPLATE_DOKUMEN_SIREK', rootId, 'root', dry);
  let arsipId = process.env.GDRIVE_ARCHIVE_ROOT_ID || '';
  if (!arsipId) arsipId = await ensureFolder('arsip-root', 'ARSIP_SIREK', rootId, 'root', dry);
  const belumId = await ensureFolder('belumpengajuan-root', 'BELUM-PENGAJUAN', rootId, 'root', dry);
  return { rootId, templateId, arsipId, belumId };
}

/* ---------- struktur kategori (parity folders.ts) ---------- */
export const KATEGORI_NAMES = ['KTP', 'Ijazah', 'Transkrip Nilai', 'STR', 'CV', 'Surat Lamaran', 'Dokumen Pendukung'];
const KEY_TO_KATEGORI = {
  surat_lamaran: 'Surat Lamaran',
  identitas_ktp_npwp_kk: 'KTP',
  pendidikan_ijazah_transkrip_str: 'Ijazah',
  cv_sertifikat_pengalaman: 'CV',
  pasfoto: 'Dokumen Pendukung',
  ktp: 'KTP', kk: 'KTP', npwp: 'KTP', tabungan: 'KTP',
  ijazah: 'Ijazah', pendidikan: 'Ijazah',
  transkrip: 'Transkrip Nilai', transkrip_nilai: 'Transkrip Nilai',
  str: 'STR', str_sipp: 'STR',
  cv: 'CV', sertifikat: 'CV', skpengalaman: 'CV',
  suratlamaran: 'Surat Lamaran', sp: 'Surat Lamaran',
  foto: 'Dokumen Pendukung', skck: 'Dokumen Pendukung', sksehat: 'Dokumen Pendukung',
  'pkd-sedia': 'Dokumen Pendukung', 'pkd-kontrak': 'Dokumen Pendukung',
};
export function kategoriFor(docKey) {
  return KEY_TO_KATEGORI[docKey] || 'Dokumen Pendukung';
}

export function formasiFolderName(jabatan, unit) {
  const j = String(jabatan || 'Formasi').trim();
  const u = String(unit || '').trim() || 'Umum';
  return (j + ' — ' + u).replace(/[\\/:*?"<>|]/g, '-').slice(0, 120);
}

export async function ensurePelamarFolders({ userId, nama, lowongan, roots, ensureKategori = true, dry = false }) {
  let formasiKey = null, formasiId = null;
  if (lowongan && lowongan.id) {
    formasiKey = 'formasi:' + lowongan.id;
    formasiId = await ensureFolder(formasiKey, formasiFolderName(lowongan.jabatan, lowongan.unit), roots.rootId, 'root', dry);
  }
  const pelamarKey = 'pelamar:' + userId;
  const pelamarId = await ensureFolder(pelamarKey, (nama || 'Pelamar') + ' (' + userId + ')', formasiId || roots.belumId, formasiKey || 'belumpengajuan-root', dry);
  const byKategori = {};
  if (ensureKategori) {
    for (const kat of KATEGORI_NAMES) {
      byKategori[kat] = await ensureFolder('kat:' + pelamarKey + ':' + kat, kat, pelamarId, pelamarKey, dry);
    }
  }
  return { pelamarKey, pelamarId, formasiKey, formasiId, byKategori };
}

export function kategoriFolderId(pf, docKey) {
  return pf.byKategori[kategoriFor(docKey)] || pf.pelamarId;
}

/* ---------- util ---------- */
export function sha256Hex(bytes) {
  return crypto.createHash('sha256').update(bytes).digest('hex');
}

const DOC_STORAGE_NAMES = {
  surat_lamaran: 'surat-lamaran',
  identitas_ktp_npwp_kk: 'identitas-ktp-npwp-kk',
  pendidikan_ijazah_transkrip_str: 'pendidikan-ijazah-transkrip-str',
  cv_sertifikat_pengalaman: 'cv-sertifikat-pengalaman',
  pasfoto: 'pasfoto',
};
export function docStorageName(key) {
  return DOC_STORAGE_NAMES[key] || String(key).replace(/[^a-z0-9-]+/gi, '-').replace(/^-+|-+$/g, '').toLowerCase() || 'dokumen';
}
export function extOf(name, mime) {
  const m = /\.([A-Za-z0-9]{1,5})$/.exec(String(name || ''));
  if (m) return m[1].toLowerCase();
  const mm = { 'application/pdf': 'pdf', 'image/png': 'png', 'image/jpeg': 'jpg' };
  return mm[mime] || 'bin';
}
export function dataUrlToBytes(data) {
  const m = /^data:([^;,]+)?(;base64)?,(.*)$/.exec(String(data || ''));
  if (!m) return null;
  return { mime: m[1] || 'application/octet-stream', bytes: new Uint8Array(Buffer.from(m[3], 'base64')) };
}
export function byteaHexToBytes(s) {
  const hex = String(s || '').replace(/^\\x/, '');
  if (!/^[0-9a-f]+$/i.test(hex) || hex.length < 2) return null;
  return new Uint8Array(Buffer.from(hex, 'hex'));
}
