/* ==================================================================
   SIREK v2.4.0 — Edge Function: drive-upload
   Unggah dokumen pelamar / template / avatar ke Google Drive.
   Akses: JWT pengguna (pelamar milik sendiri; template superadmin).
   Deploy: supabase functions deploy drive-upload
   ================================================================== */
import { handleUpload, rethrow } from '../_shared/handlers.ts';
import { preflight } from '../_shared/http.ts';

Deno.serve(async (req: Request) => {
  const pf = preflight(req);
  if (pf) return pf;
  try {
    if (req.method !== 'POST') return new Response(JSON.stringify({ ok: false, message: 'Gunakan POST.' }), { status: 405, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
    return await handleUpload(req);
  } catch (e) {
    return rethrow(e);
  }
});
