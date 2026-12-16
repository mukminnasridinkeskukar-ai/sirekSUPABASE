/* ==================================================================
   SIREK v2.4.0 — _shared/gdrive.ts
   Klien Google Drive API (service account) untuk Edge Functions.
   ------------------------------------------------------------------
   Prinsip (brief backend SIREK §1C & §5):
   - Google Drive = SATU-SATUNYA tempat penyimpanan dokumen.
   - Akses Drive hanya dari sisi server; kredensial service account
     TIDAK PERNAH turun ke frontend.
   - Tidak ada URL publik Drive, tidak ada redirect login Google, dan
     Drive File ID tidak dibocorkan ke klien — isi berkas selalu
     disalurkan melalui endpoint preview yang memvalidasi hak akses.
   ================================================================== */

import { env } from './supadb.ts';

/* ---------- Service account ---------- */
interface ServiceAccount {
  client_email: string;
  private_key: string;
  project_id?: string;
}

let SA_CACHE: ServiceAccount | null = null;

export function serviceAccount(): ServiceAccount | null {
  if (SA_CACHE) return SA_CACHE;
  const raw = env('GDRIVE_SERVICE_ACCOUNT_JSON', '');
  if (!raw) return null;
  try {
    const sa = JSON.parse(raw) as ServiceAccount;
    if (!sa.client_email || !sa.private_key) return null;
    SA_CACHE = sa;
    return sa;
  } catch (_e) {
    return null;
  }
}

export function driveConfigured(): boolean {
  return !!serviceAccount();
}

/* ---------- OAuth2: JWT assertion RS256 → access token ---------- */
let TOKEN_CACHE: { token: string; exp: number } | null = null;
const TOKEN_SKEW_MS = 60_000;

function b64url(bytes: Uint8Array | string): string {
  const bin = typeof bytes === 'string' ? bytes : String.fromCharCode(...bytes);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function pemToPkcs8Der(pem: string): Uint8Array {
  const body = pem
    .replace(/-----BEGIN PRIVATE KEY-----/g, '')
    .replace(/-----END PRIVATE KEY-----/g, '')
    .replace(/\s+/g, '');
  const bin = atob(body);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function rsaSign(jwtHead: string, jwtBody: string, pem: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'pkcs8',
    pemToPkcs8Der(pem).buffer as ArrayBuffer,
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const data = new TextEncoder().encode(jwtHead + '.' + jwtBody);
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, data.buffer as ArrayBuffer);
  return b64url(new Uint8Array(sig));
}

/** Access token dengan cache in-memory (skema token khas per instance). */
export async function getAccessToken(): Promise<string> {
  const now = Date.now();
  if (TOKEN_CACHE && TOKEN_CACHE.exp - TOKEN_SKEW_MS > now) return TOKEN_CACHE.token;
  const sa = serviceAccount();
  if (!sa) throw new Error('NO_DRIVE_CONFIG: GDRIVE_SERVICE_ACCOUNT_JSON belum diisi pada secrets Edge Functions.');
  const head = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claims = {
    iss: sa.client_email,
    scope: 'https://www.googleapis.com/auth/drive',
    aud: 'https://oauth2.googleapis.com/token',
    iat: Math.floor(now / 1000),
    exp: Math.floor(now / 1000) + 3600,
  };
  const body = b64url(JSON.stringify(claims));
  const sig = await rsaSign(head, body, sa.private_key);
  const assertion = head + '.' + body + '.' + sig;
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }).toString(),
  });
  if (!r.ok) throw new Error('DRIVE_AUTH ' + r.status + ': ' + (await r.text()).slice(0, 300));
  const tok = (await r.json()) as { access_token: string; expires_in: number };
  TOKEN_CACHE = { token: tok.access_token, exp: now + (tok.expires_in || 3600) * 1000 };
  return tok.access_token;
}

/* ---------- Drive API dasar ---------- */
const API = 'https://www.googleapis.com/drive/v3';
const UPLOAD_API = 'https://www.googleapis.com/upload/drive/v3';

async function driveFetch(path: string, init?: RequestInit): Promise<Response> {
  const token = await getAccessToken();
  const headers = Object.assign({ 'Authorization': 'Bearer ' + token }, init?.headers || {});
  return await fetch((path.startsWith('http') ? path : API + path), Object.assign({}, init, { headers }));
}

export interface DriveFileMeta {
  id: string;
  name: string;
  mimeType: string;
  size?: string;
  parents?: string[];
}

/** Buat folder (mimeType khusus folder). */
export async function createFolder(name: string, parentId: string): Promise<DriveFileMeta> {
  const r = await driveFetch('/files?fields=id,name,mimeType,parents', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name,
      mimeType: 'application/vnd.google-apps.folder',
      parents: parentId ? [parentId] : undefined,
    }),
  });
  if (!r.ok) throw new Error('DRIVE_MKDIR ' + r.status + ': ' + (await r.text()).slice(0, 300));
  return await r.json() as DriveFileMeta;
}

