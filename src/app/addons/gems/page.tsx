import { Metadata } from 'next';
import MaintenanceNotice from '../../MaintenanceNotice';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
    title: '보석 시세 · 로츠고 도구',
    description: '2부 업데이트에 맞춰 보석 시세 기능을 정비하고 있습니다.'
};

export default function GemsPage() {
    return <MaintenanceNotice feature="보석 시세"/>;
}
