"use client";

import { useEffect, useState } from "react";
import { Avatar, Card, CardBody, Chip, Select, SelectItem } from "@heroui/react";
import type { DiscordConnectionStatus } from "@/app/setting/model/discordTypes";
import DiscordBotInstallNotice from "@/app/setting/ui/DiscordBotInstallNotice";
import DiscordIcon from "@/Icons/DiscordIcon";
import DiscordGuildComponent from "@/app/setting/ui/DiscordGuildForm";

type Guild = { id: string; name: string; icon: string | null; owner: boolean; botInstalled: boolean; canManage: boolean };

function GuildAvatar({ guild }: { guild: Guild }) {
    return <Avatar size="sm" showFallback name={guild.name} src={guild.icon ? `https://cdn.discordapp.com/icons/${guild.id}/${guild.icon}.png?size=128` : undefined} className="shrink-0"/>;
}

export default function DiscordServerSection() {
    const [connection, setConnection] = useState<DiscordConnectionStatus | null>(null);
    const [guilds, setGuilds] = useState<Guild[]>([]);
    const [botUserId, setBotUserId] = useState("");
    const [selectedId, setSelectedId] = useState("");
    const [error, setError] = useState("");
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        let active = true;
        const load = async () => {
            setLoading(true);
            setError("");
            try {
                const statusResponse = await fetch("/api/integrations/discord", { cache: "no-store" });
                if (statusResponse.status === 401) { if (active) setConnection({ linked: false }); return; }
                if (!statusResponse.ok) throw new Error("Discord 연동 상태를 확인하지 못했습니다.");
                const status = await statusResponse.json() as DiscordConnectionStatus;
                if (!active) return;
                setConnection(status);
                setSelectedId("");
                setGuilds([]);
                if (!status.linked || !status.guildsAuthorized) return;
                const response = await fetch("/api/integrations/discord/guilds?view=all", { cache: "no-store" });
                const data = await response.json();
                if (!response.ok) throw new Error(data.error ?? "서버 목록을 불러오지 못했습니다.");
                if (active) { setGuilds(data.guilds ?? []); setBotUserId(data.botUserId ?? ""); }
            } catch (cause) {
                if (active) setError(cause instanceof Error ? cause.message : "서버 목록을 불러오지 못했습니다.");
            } finally { if (active) setLoading(false); }
        };
        void load();
        window.addEventListener("discord-connection-changed", load);
        return () => { active = false; window.removeEventListener("discord-connection-changed", load); };
    }, []);

    const selected = guilds.find(guild => guild.id === selectedId);
    return <><Card radius="lg" shadow="none" className="mt-5 border border-default-200/80 dark:border-white/10">
        <CardBody className="gap-4 p-4 sm:p-5">
            {loading ? <p className="py-8 text-center text-sm text-default-500">서버 정보를 불러오는 중입니다.</p>
                : error ? <p className="py-8 text-center text-sm text-danger">{error}</p>
                : !connection?.linked ? <div className="flex min-h-36 flex-col items-center justify-center gap-2 text-center"><DiscordIcon className="h-8 w-8 text-default-400"/><p className="font-semibold">Discord 계정이 연동되지 않았습니다.</p><p className="text-sm text-default-500">서버를 관리하려면 먼저 Discord 계정을 연동해 주세요.</p></div>
                : !connection.guildsAuthorized ? <div className="flex min-h-36 flex-col items-center justify-center gap-2 text-center"><p className="font-semibold">서버 목록 권한이 필요합니다.</p><p className="text-sm text-default-500">위의 권한 업데이트 버튼으로 승인해 주세요.</p></div>
                : <>
                    <div className="grid gap-3 sm:grid-cols-[minmax(0,320px)_minmax(0,1fr)]">
                        <Select label="서버 선택" placeholder="관리할 서버를 선택하세요" selectedKeys={selectedId ? new Set([selectedId]) : new Set([])} onSelectionChange={keys => setSelectedId(String(Array.from(keys)[0] ?? ""))} className="w-full" renderValue={() => selected ? <span className="flex items-center gap-2"><GuildAvatar guild={selected}/><span className="truncate">{selected.name}</span></span> : null}>
                            {guilds.map(guild => <SelectItem key={guild.id} textValue={guild.name} isDisabled={!guild.canManage}><span className="flex items-center gap-2"><GuildAvatar guild={guild}/><span className="min-w-0 flex-1 truncate">{guild.name}</span><span className="text-xs text-default-500">{!guild.canManage ? "관리 권한 없음" : !guild.botInstalled ? "봇 설치 필요" : guild.owner ? "소유자" : "관리자"}</span></span></SelectItem>)}
                        </Select>
                        <div className="flex min-h-14 items-center justify-between gap-2 rounded-xl border border-default-200 bg-default-50/60 px-3 dark:border-white/10 dark:bg-white/[0.03]">
                            {selected ? <><div className="min-w-0"><p className="text-sm font-semibold">{selected.owner ? "서버 소유자" : "서버 관리자"}</p><p className="truncate text-xs text-default-500">서버 ID: {selected.id}</p></div><Chip size="sm" variant="flat" color={selected.botInstalled ? "success" : "warning"}>{selected.botInstalled ? "봇 설치됨" : "봇 설치 필요"}</Chip></> : <p className="text-sm text-default-500">서버를 선택하면 권한과 봇 상태가 표시됩니다.</p>}
                        </div>
                    </div>
                    {guilds.length === 0 && <p className="text-sm text-default-500">가입한 Discord 서버가 없습니다.</p>}
                </>}
        </CardBody>
    </Card>
    {!loading && connection?.linked && connection.guildsAuthorized && !error && <Card radius="lg" shadow="none" className="mt-4 border border-default-200/80 dark:border-white/10"><CardBody className="p-4 sm:p-5">
        {!selected ? <p className="flex min-h-40 items-center justify-center text-center text-sm text-default-500">관리할 서버를 선택해 주세요.</p>
            : !selected.botInstalled ? <DiscordBotInstallNotice botUserId={botUserId}/>
            : <DiscordGuildComponent embeddedGuildId={selected.id}/>}
    </CardBody></Card>}
    </>;
}
