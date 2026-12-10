/**
 * SIREK Document API - Cloudflare Worker untuk Cloudflare R2.
 * Satu-satunya jalur akses dokumen pelamar:
 * - Upload: presigned PUT (berkas mengalir langsung browser -> R2, hemat biaya egress).
 * - Akses: presigned GET berjangka pendek (signed URL), dengan pemeriksaan
 *   kepemilikan/peran melalui Supabase (service role, hanya di sisi server).
 * - Semua kredensial R2 dan Service Role Key berada di Worker, tidak pernah di frontend.
 */
import { AwsClient } from 'aws4fetch';

export interface Env {
  DOCUMENTS: R2Bucket;
  SUPABASE_URL: string;
  SUPABASE_SERVICE_ROLE_KEY: string;
  SUPABASE_JWT_SECRET: string;
  R2_ACCOUNT_ID: string;
  R2_ACCESS_KEY_ID: string;
  R2_SECRET_ACCESS_KEY: string;
  R2_BUCKET_NAME: string;
}

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET,POST,DELETE,OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, apikey',
  'Access-Control-Max-Age': '86400',
};
const PRESIGN_UPLOAD_TTL = 600;
const PRESIGN_GET_TTL = 300;
/** Rate limit per-isolate sederhana; aturan WAF Cloudflare direkomendasikan untuk produksi. */
const rateBuckets = new Map<string, { count: number; resetAt: number }>();
const RATE_LIMIT = 60;
const RATE_WINDOW_MS = 60_000;

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', ...CORS },
  });
}
function fail(message: string, status = 400): Response {
  return json({ ok: false, error: message }, status);
}

/* ---------- Verifikasi JWT Supabase (HS256) ---------- */

function b64urlToBytes(s: string): Uint8Array {
  const pad = s.length % 4 === 0 ? '' : '='.repeat(4 - (s.length % 4));
  const b64 = atob(s.replace(/-/g, '+').replace(/_/g, '/') + pad);
  return Uint8Array.from(b64, (c) => c.charCodeAt(0));
}

async function verifyJwt(token: string, secret: string): Promise<{ sub: string; email?: string } | null> {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const [h, p, s] = parts;
    const header = JSON.parse(new TextDecoder().decode(b64urlToBytes(h)));
    if (header.alg !== 'HS256') return null;
    const key = await crypto.subtle.importKey(
      'raw', new TextEncoder().encode(secret),
      { name: 'HMAC', hash: 'SHA-256' }, false, ['verify'],
    );
    const ok = await crypto.subtle.verify('HMAC', key, b64urlToBytes(s), new TextEncoder().encode(`${h}.${p}`));
    if (!ok) return null;
    const payload = JSON.parse(new TextDecoder().decode(b64urlToBytes(p)));
    if (payload.exp && payload.exp * 1000 < Date.now()) return null;
    return { sub: payload.sub, email: payload.email };
  } catch {
    return null;
  }
}

/* ---------- Supabase REST (service role, hanya server) ---------- */

async function sb<T>(env: Env, path: string, init?: RequestInit): Promise<T[]> {
  const url = `${env.SUPABASE_URL}/rest/v1/${path}`;
  const res = await fetch(url, {
    ...init,
    headers: {
      apikey: env.SUPABASE_SERVICE_ROLE_KEY,
      Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
      // PATCH tanpa header ini mengembalikan 204 tanpa isi, sehingga
      // res.json() di bawah melempar galat padahal mutasi berhasil.
      ...(init?.method === 'PATCH' ? { Prefer: 'return=representation' } : {}),
      ...(init?.headers ?? {}),
    },
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`Supabase REST ${res.status}: ${text.slice(0, 200)}`);
  }
  // DELETE (dan PATCH tanpa Prefer) mengembalikan 204 tanpa isi: bukan galat.
  const text = await res.text();
  if (!text) return [] as T[];
  try {
    return JSON.parse(text) as T[];
  } catch {
    return [] as T[];
  }
}

async function logAudit(env: Env, actorId: string, action: string, entityId: string, summary: string): Promise<void> {
  try {
    await sb(env, 'audit_logs', {
      method: 'POST',
      body: JSON.stringify({ actor_id: actorId, action, entity: 'document', entity_id: entityId, summary }),
    });
  } catch {
    /* audit gagal tidak boleh menggagalkan akses */
  }
}

/* ---------- Rate limit ---------- */

function rateLimited(key: string): boolean {
  const now = Date.now();
  const bucket = rateBuckets.get(key);
  if (!bucket || bucket.resetAt < now) {
    rateBuckets.set(key, { count: 1, resetAt: now + RATE_WINDOW_MS });
    return false;
  }
  bucket.count += 1;
  return bucket.count > RATE_LIMIT;
}

/* ---------- Util ---------- */

function extOf(fileName: string): string {
  const parts = fileName.split('.');
  const ext = parts.length > 1 ? parts.pop()!.toLowerCase().replace(/[^a-z0-9]/g, '') : 'bin';
  return ext || 'bin';
}

