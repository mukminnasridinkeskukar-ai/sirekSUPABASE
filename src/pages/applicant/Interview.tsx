/**
 * Jadwal & Hasil Wawancara: memakai komponen bersama StageScheduleView.
 */
import { StageScheduleView } from './StageSchedule';

export default function InterviewPage() {
  return (
    <StageScheduleView
      copy={{
        stage: 'interview',
        pageTitle: 'Wawancara',
        pageDesc: 'Slot wawancara (tanggal, jam, dan lokasi) beserta hasil penilaian Anda.',
        stageBadge: 'Tahap Wawancara',
        scheduleCardTitle: 'Jadwal Wawancara Terdekat',
        scheduleDesc: 'Slot waktu dan lokasi wawancara yang ditetapkan untuk Anda.',
        emptySchedule: 'Belum ada jadwal wawancara',
        emptyScheduleHint:
          'Slot wawancara akan muncul setelah Anda ditetapkan sebagai peserta oleh panitia. Pastikan untuk hadir tepat waktu.',
        resultCardTitle: 'Hasil Wawancara',
        resultDesc: 'Nilai dan rekomendasi tim pewawancara.',
        emptyResult: 'Belum ada hasil wawancara',
        infoText: 'Hasil penilaian wawancara diinput oleh tim pewawancara dan muncul otomatis di sini.',
      }}
    />
  );
}
