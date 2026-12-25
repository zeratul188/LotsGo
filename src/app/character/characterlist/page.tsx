import { Metadata } from "next";
import MaintenanceNotice from "../../MaintenanceNotice";

export const metadata: Metadata = {
    title: '원정대 모아보기 · 로츠고 Lot\'s Go',
    description: '2부 업데이트에 맞춰 전투정보실을 정비하고 있습니다.',
};

export default function Character() {
    return <MaintenanceNotice feature="전투정보실"/>
}
