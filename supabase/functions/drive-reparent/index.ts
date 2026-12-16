/* ==================================================================
   SIREK v2.4.0 — Edge Function: drive-reparent
   Memindahkan folder dokumen pelamar ke folder pengajuan
   (Nama Formasi — Unit Tujuan) setelah lamaran resmi disubmit.
   Dipanggil frontend (fire-and-forget) setelah push lamaran sukses.
   Deploy: supabase functions deploy drive-reparent
   ================================================================== */
import { handleReparent, rethrow } from '../_shared/handlers.ts';
import { preflight } from '../_shared/http.ts';

Deno.serve(async (req: Request) => {
  const pf = preflight(req);
  if (pf) return pf;
  try {
    if (req.method !== 'POST') return new Response(JSON.stringify({ ok: false, message: 'Gunakan POST.' }), { status: 405, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
    return await handleReparent(req);
  } catch (e) {
    return rethrow(e);
  }
});
