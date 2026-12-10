/**
 * Jadwal & Hasil Tes Kesehatan: memakai komponen bersama StageScheduleView.
 */
import { StageScheduleView } from './StageSchedule';

export default function HealthPage() {
  return (
    <StageScheduleView
      copy={{
        stage: 'health',
        pageTitle: 'Tes Kesehatan',
        pageDesc: 'Informasi jadwal tes kesehatan dan status kesehatan Anda.',
        stageBadge: 'Tahap Tes Kesehatan',
        scheduleCardTitle: 'Jadwal Tes Kesehatan Terdekat',
        scheduleDesc: 'Waktu dan lokasi pemeriksaan kesehatan.',
        emptySchedule: 'Belum ada jadwal tes kesehatan',
        emptyScheduleHint:
          'Jadwal tes kesehatan akan muncul setelah Anda lulus tahap sebelumnya dan jadwal ditetapkan panitia.',
        resultCardTitle: 'Hasil Tes Kesehatan',
        resultDesc: 'Kesimpulan pemeriksaan kesehatan oleh pemeriksa.',
        emptyResult: 'Belum ada hasil tes kesehatan',
        infoText: 'Hasil tes kesehatan diinput oleh pemeriksa dan muncul otomatis di sini.',
      }}
    />
  );
}
