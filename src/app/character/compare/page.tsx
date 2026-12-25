import { Metadata } from "next";
import MaintenanceNotice from "../../MaintenanceNotice";

export const metadata: Metadata = {
    title: '캐릭터 비교 · 로츠고 Lot\'s Go',
    description: '2부 업데이트에 맞춰 전투정보실을 정비하고 있습니다.',
};

export default function CompareCharacters() {
    return <MaintenanceNotice feature="전투정보실"/>
}
