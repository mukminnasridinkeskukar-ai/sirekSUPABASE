/* ==================================================================
   SIREK v2.4.0 — Edge Function: drive-bind
   Menautkan baris files (hasil upsert klien) dengan identitas fisik
   Drive yang dibuat drive-upload — ditembakkan fire-and-forget oleh
   frontend setelah upsert metadata sukses.
   Deploy: supabase functions deploy drive-bind
   ================================================================== */
import { handleBind, rethrow } from '../_shared/handlers.ts';
import { preflight } from '../_shared/http.ts';

Deno.serve(async (req: Request) => {
  const pf = preflight(req);
  if (pf) return pf;
  try {
    if (req.method !== 'POST') return new Response(JSON.stringify({ ok: false, message: 'Gunakan POST.' }), { status: 405, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
    return await handleBind(req);
  } catch (e) {
    return rethrow(e);
  }
});
