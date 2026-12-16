/* ==================================================================
   SIREK v2.4.0 — _shared/supadb.ts
   Klien Supabase sisi server (service_role) untuk Edge Functions.
   ------------------------------------------------------------------
   SELURUH kredensial sensitif hanya hidup di server (Deno env):
   - SUPABASE_URL & SUPABASE_SERVICE_ROLE_KEY : otomatis disuntikkan
     Supabase ke setiap Edge Function (jangan pernah dikirim ke frontend).
   - Klien frontend HANYA memegang anon key + JWT pengguna; seluruh
     keputusan otorisasi diambil di sini setelah JWT diverifikasi.
   ================================================================== */

export function env(name: string, dflt?: string): string | undefined {
  try {
    const v = Deno.env.get(name);
    return (v === undefined || v === '') ? dflt : v;
  } catch (_e) {
    return dflt;
  }
}

export const SB_URL = () => String(env('SUPABASE_URL', '')).replace(/\/+$/, '');
export const SB_SERVICE_KEY = () => String(env('SUPABASE_SERVICE_ROLE_KEY', ''));

export function serviceConfigured(): boolean {
  return !!SB_URL() && !!SB_SERVICE_KEY();
}

/* ---------- REST helper (PostgREST via service_role) ---------- */
export function sbHeaders(extra?: Record<string, string>): Record<string, string> {
  return Object.assign({
    'apikey': SB_SERVICE_KEY(),
    'Authorization': 'Bearer ' + SB_SERVICE_KEY(),
    'Content-Type': 'application/json',
    'Accept': 'application/json'
  }, extra || {});
}

export async function sbRest(
  path: string,
  init?: RequestInit & { headers?: Record<string, string> }
): Promise<Response> {
  const url = SB_URL() + '/rest/v1/' + path.replace(/^\/+/, '');
  return await fetch(url, {
    method: init?.method || 'GET',
    headers: sbHeaders(init?.headers),
    body: init?.body,
  });
}

/** select: rows[] ([] bila kosong); lempar Error saat gagal jaringan/server.
  query = string param PostgREST TANPA '?' (contoh: 'id=eq.1&select=id'). */
export async function sbSelect(table: string, query: string): Promise<Record<string, unknown>[]> {
  const clean = String(query || '').replace(/\?+/g, '');
  const r = await sbRest(table + '?' + clean);
  if (!r.ok) throw new Error('DB_SELECT ' + table + ' ' + r.status + ': ' + (await safeText(r)));
  return await r.json() as Record<string, unknown>[];
}

/** select single baris (menambahkan limit=1) */
export async function sbSelectOne(table: string, query: string): Promise<Record<string, unknown> | null> {
  const q = String(query || '').replace(/\?+/g, '') + '&limit=1';
  const rows = await sbSelect(table, q);
  return rows.length ? rows[0] : null;
}

export async function sbInsert(table: string, row: Record<string, unknown>): Promise<Record<string, unknown>[]> {
  const r = await sbRest(table, {
    method: 'POST',
    headers: { 'Prefer': 'return=representation' },
    body: JSON.stringify(row),
  });
  if (!r.ok) throw new Error('DB_INSERT ' + table + ' ' + r.status + ': ' + (await safeText(r)));
  return await r.json() as Record<string, unknown>[];
}

export async function sbUpsert(table: string, row: Record<string, unknown>, onConflict: string): Promise<Record<string, unknown>[]> {
  const r = await sbRest(table + '?on_conflict=' + onConflict, {
    method: 'POST',
    headers: { 'Prefer': 'return=representation,resolution=merge-duplicates' },
    body: JSON.stringify(row),
  });
  if (!r.ok) throw new Error('DB_UPSERT ' + table + ' ' + r.status + ': ' + (await safeText(r)));
  return await r.json() as Record<string, unknown>[];
}

export async function sbUpdate(table: string, query: string, patch: Record<string, unknown>): Promise<Record<string, unknown>[]> {
  const clean = String(query || '').replace(/\?+/g, '');
  const r = await sbRest(table + '?' + clean, { method: 'PATCH', headers: { 'Prefer': 'return=representation' }, body: JSON.stringify(patch) });
  if (!r.ok) throw new Error('DB_UPDATE ' + table + ' ' + r.status + ': ' + (await safeText(r)));
  return await r.json() as Record<string, unknown>[];
}

