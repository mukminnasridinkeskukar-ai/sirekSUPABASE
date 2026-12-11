// ============================================================
// SIREK — Konfigurasi runtime.
// GANTI nilai placeholder sebelum deploy produksi (lihat docs/DEPLOYMENT.md).
// Di Cloudflare Pages, isi lewat Environment Variables + build command:
//   bash scripts/build-config.sh
// Placeholder yang masih utuh → aplikasi menawarkan Mode Demo (berlabel jelas,
// data contoh di memori, TIDAK tersimpan, bukan pengganti database).
// ============================================================
window.SIREK_CONFIG = {
  // URL project Supabase, mis. https://xxxx.supabase.co
  SUPABASE_URL: 'SUPABASE_URL_PLACEHOLDER',
  // Anon public key dari Supabase (bukan service role!)
  SUPABASE_ANON_KEY: 'SUPABASE_ANON_KEY_PLACEHOLDER',
  // Base URL Cloudflare Worker dokumen R2, mis. https://sirek-docs.example.workers.dev
  WORKER_URL: 'WORKER_URL_PLACEHOLDER',

  // Identitas (tersinkron dengan system_settings 'platform')
  APP_NAME: 'SIREK',
  APP_LONG: 'Sistem Rekrutmen Kesehatan',
  ORG: 'Dinas Kesehatan Kabupaten Kutai Kartanegara',

  // Preferensi UI
  CBT_AUTOSAVE_INTERVAL_S: 20,
  TABLE_PAGE_SIZE: 10,
};