interface DocType {
  id: string; code: string; name: string; required: boolean;
  max_size_mb: number; allowed_mimes: string[];
}
interface AppRow {
  id: string; applicant_id: string; stage: string;
}
interface DocRow {
  id: string; application_id: string; applicant_id: string; type_id: string;
  object_key: string; file_name: string; mime_type: string; size_bytes: number;
  status: string;
}

async function getUserRoles(env: Env, userId: string): Promise<string[]> {
  const rows = await sb<{ role: string }>(
    env, `user_roles?user_id=eq.${userId}&select=role`,
  );
  return rows.map((r) => r.role);
}

async function r2Client(env: Env): Promise<AwsClient> {
  return new AwsClient({
    accessKeyId: env.R2_ACCESS_KEY_ID,
    secretAccessKey: env.R2_SECRET_ACCESS_KEY,
    service: 's3',
    region: 'auto',
  });
}

async function presign(env: Env, objectKey: string, method: 'PUT' | 'GET', ttl: number): Promise<string> {
  const client = await r2Client(env);
  const url = new URL(`https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com/${env.R2_BUCKET_NAME}/${objectKey}`);
  url.searchParams.set('X-Amz-Expires', String(ttl));
  const signed = await client.sign(
    new Request(url, { method }),
    { aws: { signQuery: true } },
  );
  return signed.url;
}

async function isStaff(env: Env, userId: string): Promise<boolean> {
  const roles = await getUserRoles(env, userId);
  return roles.some((r) => r !== 'applicant');
}

