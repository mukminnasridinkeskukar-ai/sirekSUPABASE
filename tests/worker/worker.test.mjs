// ============================================================
// SIREK — Unit test Cloudflare Worker (mock R2 & Supabase REST)
// Jalankan: npm install && node worker.test.mjs
// ============================================================
import crypto from 'node:crypto';
import assert from 'node:assert';

// polyfill untuk lingkungan node (Node 24 sudah menyediakan globalThis.crypto)
if (!globalThis.atob) globalThis.atob = s => Buffer.from(s, 'base64').toString('binary');
if (!globalThis.btoa) globalThis.btoa = s => Buffer.from(s, 'binary').toString('base64');

// ---- mock R2 ----
const r2Store = new Map();
const fakeR2 = {
  async put(key, val) { r2Store.set(key, val); return { key }; },
  async get(key) { return r2Store.has(key) ? { key, body: r2Store.get(key) } : null; },
  async delete(key) { r2Store.delete(key); },
};

// ---- mock Supabase REST ----
const DB = {
  applications: [{ id: 'app-1', applicant_user_id: 'user-1', status: 'submitted', period_id: 'p-1', job_vacancies: { unit_id: 'u-1' } }],
  document_types: [{ id: 'dt-1', code: 'ijazah', max_size_mb: 5, is_active: true, allowed_mime: ['application/pdf'] }],
  application_documents: [{ id: 'doc-1', object_key: 'applications/app-1/docs/ijazah/x.pdf', applicant_user_id: 'user-1', application_id: 'app-1' }],
  user_roles: [{ roles: { key: 'applicant' } }],
  recruiter_assignments: [],
};

globalThis.fetch = async (url, init = {}) => {
  const u = String(url);
  const rest = (table) => {
    // parse path + filter sederhana (mendukung eq. dan kolom bertitik/nested)
    const m = u.match(/rest\/v1\/([^?]+)(.*)$/);
    if (!m) throw new Error('bukan rest');
    const name = m[1];
    const q = m[2];
    const rows = (DB[name] || []).filter(r => {
      const eqs = [...q.matchAll(/&?([a-z_.]+)=eq\.([^&]+)/g)];
      for (const [, col, val] of eqs) {
        if (col.includes('.')) {
          // nested path: roles.key → r.roles.key
          const parts = col.split('.');
          let cur = r;
          for (const p of parts) { cur = cur?.[p]; }
          if (cur !== decodeURIComponent(val)) return false;
        } else if (r[col] !== decodeURIComponent(val)) return false;
      }
      return true;
    });
    return { ok: () => true, status: 200, json: async () => rows };
  };
  if (u.includes('/rest/v1/')) return rest(u);
  // presigned URL ke R2 endpoint — jangan benar-benar dipanggil; aws4fetch hanya sign
  throw new Error('fetch tak terduga: ' + u.slice(0, 80));
};

const worker = (await import('../../worker/src/index.js')).default;

const SECRET = 'test-secret';
function makeToken(sub, expOffset = 3600) {
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const head = b64({ alg: 'HS256', typ: 'JWT' });
  const payload = b64({ sub, aud: 'authenticated', role: 'authenticated', exp: Math.floor(Date.now() / 1000) + expOffset });
  const sig = crypto.createHmac('sha256', SECRET).update(`${head}.${payload}`).digest('base64url');
  return `${head}.${payload}.${sig}`;
}

const ENV = {
  DOCS: fakeR2,
  SUPABASE_URL: 'https://supa.test',
  SUPABASE_SERVICE_ROLE_KEY: 'service-key',
  SUPABASE_JWT_SECRET: SECRET,
  R2_ACCOUNT_ID: 'acct',
  R2_BUCKET: 'sirek-documents',
  R2_ACCESS_KEY_ID: 'AKIA-TEST',
  R2_SECRET_ACCESS_KEY: 'SECRET-TEST',
};

let passed = 0, failed = 0;
function ok(name, cond, detail = '') {
  if (cond) { passed++; console.log('PASS', name); }
  else { failed++; console.log('FAIL', name, detail); }
}

// helper FormData mock — Gunakan Request Web standard (Node 18+ punya FormData & Blob)
async function call(method, path, token, body) {
  const req = new Request('https://worker.test' + path, {
    method,
    headers: token ? { Authorization: 'Bearer ' + token } : {},
    body,
  });
  return worker.fetch(req, ENV);
}

