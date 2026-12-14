# PANDUAN — Patch 17: Riwayat Status Server-Side (v2.1.2, 14 Des 2026)

> Tujuan (ketentuan E — audit trail): setiap perubahan tahap (stage) dan
> keputusan berkas pada lamaran tercatat **permanen di database**
> (`application_status_history`) — pelaku, tahap awal → tahap baru, catatan,
> waktu — tidak dapat diubah/dihapus dari klien.

## Latar

- Pengesahan pengajuan pelamar sudah tercatat server-side (trigger
  `sirek_guard_lamaran_insert`: `submitted_at` + snapshot biodata).
- Transisi oleh staf (verifikasi operator, kenaikan stage, sanggah diproses)
  sebelumnya hanya ada di tabel `audit` (log klien). Patch ini melengkapi
  sisi server sehingga riwayat bersifat forensik/kepatuhan penuh.

## Langkah (±5 detik, idempotent, additive)

1. Supabase Dashboard → SQL Editor → New query.
2. Tempel seluruh isi `supabase/17-riwayat-status.sql` → **Run**.
3. Output wajib: `CEK 1 OK`, `CEK 2 OK`, `CEK 3 OK`.

## Yang dilakukan

- Fungsi `sirek_lamaran_stage_hist()` + trigger `AFTER UPDATE` pada `lamaran`.
- Hanya menyala bila `stage` atau `berkas` benar-benar berubah — autosave CBT
  (jawaban/nilai) tidak menghasilkan baris.
- `changed_by` = `auth.uid()` pelaku (operator/superadmin), `role` = role
  utama pelaku di tabel `users`, `note` = ringkasan perubahan berkas/stage.
- Tabel tidak diberi grant tulis ke klien (hanya trigger SECURITY DEFINER
  yang menulis; baca: superadmin) — riwayat kekal.

## Verifikasi pasca-Run

```sql
select * from application_status_history order by id desc limit 10;
```

Lakukan satu verifikasi berkas sebagai operator, lalu jalankan query di atas —
baris baru harus muncul dengan pelaku dan perubahan yang tepat.

## Catatan deployment

- Patch 17 bersifat pelengkap; tidak wajib untuk login. **Patch 16 tetap
  WAJIB** untuk memulihkan login 403.
- Kode frontend v2.1.2 (sw v68): pengajuan lamaran menunggu konfirmasi
  server sebelum dinyatakan berhasil; kegagalan sinkronisasi kini tampil
  sebagai toast jelas + diulang otomatis.