export async function sbDelete(table: string, query: string): Promise<Record<string, unknown>[]> {
  const clean = String(query || '').replace(/\?+/g, '');
  const r = await sbRest(table + '?' + clean, { method: 'DELETE', headers: { 'Prefer': 'return=representation' } });
  if (!r.ok) throw new Error('DB_DELETE ' + table + ' ' + r.status + ': ' + (await safeText(r)));
  return await r.json() as Record<string, unknown>[];
}

/* ---------- Auth: verifikasi JWT pengguna ---------- */
export interface AuthUser {
  id: string;            // auth.users.id (uuid)
  email: string | null;
}

/** GET /auth/v1/user — validasi JWT pengguna di GoTrue (server-side). */
export async function authGetUser(jwt: string): Promise<AuthUser | null> {
  if (!SB_URL() || !jwt) return null;
  let r: Response;
  try {
    r = await fetch(SB_URL() + '/auth/v1/user', {
      headers: { 'apikey': SB_SERVICE_KEY(), 'Authorization': 'Bearer ' + jwt },
    });
  } catch (_e) {
    return null;
  }
  if (!r.ok) return null;
  const u = await r.json() as { id?: string; email?: string };
  if (!u || !u.id) return null;
  return { id: u.id, email: u.email || null };
}

/* ---------- Storage sisi server (fallback baris legacy) ---------- */
/** Unduh objek dari bucket privat via service_role — dipakai HANYA untuk
 *  baris lama yang belum dimigrasikan ke Drive (window migrasi). */
export async function storageDownloadBytes(bucket: string, path: string): Promise<Uint8Array | null> {
  if (!SB_URL() || !bucket || !path) return null;
  const url = SB_URL() + '/storage/v1/object/' + encodeURIComponent(bucket) + '/' +
    path.split('/').map(encodeURIComponent).join('/');
  const r = await fetch(url, { headers: { 'apikey': SB_SERVICE_KEY(), 'Authorization': 'Bearer ' + SB_SERVICE_KEY() } });
  if (!r.ok) return null;
  const buf = new Uint8Array(await r.arrayBuffer());
  return buf.length ? buf : null;
}

/** Pindahkan objek Storage ke folder arsip recycle (parity mekanisme lama):
 *  download → upload ke arsip → hapus asal. */
export async function storageRecycleObject(bucket: string, path: string, arcBucket: string, arcPath: string): Promise<boolean> {
  const bytes = await storageDownloadBytes(bucket, path);
  if (!bytes) return false;
  const upUrl = SB_URL() + '/storage/v1/object/' + encodeURIComponent(arcBucket) + '/' +
    arcPath.split('/').map(encodeURIComponent).join('/');
  const up = await fetch(upUrl, {
    method: 'POST',
    headers: { 'apikey': SB_SERVICE_KEY(), 'Authorization': 'Bearer ' + SB_SERVICE_KEY(), 'Content-Type': 'application/octet-stream', 'x-upsert': 'true' },
    body: bytes,
  });
  if (!up.ok) return false;
  const del = await fetch(SB_URL() + '/storage/v1/object/' + encodeURIComponent(bucket) + '/' +
    path.split('/').map(encodeURIComponent).join('/'), {
    method: 'DELETE',
    headers: { 'apikey': SB_SERVICE_KEY(), 'Authorization': 'Bearer ' + SB_SERVICE_KEY() },
  });
  return del.ok || del.status === 404;
}

/* ---------- util ---------- */
export async function safeText(r: Response): Promise<string> {
  try { return (await r.text()).slice(0, 400); } catch (_e) { return ''; }
}

export function jsonValue(v: unknown, dflt: unknown = null): unknown {
  if (v === null || v === undefined) return dflt;
  if (typeof v === 'string') {
    try { return JSON.parse(v); } catch (_e) { return v; }
  }
  return v;
}

export function strArr(v: unknown): string[] {
  const arr = jsonValue(v, []);
  if (!Array.isArray(arr)) return [];
  return arr.filter((x): x is string => typeof x === 'string' && !!x);
}