/** Cari folder anak bernama sama di bawah parent (anti duplikat). */
export async function findChildFolder(parentId: string, name: string): Promise<string | null> {
  const q = encodeURIComponent(
    `'${parentId}' in parents and name = ${JSON.stringify(name)} and mimeType = 'application/vnd.google-apps.folder' and trashed = false`
  );
  const r = await driveFetch('/files?q=' + q + '&fields=files(id,name)&pageSize=5');
  if (!r.ok) throw new Error('DRIVE_FIND ' + r.status + ': ' + (await r.text()).slice(0, 300));
  const out = (await r.json()) as { files?: { id: string }[] };
  return out.files && out.files.length ? out.files[0].id : null;
}

/** Unduh isi berkas (alt=media). */
export async function downloadFile(fileId: string): Promise<Uint8Array> {
  const r = await driveFetch(`/files/${encodeURIComponent(fileId)}?alt=media`);
  if (!r.ok) throw new Error('DRIVE_GET ' + r.status + ': ' + (await r.text()).slice(0, 300));
  return new Uint8Array(await r.arrayBuffer());
}

export async function getFileMeta(fileId: string): Promise<DriveFileMeta | null> {
  const r = await driveFetch(`/files/${encodeURIComponent(fileId)}?fields=id,name,mimeType,size,parents`);
  if (!r.ok) return null;
  return await r.json() as DriveFileMeta;
}

/** Unggah berkas baru (multipart/related, ukuran ≤ ~200 KB — sangat kecil). */
export async function uploadFile(opts: {
  name: string;
  mimeType: string;
  bytes: Uint8Array;
  parentId?: string;
}): Promise<DriveFileMeta> {
  const boundary = 'sirek-drive-upload-' + Date.now().toString(36);
  const meta = JSON.stringify({
    name: opts.name,
    parents: opts.parentId ? [opts.parentId] : undefined,
  });
  const pre = new TextEncoder().encode(
    '--' + boundary + '\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n' +
    meta + '\r\n--' + boundary + '\r\nContent-Type: ' + (opts.mimeType || 'application/octet-stream') + '\r\n\r\n'
  );
  const post = new TextEncoder().encode('\r\n--' + boundary + '--\r\n');
  const body = new Uint8Array(pre.length + opts.bytes.length + post.length);
  body.set(pre, 0);
  body.set(opts.bytes, pre.length);
  body.set(post, pre.length + opts.bytes.length);
  const token = await getAccessToken();
  const r = await fetch(UPLOAD_API + '/files?uploadType=multipart&fields=id,name,mimeType,size,parents', {
    method: 'POST',
    headers: {
      'Authorization': 'Bearer ' + token,
      'Content-Type': 'multipart/related; boundary=' + boundary,
    },
    body: body.buffer as ArrayBuffer,
  });
  if (!r.ok) throw new Error('DRIVE_UPLOAD ' + r.status + ': ' + (await r.text()).slice(0, 300));
  return await r.json() as DriveFileMeta;
}

/** Pindahkan berkas/folder antar folder (update parents). */
export async function moveNode(fileId: string, opts: { addParents?: string; removeParents?: string }): Promise<DriveFileMeta> {
  const qs = new URLSearchParams({ fields: 'id,name,parents', uploadType: 'media' });
  if (opts.addParents) qs.set('addParents', opts.addParents);
  if (opts.removeParents) qs.set('removeParents', opts.removeParents);
  const r = await driveFetch(`/files/${encodeURIComponent(fileId)}?` + qs.toString(), {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: '{}',
  });
  if (!r.ok) throw new Error('DRIVE_MOVE ' + r.status + ': ' + (await r.text()).slice(0, 300));
  return await r.json() as DriveFileMeta;
}

/** Daftar isi folder (tanpa trash, termasuk folder anak). */
export async function listFolder(folderId: string, pageToken?: string): Promise<{
  files: DriveFileMeta[];
  nextPageToken?: string;
}> {
  const q = encodeURIComponent(`'${folderId}' in parents and trashed = false`);
  const tok = pageToken ? '&pageToken=' + encodeURIComponent(pageToken) : '';
  const r = await driveFetch('/files?q=' + q + '&fields=nextPageToken,files(id,name,mimeType,size)&pageSize=1000' + tok);
  if (!r.ok) throw new Error('DRIVE_LIST ' + r.status + ': ' + (await r.text()).slice(0, 300));
  return await r.json() as { files: DriveFileMeta[]; nextPageToken?: string };
}
