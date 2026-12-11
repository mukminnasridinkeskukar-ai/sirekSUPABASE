#!/usr/bin/env bash
# ============================================================
# SIREK — Build config untuk Cloudflare Pages.
# Build command: bash scripts/build-config.sh
# Membaca env SUPABASE_URL, SUPABASE_ANON_KEY, WORKER_URL dan menulis
# public/js/config.js. MENOLAK build bila placeholder masih tersisa
# (mencegah frontend mode-demo tayang sebagai produksi).
# ============================================================
set -euo pipefail
cd "$(dirname "$0")/.."

: "${SUPABASE_URL:?ENV SUPABASE_URL belum diset di Cloudflare Pages}"
: "${SUPABASE_ANON_KEY:?ENV SUPABASE_ANON_KEY belum diset di Cloudflare Pages}"
WORKER_URL="${WORKER_URL:-}"

cat > public/js/config.js <<EOF
// Dibangun otomatis oleh scripts/build-config.sh — jangan edit manual.
window.SIREK_CONFIG = {
  SUPABASE_URL: '${SUPABASE_URL}',
  SUPABASE_ANON_KEY: '${SUPABASE_ANON_KEY}',
  WORKER_URL: '${WORKER_URL}',
  APP_NAME: 'SIREK',
  APP_LONG: 'Sistem Rekrutmen Kesehatan',
  ORG: 'Dinas Kesehatan Kabupaten Kutai Kartanegara',
  CBT_AUTOSAVE_INTERVAL_S: 20,
  TABLE_PAGE_SIZE: 10,
};
EOF

if grep -q "_PLACEHOLDER" public/js/config.js; then
  echo "GAGAL: placeholder masih ada di config.js" >&2
  exit 1
fi
if [ -z "$WORKER_URL" ]; then
  echo "PERINGATAN: WORKER_URL kosong — fitur unggah dokumen tidak aktif." >&2
fi
echo "config.js ditulis (Supabase: ${SUPABASE_URL})"
