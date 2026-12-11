// ============================================================
// SIREK — Cloudflare Worker: perantara dokumen Cloudflare R2.
// - Semua request wajib membawa JWT Supabase (verified server-side).
// - Upload: validasi tipe/ukuran → R2 PUT dengan object key terstruktur.
// - Download: otorisasi akses → signed URL R2 (berlaku terbatas).
// - Service role key TIDAK pernah dikirim ke frontend.
// Deploy: wrangler deploy (lihat docs/DEPLOYMENT.md)
// ============================================================
import { AwsClient } from 'aws4fetch';

const MAX_OBJECT_BYTES = 52428800; // 50 MB hard cap
const SIGNED_URL_EXPIRY_S = 300;   // 5 menit
const ALLOWED_MIME_DEFAULT = ['application/pdf', 'image/jpeg', 'image/png'];

// ---------- JWT (HS256, token Supabase) ----------
async function verifyJwt(token, secret) {
  try {
    const [h, p, s] = String(token).split('.');
    if (!h || !p || !s) return null;
    const data = new TextEncoder().encode(`${h}.${p}`);
    const key = await crypto.subtle.importKey('raw',
      new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
    const sig = Uint8Array.from(atobUrl(s), c => c.charCodeAt(0));
    const ok = await crypto.subtle.verify('HMAC', key, sig, data);
    if (!ok) return null;
    const claims = JSON.parse(atobUrl(p));
    if (claims.exp && claims.exp * 1000 < Date.now()) return null;
    if (claims.aud && claims.aud !== 'authenticated') return null;
    return claims;
  } catch (e) { return null; }
}
function atobUrl(s) {
  return atob(s.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(s.length / 4) * 4, '='));
}

