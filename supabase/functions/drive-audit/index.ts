/* ==================================================================
   SIREK v2.4.0 — Edge Function: drive-audit
   Pemetaan fisik Google Drive untuk Monitor Dokumen (superadmin):
   daftar seluruh berkas di DOKUMEN_PELAMAR_SIREK / TEMPLATE_DOKUMEN_SIREK
   / ARSIP_SIREK + pemetaan path logis → metadata (parity storageMapOf).
   Deploy: supabase functions deploy drive-audit
   ================================================================== */
import { handleAudit, rethrow } from '../_shared/handlers.ts';
import { preflight } from '../_shared/http.ts';

Deno.serve(async (req: Request) => {
  const pf = preflight(req);
  if (pf) return pf;
  try {
    return await handleAudit(req);
  } catch (e) {
    return rethrow(e);
  }
});
