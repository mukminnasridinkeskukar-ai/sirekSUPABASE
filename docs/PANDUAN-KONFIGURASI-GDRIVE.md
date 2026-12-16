# PANDUAN KONFIGURASI GOOGLE DRIVE — SIREK v2.4.0

Panduan satu kali menyiapkan Google Drive sebagai **satu-satunya penyimpanan dokumen SIREK** (metadata tetap di Supabase). Kerjakan berurutan. Tanpa CMD khusus kecuali deploy Edge Functions (wajib CLI Supabase).

---

## 1. Buat folder akar di Google Drive

1. Masuk ke akun Google Drive **milik instansi** (bukan pribadi) — disarankan akun khusus penyimpanan (mis. `arsip.sirek@dinkes-kukar.go.id`).
2. Buat folder bernama persis: `DOKUMEN_PELAMAR_SIREK`.
3. Klik kanan folder → **Bagikan** → tambahkan email **service account** (dibuat di langkah 2) sebagai **Editor**. Centang "Notify" boleh dimatikan.
4. Salin **Folder ID** dari URL browser:
   `https://drive.google.com/drive/folders/<FOLDER_ID_INI>` → simpan (dipakai di langkah 3).

> Folder pendukung (`TEMPLATE_DOKUMEN_SIREK`, `ARSIP_SIREK`, `BELUM-PENGAJUAN`) dibuat **otomatis** oleh sistem di dalam folder akar saat pertama dipakai. Anda juga dapat membuatnya manual dan mengisi ID-nya sebagai secret opsional.

## 2. Buat Service Account Google Cloud

1. Buka [console.cloud.google.com](https://console.cloud.google.com) → buat project (mis. `sirek-dokumen`).
2. Menu **APIs & Services → Library** → cari **Google Drive API** → **Enable**.
3. Menu **IAM & Admin → Service Accounts → Create Service Account**:
   - Nama: `sirek-drive-sa`
   - Role: tidak perlu role project khusus (akses via sharing folder).
4. Buka service account → tab **Keys → Add Key → Create new key → JSON** → unduh file JSON.
   **File ini = kredensial rahasia. Jangan commit ke Git, jangan taruh di frontend.**
5. Catat `client_email` dari JSON — email inilah yang dibagikan ke folder di langkah 1.

## 3. Deploy Edge Functions ke Supabase

Edge Functions membawa kredensial dan seluruh validasi akses — frontend hanya memanggilnya dengan JWT pengguna.

```bash
# satu kali di komputer admin (perlu Node.js + npm)
npm install -g supabase
supabase login

# dari dalam folder repo SIREK
supabase link --project-ref xqaawnsyutlypkigrdlt

# pasang secrets (nilai dari langkah 1–2)
supabase secrets set \
  GDRIVE_SERVICE_ACCOUNT_JSON="$(cat /path/ke/service-account.json)" \
  GDRIVE_ROOT_FOLDER_ID="<FOLDER_ID dari langkah 1>" \
  ALLOWED_ORIGINS="https://<username>.github.io"

# deploy keenam functions
supabase functions deploy drive-upload
supabase functions deploy drive-preview
supabase functions deploy drive-recycle
supabase functions deploy drive-reparent
supabase functions deploy drive-audit
supabase functions deploy drive-bind
```

Secrets (HANYA di server, tidak pernah di frontend):

| Secret | Wajib | Isi |
|---|---|---|
| `GDRIVE_SERVICE_ACCOUNT_JSON` | Ya | Seluruh isi JSON service account (inline) |
| `GDRIVE_ROOT_FOLDER_ID` | Ya | Folder ID `DOKUMEN_PELAMAR_SIREK` |
| `GDRIVE_TEMPLATE_ROOT_ID` | Tidak | Folder ID `TEMPLATE_DOKUMEN_SIREK` (bila dibuat manual) |
| `GDRIVE_ARCHIVE_ROOT_ID` | Tidak | Folder ID `ARSIP_SIREK` (bila dibuat manual) |
| `ALLOWED_ORIGINS` | Disarankan | Origin GitHub Pages + domain kustom, dipisah koma |

## 4. Jalankan patch SQL metadata Drive

Supabase Dashboard → **SQL Editor** → New query → tempel seluruh isi `supabase/20-drive-metadata.sql` → **Run**. Idempotent. Jalankan bagian verifikasi di akhir file; kedua CEK harus `t`/`1`.

## 5. Migrasi dokumen lama → Drive

Ikuti `docs/PANDUAN-MIGRASI-DRIVE.md` (backup → dry-run → eksekusi → verifikasi). **Jangan lewati verifikasi.**

## 6. Pindahkan frontend ke mode Drive (cutover)

Edit `index.html`:

```js
window.SIREK_CONFIG = {
  supabaseUrl:  '...',
  supabaseAnonKey: '...',
  docsBackend: 'drive'   // ← dari 'storage' ke 'drive' SETELAH migrasi tervalidasi
};
```

Commit + push ke GitHub → GitHub Pages terdeploy otomatis → perangkat pengguna memuat kode baru lewat service worker v73.

**Rollback aman**: kembalikan `docsBackend: 'storage'` — seluruh objek Storage lama tidak pernah dihapus sehingga sistem kembali berperilaku persis seperti sebelum cutover.

---

## Struktur folder yang dihasilkan otomatis

```
DOKUMEN_PELAMAR_SIREK/
├─ Perawat — RSUD A/                    ← Nama_Formasi — Unit Tujuan (per pengajuan)
│  ├─ Andi Pelamar (P-xxxx)/            ← folder per pelamar (anti bercampur)
│  │  ├─ KTP/
│  │  ├─ Ijazah/
│  │  ├─ Transkrip Nilai/
│  │  ├─ STR/
│  │  ├─ CV/
│  │  ├─ Surat Lamaran/
│  │  └─ Dokumen Pendukung/
│  └─ Beta Pelamar (P-yyyy)/ ...
└─ BELUM-PENGAJUAN/                     ← penampung sementara dokumen pra-pengajuan
TEMPLATE_DOKUMEN_SIREK/                 ← template panitia
ARSIP_SIREK/
├─ avatar-<users.id>/                   ← foto profil
└─ recycle-<files.id>/                  ← jaring pengaman penghapusan (file TIDAK pernah dihapus)
```

Pemetaan kategori dokumen SIREK → folder Drive: `surat_lamaran→Surat Lamaran`, `identitas_ktp_npwp_kk→KTP`, `pendidikan_ijazah_transkrip_str→Ijazah` (bundel), `cv_sertifikat_pengalaman→CV`, `pasfoto→Dokumen Pendukung`, plus arsip jenis lama (`ktp/kk/npwp→KTP`, `transkrip→Transkrip Nilai`, `str→STR`, lainnya→Dokumen Pendukung).

## Cek cepat setelah konfigurasi

1. Login pelamar → menu Dokumen → unggah satu PDF — toast "valid" muncul, berkas muncul di Drive pada folder pengajuan yang benar dalam ±1 menit.
2. Pratinjau dokumen terbuka di modal (zoom/putar/layar penuh bekerja), tanpa mengarah ke situs Google.
3. Console browser **tidak** memuat string `service_role`, `private_key`, atau Drive File ID.