// 1. Tanpa token → 401
{
  const res = await call('GET', '/download/doc-1', null);
  ok('download tanpa token ditolak (401)', res.status === 401);
}
// 2. Token salah → 401
{
  const res = await call('GET', '/download/doc-1', makeToken('user-1') + 'x');
  ok('token invalid ditolak', res.status === 401);
}
// 3. Token expired → 401
{
  const res = await call('GET', '/download/doc-1', makeToken('user-1', -10));
  ok('token expired ditolak', res.status === 401);
}
// 4. Upload happy path (pemilik lamaran)
{
  const fd = new FormData();
  fd.append('application_id', 'app-1');
  fd.append('document_type_id', 'dt-1');
  fd.append('file', new Blob([new Uint8Array([1, 2, 3, 4])], { type: 'application/pdf' }), 'ijazah.pdf');
  const res = await call('POST', '/upload', makeToken('user-1'), fd);
  const j = await res.json();
  ok('upload sukses mengembalikan object key terstruktur', res.status === 200 &&
    /^applications\/app-1\/docs\/ijazah\/[0-9a-f-]{36}\.pdf$/.test(j.object_key || ''), JSON.stringify(j));
  ok('upload sukses mengembalikan checksum', /^[0-9a-f]{64}$/.test(j.checksum || ''));
  ok('objek tersimpan di R2 mock', r2Store.size === 1);
}
// 5. Upload tipe file tidak diizinkan
{
  const fd = new FormData();
  fd.append('application_id', 'app-1');
  fd.append('document_type_id', 'dt-1');
  fd.append('file', new Blob([new Uint8Array([1])], { type: 'application/x-msdownload' }), 'x.exe');
  const res = await call('POST', '/upload', makeToken('user-1'), fd);
  ok('mime tidak diizinkan ditolak (415)', res.status === 415);
}
// 6. Upload oleh pengguna lain (bukan pemilik lamaran)
{
  const fd = new FormData();
  fd.append('application_id', 'app-1');
  fd.append('document_type_id', 'dt-1');
  fd.append('file', new Blob([new Uint8Array([1])], { type: 'application/pdf' }), 'a.pdf');
  const res = await call('POST', '/upload', makeToken('user-2'), fd);
  ok('upload lamaran orang lain ditolak (403)', res.status === 403);
}
// 7. Download pemilik → signed URL
{
  const res = await call('GET', '/download/doc-1', makeToken('user-1'));
  const j = await res.json();
  ok('download pemilik diberi signed URL', res.status === 200 && String(j.url || '').includes('X-Amz-Signature'), JSON.stringify(j).slice(0, 120));
  ok('signed URL berlaku terbatas (300s)', String(j.url || '').includes('X-Amz-Expires%3D300') || String(j.url || '').includes('X-Amz-Expires=300'));
}
// 8. Download oleh user tanpa penugasan → 403
{
  const res = await call('GET', '/download/doc-1', makeToken('user-other'));
  ok('download non-pemilik ditolak (403)', res.status === 403);
}
// 9. Download oleh recruiter dengan penugasan → diizinkan
{
  DB.recruiter_assignments = [{ user_id: 'rec-1', period_id: null, unit_id: null }];
  const res = await call('GET', '/download/doc-1', makeToken('rec-1'));
  ok('recruiter berpenugasan dapat akses', res.status === 200);
  DB.recruiter_assignments = [];
}
// 10. Download oleh superadmin → diizinkan
{
  DB.user_roles = [{ user_id: 'admin-1', roles: { key: 'superadmin' } }];
  const res = await call('GET', '/download/doc-1', makeToken('admin-1'));
  ok('superadmin dapat akses', res.status === 200);
  DB.user_roles = [{ roles: { key: 'applicant' } }];
}
// 11. Delete oleh pemilik
{
  const res = await call('DELETE', '/delete/doc-1', makeToken('user-1'));
  const j = await res.json();
  ok('delete oleh pemilik sukses', res.status === 200 && j.deleted === true);
  ok('objek R2 terhapus', !r2Store.has('applications/app-1/docs/ijazah/x.pdf'));
}
// 12. Endpoint tak dikenal
{
  const res = await call('GET', '/other', makeToken('user-1'));
  ok('endpoint tak dikenal 404', res.status === 404);
}

console.log(`\nRINGKASAN: ${passed} PASSED, ${failed} FAILED`);
process.exit(failed ? 1 : 0);
