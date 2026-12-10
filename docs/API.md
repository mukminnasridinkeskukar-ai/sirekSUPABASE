# Referensi API SIREK

Dua lapis API digunakan oleh aplikasi:

1. **Supabase (PostgREST + RPC)** - data operasional, tunduk RLS.
   Dipanggil langsung oleh frontend dengan anon key + JWT pengguna.
2. **Cloudflare Worker `sirek-r2-api`** - satu-satunya jalur berkas pelamar di R2.
   Dipanggil frontend dengan JWT pengguna; Worker memverifikasi peran/kepemilikan
   menggunakan service role di sisi server.

## 1. Worker `sirek-r2-api`

Base URL: nilai `VITE_DOC_API_URL` (contoh: `https://sirek-r2-api.xxx.workers.dev`).
Autentikasi: header `Authorization: Bearer <access_token Supabase>`.
Semua respons JSON dengan bentuk `{ ok: true, ... }` atau `{ ok: false, error: "..." }`.
Rate limit: 60 permintaan/menit per pengguna (per isolate; tambatkan WAF untuk
batas global).

### POST /api/documents/upload-url

Minta presigned PUT untuk unggah berkas baru atau ganti berkas.

Body:

```json
{
  "applicationId": "<uuid>",      // untuk unggah baru
  "typeId": "<uuid document_types>",
  "fileName": "ktp.jpg",
  "mimeType": "image/jpeg",
  "sizeBytes": 154321
}
```

atau, untuk mengganti berkas dokumen yang sudah ada:

```json
{ "documentId": "<uuid>", "fileName": "ktp_baru.jpg", "mimeType": "image/jpeg", "sizeBytes": 154321 }
```

Validasi server: kepemilikan aplikasi/dokumen, tahap masih `registration`/`verification`,
`mimeType` ada di `document_types.allowed_mimes`, ukuran <= `max_size_mb` tipe dan
<= `upload_max_mb` sistem. Dokumen `verified` tidak dapat diganti.

Respons 200:

```json
{ "ok": true, "uploadUrl": "https://...r2.cloudflarestorage.com/...", "objectKey": "documents/<appId>/<tipe>/<uuid>.jpg", "expiresIn": 600 }
```

Langkah berikutnya: `PUT uploadUrl` dengan body berkas (Content-Type sama),
lalu panggil endpoint `confirm`.

### POST /api/documents/confirm

Mendaftarkan metadata setelah PUT sukses (atau menyelesaikan penggantian).

```json
{ "applicationId": "<uuid>", "typeId": "<uuid>", "objectKey": "documents/...", "fileName": "ktp.jpg", "mimeType": "image/jpeg", "sizeBytes": 154321 }
```

Untuk penggantian: `{ "documentId": "<uuid>", "objectKey": "...", ... }`.
Objek lama dihapus dari R2 bila key berubah. Status dokumen kembali `uploaded`.

### GET /api/documents/:id/url

Presigned GET berumur 300 detik. Diizinkan untuk pemilik dokumen atau staf
(verifikator/penguji/pewawancara/kepala dinas/admin). Setiap akses tercatat di
`audit_logs` (aksi `access_document`).

Respons: `{ "ok": true, "url": "https://...", "expiresIn": 300 }`

### DELETE /api/documents/:id

Hapus berkas milik sendiri yang belum `verified` (atau oleh admin). Objek R2 dan
baris metadata dihapus bersama; aksi tercatat di audit log.

### Catatan keamanan

- Service Role Key dan kredensial R2 hanya sebagai secret Worker.
- JWT diverifikasi HS256 memakai `SUPABASE_JWT_SECRET`; token kedaluwarsa ditolak.
- Object key memakai UUID, bukan nama berkas asli; bucket privat tanpa akses publik.

## 2. RPC Supabase (server-side business rules)

Dipanggil frontend via `supabase.rpc('<nama>', { ... })`. Semua fungsi
`SECURITY DEFINER` dengan validasi peran; kegagalan melempar error berbahasa Indonesia.

