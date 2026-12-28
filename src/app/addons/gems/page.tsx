import { Metadata } from 'next';
import GemPriceForm from './ui/GemPriceForm';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
    title: '보석 시세 · 로츠고 도구',
    description: '광휘와 성휘 보석의 거래소 시세를 확인하세요.'
};

export default function GemsPage() {
    return <GemPriceForm/>;
}
