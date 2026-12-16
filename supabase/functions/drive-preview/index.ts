/* ==================================================================
   SIREK v2.4.0 — Edge Function: drive-preview
   Pratinjau aman dokumen pelamar / template / avatar.
   Isi berkas disalurkan dari Google Drive (atau fallback migrasi)
   SETELAH validasi role, unit penugasan, dan kepemilikan di server.
   Tanpa URL publik Drive, tanpa redirect login Google, tanpa
   membocorkan Drive File ID.
   Deploy: supabase functions deploy drive-preview
   ================================================================== */
import { handlePreview, rethrow } from '../_shared/handlers.ts';
import { preflight } from '../_shared/http.ts';

Deno.serve(async (req: Request) => {
  const pf = preflight(req);
  if (pf) return pf;
  try {
    return await handlePreview(req);
  } catch (e) {
    return rethrow(e);
  }
});
