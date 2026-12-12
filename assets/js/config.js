// ============================================================
// SIREK v2 — Konfigurasi runtime (satu-satunya tempat konfigurasi frontend).
// Produksi: https://sirek.sdmkdinkeskukar.org (Cloudflare Pages)
// Isi nilai lewat Environment Variables Pages + `bash scripts/build-config.sh`
// atau sunting file ini untuk pratinjau lokal.
// Placeholder yang belum diganti → layar penyiapan (bukan data dummy).
// ============================================================
window.SIREK_CONFIG = {
  // Supabase (Publishable/Anon Key — AMAN untuk frontend; RLS yang menjaga data)
  SUPABASE_URL: 'SUPABASE_URL_PLACEHOLDER',
  SUPABASE_ANON_KEY: 'SUPABASE_ANON_KEY_PLACEHOLDER',

  // Cloudflare Worker dokumen R2 (mis. https://sirek-docs.<subdomain>.workers.dev)
  WORKER_URL: 'WORKER_URL_PLACEHOLDER',

  // Identitas resmi
  APP_NAME: 'SIREK',
  APP_LONG: 'Sistem Rekrutmen Tenaga Medis dan Tenaga Kesehatan',
  ORG: 'Dinas Kesehatan Kabupaten Kutai Kartanegara',
  PROD_URL: 'https://sirek.sdmkdinkeskukar.org',

  // Preferensi UI
  CBT_AUTOSAVE_INTERVAL_S: 20,
  TABLE_PAGE_SIZE: 10,
};