| Fungsi | Peran minimum | Fungsi bisnis |
|---|---|---|
| `sirek_audit(p_action, p_entity, p_entity_id, p_summary, p_before, p_after)` | semua | catat audit log (append-only) |
| `sirek_broadcast(p_title, p_body, p_link, p_audience, p_target)` | admin | kirim notifikasi massal (`all/applicants/staff/by_period/individual`) |
| `sirek_create_user(p_email, p_full_name, p_password, p_roles, p_phone)` | admin | buat akun staf + role |
| `sirek_set_roles(p_user, p_roles)` | admin | ubah peran pengguna |
| `sirek_delete_user(p_user)` | admin | hapus akun (tidak boleh akun sendiri) |
| `sirek_delete_institution / sirek_delete_period / sirek_delete_vacancy` | admin | hapus dengan guard relasi |
| `sirek_activate_period(p_id)` | admin | aktifkan satu periode, tutup lainnya |
| `sirek_apply_to_vacancy(p_vacancy)` | pelamar | daftar lowongan (validasi status, periode, tanggal tutup, duplikat, STR) |
| `sirek_verify_document(p_document, p_action, p_notes)` | verifikator/admin | setujui/tolak/minta perbaikan + hitung ulang tahap + notifikasi |
| `sirek_set_stage(p_application, p_stage, p_status)` | admin | override tahapan manual |
| `sirek_respond_objection(p_objection, p_message, p_decision)` | verifikator/admin | tanggapi sanggahan |
| `sirek_delete_bank / sirek_delete_exam_schedule / sirek_delete_interview_schedule` | penguji/admin | hapus dengan guard peserta |
| `sirek_add_exam_participants(p_schedule, p_applications)` | penguji/admin | undang peserta CBT (cek kuota, nomor kursi) |
| `sirek_submit_exam_score(p_participant, p_score)` | penguji/admin | input nilai CBT + status lulus + notifikasi |
| `sirek_post_health_test(p_application, p_passed)` | penguji/admin | terbitkan hasil tes kesehatan |
| `sirek_add_interview_participants(p_schedule, p_applications)` | admin/pewawancara | undang peserta wawancara (slot per jam) |
| `sirek_post_interview(p_application, p_score, p_recommendation)` | pewawancara/admin | terbitkan hasil wawancara |
| `sirek_recapitulation(p_period, p_vacancy, p_search)` | staf | rekap nilai per tahap + peringkat (bobot dari `selection_stages`) |
| `sirek_approve_application(p_application)` | kepala dinas/admin | setujui hasil per pelamar |
| `sirek_approve_all(p_period)` | kepala dinas/admin | setujui seluruh hasil siap |
| `sirek_publish_results(p_period)` | kepala dinas/admin | publikasi + peringkat + notifikasi + tandai hasil CBT published |

## 3. Tabel utama

Skema lengkap: `supabase/migrations/0001_schema.sql`.

| Tabel | Isi |
|---|---|
| `profiles`, `user_roles`, `applicant_data` | identitas, peran, biodata pelamar |
| `institutions`, `recruitment_periods`, `selection_stages`, `job_vacancies` | master data & konfigurasi tahapan per periode |
| `applications` | pendaftaran: tahap (`stage`), status tahap, status akhir, verifikator, nilai final, peringkat |
| `document_types`, `application_documents`, `document_verifications` | konfigurasi dokumen, metadata berkas (object_key R2), riwayat verifikasi |
| `objections`, `objection_responses` | sanggahan dan tanggapannya |
| `exam_question_banks`, `exam_questions`, `exam_schedules`, `exam_participants`, `exam_results` | bank soal dan CBT |
| `health_test_results` | hasil tes kesehatan |
| `interview_schedules`, `interview_participants`, `interview_assessments` | wawancara dan penilaian rubrik |
| `selection_results` | hasil per tahap + hasil akhir (peringkat, publikasi) |
| `announcements`, `notifications` | pengumuman dan notifikasi per pengguna |
| `audit_logs` | jejak audit append-only (hanya admin membaca) |
| `system_settings` | pengaturan sistem (nilai passing grade, batas unggah, dsb.) |

## 4. Konvensi data

- Primary key UUID; `timestamptz` untuk waktu; `numeric` untuk nilai.
- Alur seleksi: `registration -> verification -> (objection) -> cbt -> health -> interview -> recap -> approval -> published`.
  Urutan dan bobot tahapan dapat dikonfigurasi per periode di tabel `selection_stages`
  (UI: menu **Tahapan Seleksi**) tanpa mengubah kode.
- Status tahap: `pending | in_review | fix_required | passed | failed`.
- Status akhir: `in_process | passed | failed | published`.
- Nilai akhir = bobot CBT dan bobot Wawancara dari konfigurasi tahapan.
- Kelulusan CBT mengikuti pengaturan `exam_passing_grade`.

## 5. Contoh panggilan dari frontend

```ts
// Adapter data (src/lib/data) menyembunyikan detail panggilan:
const ds = await getDataSource();
const app = await ds.applyToVacancy(vacancyId);           // -> rpc sirek_apply_to_vacancy
await ds.verifyDocument(docId, 'fix_required', 'Foto tidak terbaca.'); // -> rpc sirek_verify_document
const recap = await ds.getRecapitulation({ filters: { periodId } });   // -> rpc sirek_recapitulation
```