/* ---------- Handler ---------- */

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });

    const url = new URL(request.url);
    const route = `${request.method} ${url.pathname}`;

    try {
      const auth = request.headers.get('Authorization') ?? '';
      const token = auth.replace(/^Bearer\s+/i, '');
      const user = await verifyJwt(token, env.SUPABASE_JWT_SECRET);
      if (!user) return fail('Sesi tidak valid atau berakhir.', 401);
      if (rateLimited(user.sub)) return fail('Terlalu banyak permintaan. Coba lagi nanti.', 429);

      /* --- Minta presigned PUT untuk unggah/ganti --- */
      if (route === 'POST /api/documents/upload-url') {
        const body = (await request.json()) as {
          applicationId?: string; typeId?: string; documentId?: string;
          fileName?: string; mimeType?: string; sizeBytes?: number;
        };
        const fileName = (body.fileName ?? '').slice(0, 255);
        const mimeType = body.mimeType ?? 'application/octet-stream';
        const sizeBytes = Number(body.sizeBytes ?? 0);
        if (!fileName || !mimeType || !sizeBytes) return fail('Data berkas tidak lengkap.');

        const globalMax = Number(
          (await sb<{ value: string }>(env, 'system_settings?key=eq.upload_max_mb&select=value'))[0]?.value ?? 10,
        );

        let applicationId = body.applicationId ?? '';
        let typeId = body.typeId ?? '';
        let oldKey: string | null = null;

        if (body.documentId) {
          const docs = await sb<DocRow>(env, `application_documents?id=eq.${body.documentId}&select=*`);
          if (!docs[0]) return fail('Dokumen tidak ditemukan.', 404);
          if (docs[0].applicant_id !== user.sub) return fail('Anda tidak berwenang.', 403);
          if (docs[0].status === 'verified') return fail('Dokumen terverifikasi tidak dapat diganti. Hubungi verifikator.');
          applicationId = docs[0].application_id;
          typeId = docs[0].type_id;
          oldKey = docs[0].object_key;
        } else {
          const apps = await sb<AppRow>(
            env, `applications?id=eq.${applicationId}&applicant_id=eq.${user.sub}&select=id,applicant_id,stage`,
          );
          const app = apps[0];
          if (!app) return fail('Pendaftaran tidak ditemukan atau bukan milik Anda.', 403);
          if (!['registration', 'verification'].includes(app.stage)) {
            return fail('Anda tidak dapat mengunggah dokumen pada tahap ini.');
          }
        }

        const types = await sb<DocType>(env, `document_types?id=eq.${typeId}&select=*`);
        const type = types[0];
        if (!type) return fail('Jenis dokumen tidak valid.');
        if (!type.allowed_mimes.includes(mimeType)) {
          return fail(`Format berkas tidak didukung. Gunakan: ${type.allowed_mimes.join(', ')}.`);
        }
        if (sizeBytes > type.max_size_mb * 1024 * 1024) {
          return fail(`Ukuran berkas melebihi batas ${type.max_size_mb} MB.`);
        }
        if (sizeBytes > globalMax * 1024 * 1024) {
          return fail(`Ukuran berkas melebihi batas sistem ${globalMax} MB.`);
        }

        const objectKey = `documents/${applicationId}/${type.code.toLowerCase()}/${crypto.randomUUID()}.${extOf(fileName)}`;
        const uploadUrl = await presign(env, objectKey, 'PUT', PRESIGN_UPLOAD_TTL);
        await logAudit(
          env, user.sub, body.documentId ? 'replace_document_request' : 'upload_document_request',
          body.documentId ?? applicationId, `Minta unggah ${type.name}`,
        );
        return json({ ok: true, uploadUrl, objectKey, expiresIn: PRESIGN_UPLOAD_TTL, oldKey, typeId, applicationId });
      }

      /* --- Konfirmasi metadata setelah PUT berhasil --- */
      if (route === 'POST /api/documents/confirm') {
        const body = (await request.json()) as {
          documentId?: string; applicationId?: string; typeId?: string;
          objectKey?: string; fileName?: string; mimeType?: string; sizeBytes?: number;
        };
        if (!body.objectKey || !body.fileName || !body.mimeType) return fail('Data konfirmasi tidak lengkap.');
        const sizeBytes = Number(body.sizeBytes ?? 0);

        if (body.documentId) {
          const docs = await sb<DocRow>(env, `application_documents?id=eq.${body.documentId}&select=*`);
          const doc = docs[0];
          if (!doc) return fail('Dokumen tidak ditemukan.', 404);
          if (doc.applicant_id !== user.sub) return fail('Anda tidak berwenang.', 403);
          if (doc.status === 'verified') return fail('Dokumen terverifikasi tidak dapat diganti. Hubungi verifikator.');
          const updated = await sb<DocRow>(env, `application_documents?id=eq.${body.documentId}`, {
            method: 'PATCH',
            body: JSON.stringify({
              object_key: body.objectKey, file_name: body.fileName, mime_type: body.mimeType,
              size_bytes: sizeBytes, status: 'uploaded', notes: null, verified_at: null, verified_by: null,
            }),
          });
          // Hapus objek R2 lama hanya setelah metadata berhasil diperbarui.
          if (doc.object_key && doc.object_key !== body.objectKey) {
            await env.DOCUMENTS.delete(doc.object_key);
          }
          await logAudit(env, user.sub, 'upload', body.documentId, `Mengganti dokumen ${body.fileName}`);
          return json({ ok: true, document: updated[0] ?? null });
        }

        const apps = await sb<AppRow>(
          env, `applications?id=eq.${body.applicationId}&applicant_id=eq.${user.sub}&select=id,applicant_id,stage`,
        );
        const app = apps[0];
        if (!app) return fail('Pendaftaran tidak ditemukan.', 403);
        if (!['registration', 'verification'].includes(app.stage)) {
          return fail('Tahap pendaftaran sudah melewati pengunggahan dokumen.');
        }
        const inserted = await sb<DocRow>(env, 'application_documents', {
          method: 'POST',
          body: JSON.stringify({
            application_id: app.id, applicant_id: user.sub, type_id: body.typeId,
            object_key: body.objectKey, file_name: body.fileName, mime_type: body.mimeType,
            size_bytes: sizeBytes, status: 'uploaded',
          }),
        });
        await logAudit(env, user.sub, 'upload', app.id, `Mengunggah dokumen ${body.fileName}`);
        return json({ ok: true, document: inserted[0] ?? null });
      }

      /* --- Presigned GET (akses berjangka pendek) --- */
      const getUrl = url.pathname.match(/^\/api\/documents\/([\w-]+)\/url$/);
      if (request.method === 'GET' && getUrl) {
        const docs = await sb<DocRow>(env, `application_documents?id=eq.${getUrl[1]}&select=*`);
        const doc = docs[0];
        if (!doc) return fail('Dokumen tidak ditemukan.', 404);
        if (doc.applicant_id !== user.sub && !(await isStaff(env, user.sub))) {
          return fail('Anda tidak berwenang mengakses dokumen ini.', 403);
        }
        const accessUrl = await presign(env, doc.object_key, 'GET', PRESIGN_GET_TTL);
        await logAudit(env, user.sub, 'access_document', doc.id, 'Mengakses dokumen (signed URL)');
        return json({ ok: true, url: accessUrl, expiresIn: PRESIGN_GET_TTL });
      }

      /* --- Hapus dokumen milik sendiri (belum terverifikasi) atau oleh admin --- */
      const delUrl = url.pathname.match(/^\/api\/documents\/([\w-]+)$/);
      if (request.method === 'DELETE' && delUrl) {
        const docs = await sb<DocRow>(env, `application_documents?id=eq.${delUrl[1]}&select=*`);
        const doc = docs[0];
        if (!doc) return fail('Dokumen tidak ditemukan.', 404);
        const isAdmin = (await getUserRoles(env, user.sub)).includes('admin');
        if (doc.applicant_id !== user.sub && !isAdmin) return fail('Anda tidak berwenang.', 403);
        if (doc.applicant_id === user.sub && doc.status === 'verified') {
          return fail('Dokumen terverifikasi tidak dapat dihapus. Hubungi verifikator.');
        }
        await env.DOCUMENTS.delete(doc.object_key);
        await sb(env, `application_documents?id=eq.${doc.id}`, { method: 'DELETE' });
        await logAudit(env, user.sub, 'delete', doc.id, `Menghapus dokumen ${doc.file_name}`);
        return json({ ok: true });
      }

      return fail('Endpoint tidak ditemukan.', 404);
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Kesalahan tidak diketahui.';
      return fail(message, 500);
    }
  },
};
