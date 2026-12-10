/**
 * Jadwal & Hasil CBT: memakai komponen bersama StageScheduleView.
 */
import { StageScheduleView } from './StageSchedule';

export default function CbtPage() {
  return (
    <StageScheduleView
      copy={{
        stage: 'cbt',
        pageTitle: 'Jadwal & Hasil CBT',
        pageDesc: 'Informasi jadwal Computer Based Test dan hasil pengujian Anda.',
        stageBadge: 'Tahap CBT',
        scheduleCardTitle: 'Jadwal CBT Terdekat',
        scheduleDesc: 'Waktu dan lokasi pelaksanaan ujian berbasis komputer.',
        emptySchedule: 'Belum ada jadwal CBT',
        emptyScheduleHint:
          'Jadwal CBT akan muncul setelah berkas Anda terverifikasi dan Anda ditetapkan sebagai peserta ujian.',
        resultCardTitle: 'Hasil CBT',
        resultDesc: 'Nilai dan kelulusan ujian Anda.',
        emptyResult: 'Belum ada hasil CBT',
        infoText: 'Hasil CBT diinput oleh tim penguji dan muncul otomatis di sini.',
      }}
    />
  );
}
