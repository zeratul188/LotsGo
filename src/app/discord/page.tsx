import type { Metadata } from "next";
import DiscordClient from "./DiscordClient";

export const metadata: Metadata = {
    title: "Discord 관리 · 로츠고 Lot's Go",
    description: "로츠고의 Discord 계정과 서버 관리 권한을 연결하세요."
};

export default function DiscordPage() {
    return <DiscordClient/>;
}
