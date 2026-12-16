/* ==================================================================
   SIREK v2.4.0 — _shared/http.ts
   Utilitas respons HTTP Edge Functions: CORS allowlist, JSON error,
   bentuk respons yang identik dengan shim api/* versi sebelumnya agar
   frontend tidak perlu diubah.
   ================================================================== */

import { env } from './supadb.ts';

/** Origin diizinkan lewat secret ALLOWED_ORIGINS (dipisah koma), mis.:
 *  https://mukminnasridinkeskukar-ai.github.io,http://localhost:8000
 *  Bila tidak diset, semua origin diizinkan (otorisasi tetap dijalankan
 *  oleh verifikasi JWT + cek role/unit di server). */
export function corsHeaders(req: Request): Record<string, string> {
  const origin = req.headers.get('Origin') || '';
  const allowRaw = env('ALLOWED_ORIGINS', '*') || '*';
  const allowList = allowRaw === '*' ? ['*'] : allowRaw.split(',').map((s) => s.trim()).filter(Boolean);
  const ok = allowList.includes('*') || (origin && allowList.includes(origin));
  const h: Record<string, string> = {
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, prefer',
    'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
    'Vary': 'Origin',
    'Cache-Control': 'no-store',
  };
  if (ok && origin) h['Access-Control-Allow-Origin'] = origin;
  else if (allowList.includes('*')) h['Access-Control-Allow-Origin'] = '*';
  return h;
}

export function json(status: number, obj: unknown, extraHeaders?: Record<string, string>): Response {
  return new Response(JSON.stringify(obj), {
    status,
    headers: Object.assign({ 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }, extraHeaders || {}),
  });
}

export function err(status: number, message: string, code?: string): Response {
  return json(status, Object.assign({ ok: false, message }, code ? { code } : {}));
}

export function preflight(req: Request): Response | null {
  if (req.method !== 'OPTIONS') return null;
  return new Response('ok', { status: 204, headers: corsHeaders(req) });
}

/** Baca body JSON aman (batas 3 MB — berkas maksimal 200 KB base64 ≈ 267 KB). */
export async function readJson(req: Request, maxBytes = 3_000_000): Promise<Record<string, unknown> | null> {
  try {
    const len = Number(req.headers.get('Content-Length') || 0);
    if (len > maxBytes) return null;
    const text = await req.text();
    if (text.length > maxBytes) return null;
    const j = JSON.parse(text);
    return (j && typeof j === 'object') ? j as Record<string, unknown> : null;
  } catch (_e) {
    return null;
  }
}

/** Bytes → dataURL (parity downloadAsDataUrl frontend). */
export function bytesToDataUrl(bytes: Uint8Array, mime: string): string {
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode.apply(null, Array.from(bytes.subarray(i, i + chunk)));
  }
  return 'data:' + (mime || 'application/octet-stream') + ';base64,' + btoa(bin);
}