// ---------- Supabase REST (service role) ----------
async function sb(env, path, init = {}) {
  const res = await fetch(`${env.SUPABASE_URL}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: env.SUPABASE_SERVICE_ROLE_KEY,
      Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,
      ...(init.headers || {}),
    },
  });
  if (!res.ok) throw new Error('Supabase REST gagal: ' + res.status);
  return res.json();
}

const json = (obj, status = 200) =>
  new Response(JSON.stringify(obj), { status, headers: { 'content-type': 'application/json' } });

// ---------- Otorisasi dokumen ----------
async function canAccessDoc(env, claims, doc) {
  if (doc.applicant_user_id === claims.sub) return true;
  const uid = claims.sub;
  // superadmin?
  const adminRows = await sb(env,
    `user_roles?select=roles!inner(key)&user_id=eq.${uid}&roles.key=eq.superadmin`);
  if (Array.isArray(adminRows) && adminRows.length) return true;
  // recruiter dengan penugasan pada unit/periode lamaran?
  const app = (await sb(env, `applications?id=eq.${doc.application_id}&select=period_id,vacancy_id,job_vacancies!inner(unit_id)`))[0];
  if (!app) return false;
  const unitId = app.job_vacancies.unit_id;
  const asg = await sb(env,
    `recruiter_assignments?user_id=eq.${uid}` +
    `&or=(period_id.is.null,period_id.eq.${app.period_id})` +
    `&or=(unit_id.is.null,unit_id.eq.${unitId})&limit=1`);
  return Array.isArray(asg) && asg.length > 0;
}

// ---------- Presigned URL ----------
async function presigned(env, key) {
  const client = new AwsClient({
    accessKeyId: env.R2_ACCESS_KEY_ID,
    secretAccessKey: env.R2_SECRET_ACCESS_KEY,
  });
  const url = new URL(`https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com/${env.R2_BUCKET}/${encodeURIComponent(key)}`);
  url.searchParams.set('X-Amz-Expires', String(SIGNED_URL_EXPIRY_S));
  const signed = await client.sign(new Request(url, { method: 'GET' }), {
    aws: { signQuery: true },
  });
  return signed.url;
}

// ---------- Handler ----------
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const cors = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'authorization, content-type',
      'Access-Control-Allow-Methods': 'POST, GET, DELETE, OPTIONS',
    };
    if (request.method === 'OPTIONS') return new Response(null, { headers: cors });

    try {
      const auth = request.headers.get('Authorization') || '';
      const token = auth.replace(/^Bearer\s+/i, '');
      if (!env.SUPABASE_JWT_SECRET) return json({ error: 'Worker belum dikonfigurasi (JWT secret).' }, 500);
      const claims = await verifyJwt(token, env.SUPABASE_JWT_SECRET);
      if (!claims) return json({ error: 'Tidak terautentikasi.' }, 401, );

      // ---------- UPLOAD ----------
      if (request.method === 'POST' && url.pathname === '/upload') {
        const form = await request.formData();
        const file = form.get('file');
        const applicationId = String(form.get('application_id') || '');
        const docTypeId = String(form.get('document_type_id') || '');
        if (!file || typeof file === 'string') return json({ error: 'Berkas tidak ditemukan.' }, 400);
        if (file.size > MAX_OBJECT_BYTES) return json({ error: 'Ukuran berkas melebihi batas sistem.' }, 413);

        // lamaran milik pengguna?
        const app = (await sb(env, `applications?id=eq.${applicationId}&select=id,applicant_user_id,status`))[0];
        if (!app) return json({ error: 'Lamaran tidak ditemukan.' }, 404);
        if (app.applicant_user_id !== claims.sub) return json({ error: 'Lamaran bukan milik Anda.' }, 403);
        const dt = (await sb(env, `document_types?id=eq.${docTypeId}&select=id,code,max_size_mb,allowed_mime,is_active`))[0];
        if (!dt || !dt.is_active) return json({ error: 'Jenis dokumen tidak valid.' }, 400);
        const allowed = dt.allowed_mime && dt.allowed_mime.length ? dt.allowed_mime : ALLOWED_MIME_DEFAULT;
        if (!allowed.includes(file.type)) return json({ error: `Tipe file ${file.type} tidak diizinkan untuk dokumen ini.` }, 415);
        if (file.size > dt.max_size_mb * 1024 * 1024) return json({ error: `Ukuran melebihi batas ${dt.max_size_mb} MB.` }, 413);

        // object key terstruktur: applications/{app}/docs/{docType}/{uuid}.{ext}
        const ext = (file.name.split('.').pop() || 'bin').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 5) || 'bin';
        const key = `applications/${applicationId}/docs/${dt.code}/${crypto.randomUUID()}.${ext}`;
        const buf = await file.arrayBuffer();
        if (buf.byteLength > MAX_OBJECT_BYTES) return json({ error: 'Ukuran berkas melebihi batas.' }, 413);
        await env.DOCS.put(key, buf, { httpMetadata: { contentType: file.type } });
        const digest = await crypto.subtle.digest('SHA-256', buf);
        const checksum = Array.from(new Uint8Array(digest)).map(b => b.toString(16).padStart(2, '0')).join('');
        return json({ object_key: key, checksum });
      }

      // ---------- DOWNLOAD (signed URL) ----------
      if (request.method === 'GET' && url.pathname.startsWith('/download/')) {
        const docId = url.pathname.split('/').pop();
        const docs = await sb(env, `application_documents?id=eq.${docId}&select=id,application_id,object_key,applicant_user_id`);
        const doc = docs && docs[0];
        if (!doc) return json({ error: 'Dokumen tidak ditemukan.' }, 404);
        if (!(await canAccessDoc(env, claims, doc))) return json({ error: 'Akses ditolak.' }, 403);
        const u = await presigned(env, doc.object_key);
        return json({ url: u, expires_in: SIGNED_URL_EXPIRY_S });
      }

      // ---------- DELETE ----------
      if (request.method === 'DELETE' && url.pathname.startsWith('/delete/')) {
        const docId = url.pathname.split('/').pop();
        const docs = await sb(env, `application_documents?id=eq.${docId}&select=id,object_key,applicant_user_id,application_id`);
        const doc = docs && docs[0];
        if (!doc) return json({ error: 'Dokumen tidak ditemukan.' }, 404);
        if (!(await canAccessDoc(env, claims, doc))) return json({ error: 'Akses ditolak.' }, 403);
        await env.DOCS.delete(doc.object_key);
        return json({ deleted: true });
      }

      return json({ error: 'Endpoint tidak dikenal.' }, 404);
    } catch (e) {
      return json({ error: e.message || 'Kesalahan worker.' }, 500);
    }
  },
};
