import { Metadata } from 'next';
import MaintenanceNotice from '../../MaintenanceNotice';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
    title: '재련 최적화 · 로츠고 도구',
    description: '2부 업데이트에 맞춰 재련 최적화 기능을 정비하고 있습니다.'
};

export default function HoningPage() {
    return <MaintenanceNotice feature="재련 최적화"/>;
}
