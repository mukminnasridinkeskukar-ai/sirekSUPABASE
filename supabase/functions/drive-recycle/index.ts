/* ==================================================================
   SIREK v2.4.0 — Edge Function: drive-recycle
   Penghapusan dokumen/template dengan jaring pengaman: berkas fisik
   dipindahkan ke folder ARSIP_SIREK/recycle/<id>/ di Google Drive
   (TIDAK dihapus) sebelum baris metadata dihapus — parity mekanisme
   recycle-bin lama; berkas lama tidak pernah hilang sebelum
   penggantinya aman.
   Deploy: supabase functions deploy drive-recycle
   ================================================================== */
import { handleRecycle, rethrow } from '../_shared/handlers.ts';
import { preflight } from '../_shared/http.ts';

Deno.serve(async (req: Request) => {
  const pf = preflight(req);
  if (pf) return pf;
  try {
    if (req.method !== 'POST') return new Response(JSON.stringify({ ok: false, message: 'Gunakan POST.' }), { status: 405, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
    return await handleRecycle(req);
  } catch (e) {
    return rethrow(e);
  }
});
