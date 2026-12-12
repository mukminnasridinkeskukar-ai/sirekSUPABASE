# SIREK v2 — Dokumentasi Hak Akses (RBAC + RLS)

## Peran
| Peran | Pemberian | Lingkup |
|---|---|---|
| `applicant` | otomatis saat registrasi (trigger `fn_handle_new_user`) | data milik sendiri |
| `recruiter` | ditetapkan superadmin + **penugasan** (unit/periode/tahap) | hanya unit/periode/tahap yang ditugaskan |
| `superadmin` | ditetapkan superadmin | penuh |

Penugasan disimpan di `recruiter_assignments(user_id, period_id, unit_id, stage_scope)` —
NULL berarti "semua". Fungsi `has_recruiter_access(unit, periode, tahap)` dipakai di seluruh policy.

## Matriks akses (ringkas — detail 102 policy di database/policies.sql)

| Data | Anon | Pelamar | Operator | Superadmin |
|---|---|---|---|---|
| Periode/lowongan/persyaratan/jenis dokumen/jadwal terbit/pengumuman publik | baca (non-draft, terbit) | baca | baca | kelola |
| Profil, pendidikan, pengalaman, sertifikasi | — | kelola miliknya | baca unit yang ditugaskan | penuh |
| Lamaran | — | buat/ubah miliknya (transisi terbatas) | baca unit; ubah status terbatas | penuh |
| Dokumen (metadata) | — | kelola miliknya (saat draft/perlu perbaikan) | baca + status dokumen | penuh |
| Berkas dokumen (R2) | — | miliknya (via Worker) | unit ditugaskan (via Worker) | penuh (via Worker) |
| Verifikasi MS/TMS | — | baca miliknya | kelola tahap administrasi | penuh |
| Bank soal / soal / kunci jawaban | — | **tidak ada** | bank: baca saja | penuh |
| Sesi CBT (token) | — | **tidak ada** (akses via RPC token) | baca unit | penuh |
| Jawaban CBT | — | miliknya selama ujian berlangsung | baca | penuh |
| Hasil CBT | — | baca setelah diterbitkan | baca unit | penuh |
| Nilai skill/wawancara | — | tidak langsung (via hasil) | penilai: tulis miliknya; baca unit | penuh |
| Catatan internal wawancara | — | **tidak ada** | panel | penuh |
| Hasil medis rinci | — | miliknya | **hanya penugasan tahap kesehatan** | penuh |
| Status kelayakan kesehatan (gate) | — | miliknya | baca (tanpa rincian medis) | penuh |
| Bobot penilaian | — | baca | baca | kelola |
| Ranking & keputusan | — | baca setelah publikasi | baca unit | kelola |
| Sanggahan | — | ajukan miliknya | baca unit | tanggapi |
| Berita acara | — | — | baca/kelola unit | penuh |
| Notifikasi | — | miliknya (tandai dibaca) | miliknya | kelola |
| Audit log / log aktivitas | — | **tidak ada** | **tidak ada** | baca saja |
| Pengaturan sistem | kunci publik saja | kunci publik | baca | kelola |

## Keamanan dokumen (berlaku terlepas dari peran)
- Bucket R2 privat; satu-satunya jalur adalah Cloudflare Worker.
- Worker memverifikasi JWT pada setiap operasi, lalu cek: pemilik lamaran, ATAU operator
  dengan penugasan pada unit/periode lamaran, ATAU superadmin (query service-role).
- Download → presigned GET 300 detik; upload → validasi mime/ukuran + object key terstruktur;
  delete → cek hak + hapus objek; semua terekam.

## Catatan verifikasi keamanan
Pengujian nyata membuktikan: lintas-pelamar ditolak, lintas-unit ditolak (42501), pelamar tidak
dapat membaca kunci jawaban/token sesi, catatan internal tak terbaca pelamar, audit log tak
dapat diubah/dihapus, tim umum tak melihat rincian medis — lihat `docs/TEST_REPORT.md`.
