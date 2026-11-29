"use client";

import { useEffect, useState } from "react";
import { Avatar, Card, CardBody, Chip, Select, SelectItem, Spinner, Tab, Tabs } from "@heroui/react";
import type { DiscordConnectionStatus } from "@/app/setting/model/discordTypes";
import DiscordBotInstallNotice from "@/app/setting/ui/DiscordBotInstallNotice";
import DiscordIcon from "@/Icons/DiscordIcon";
import DiscordGuildComponent from "@/app/setting/ui/DiscordGuildForm";
import DiscordPartyList from "./DiscordPartyList";
import DiscordMemberList from "./DiscordMemberList";

type Guild = { id: string; name: string; icon: string | null; owner: boolean; botInstalled: boolean; canManage: boolean };

function GuildAvatar({ guild }: { guild: Guild }) {
    return <Avatar size="sm" showFallback name={guild.name} src={guild.icon ? `https://cdn.discordapp.com/icons/${guild.id}/${guild.icon}.png?size=128` : undefined} className="shrink-0"/>;
}

function roleLabel(guild: Guild) {
    return guild.owner ? "소유자" : guild.canManage ? "관리자" : "이용자";
}

function roleColor(guild: Guild) {
    return guild.owner ? "text-orange-600 dark:text-orange-400" : guild.canManage ? "text-primary" : "text-default-500";
}

function ReadOnlyGuildTabs({ guildId, botInstalled, botUserId, onManagePermission }: { guildId: string, botInstalled: boolean, botUserId: string, onManagePermission: (canManage: boolean) => void }) {
    return <Tabs aria-label="Discord 서버 관리 기능" defaultSelectedKey="members" variant="solid" color="primary" classNames={{
        base: "w-full min-w-0",
        tabList: "w-full max-w-full gap-1 overflow-x-auto rounded-xl bg-default-100/70 p-1 dark:bg-white/5",
        tab: "h-10 whitespace-nowrap px-3 sm:px-4",
        tabContent: "font-semibold group-data-[selected=true]:text-white",
        panel: "w-full min-w-0 px-0 pt-4"
    }}>
        <Tab key="members" title="이용자 현황"><DiscordMemberList guildId={guildId} botInstalled={botInstalled} botUserId={botUserId} onManagePermission={onManagePermission}/></Tab>
        <Tab key="parties" title="파티 목록">
            {!botInstalled && <p className="mb-4 text-sm text-default-500">로츠고봇이 설치되지 않았습니다. 서버 관리자에게 설치를 요청해 주세요.</p>}
            <DiscordPartyList guildId={guildId}/>
        </Tab>
        <Tab key="welcome-role" title="입장 메시지 · 역할 지급" isDisabled/>
        <Tab key="nickname" title="닉네임 변경" isDisabled/>
        <Tab key="voice" title="음성 채널 생성" isDisabled/>
    </Tabs>;
}

export default function DiscordServerSection() {
    const [connection, setConnection] = useState<DiscordConnectionStatus | null>(null);
    const [guilds, setGuilds] = useState<Guild[]>([]);
    const [botUserId, setBotUserId] = useState("");
    const [selectedId, setSelectedId] = useState("");
    const [error, setError] = useState("");
    const [loading, setLoading] = useState(true);
    const [delegatedGuildId, setDelegatedGuildId] = useState("");

    useEffect(() => {
        setDelegatedGuildId("");
        if (!selectedId || !guilds.find(guild => guild.id === selectedId)?.botInstalled) return;
        let active = true;
        fetch(`/api/integrations/discord/guilds/${selectedId}/members?permission=1`, { cache: "no-store" })
            .then(async response => {
                if (!response.ok) return;
                const data = await response.json() as { canManage: boolean };
                if (active && data.canManage) setDelegatedGuildId(selectedId);
            })
            .catch(() => undefined);
        return () => { active = false; };
    }, [selectedId, guilds]);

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
            {loading ? <div className="flex flex-col items-center justify-center gap-3 py-8 text-sm text-default-500"><Spinner size="sm" color="primary" aria-label="서버 정보를 불러오는 중"/><p>서버 정보를 불러오는 중입니다.</p></div>
                : error ? <p className="py-8 text-center text-sm text-danger">{error}</p>
                : !connection?.linked ? <div className="flex min-h-36 flex-col items-center justify-center gap-2 text-center"><DiscordIcon className="h-8 w-8 text-default-400"/><p className="font-semibold">Discord 계정이 연동되지 않았습니다.</p><p className="text-sm text-default-500">서버 목록을 보려면 먼저 Discord 계정을 연동해 주세요.</p></div>
                : !connection.guildsAuthorized ? <div className="flex min-h-36 flex-col items-center justify-center gap-2 text-center"><p className="font-semibold">서버 목록 권한이 필요합니다.</p><p className="text-sm text-default-500">위의 권한 업데이트 버튼으로 승인해 주세요.</p></div>
                : <>
                    <div className="grid gap-3 sm:grid-cols-[minmax(0,320px)_minmax(0,1fr)]">
                        <Select label="서버 선택" placeholder="서버를 선택하세요" selectedKeys={selectedId ? new Set([selectedId]) : new Set([])} onSelectionChange={keys => setSelectedId(String(Array.from(keys)[0] ?? ""))} className="w-full" renderValue={() => selected ? <span className="flex items-center gap-2"><GuildAvatar guild={selected}/><span className="truncate">{selected.name}</span></span> : null}>
                            {guilds.map(guild => <SelectItem key={guild.id} textValue={guild.name}><span className="flex items-center gap-2"><GuildAvatar guild={guild}/><span className="min-w-0 flex-1 truncate">{guild.name}</span><span className={`text-xs ${roleColor(guild)}`}>{roleLabel(guild)}</span>{!guild.botInstalled && <span className="text-xs text-success-600 dark:text-success-400">봇 설치 필요</span>}</span></SelectItem>)}
                        </Select>
                        <div className="flex min-h-14 items-center justify-between gap-2 rounded-xl border border-default-200 bg-default-50/60 px-3 dark:border-white/10 dark:bg-white/[0.03]">
                            {selected ? <><div className="min-w-0"><p className={`text-sm font-semibold ${roleColor(selected)}`}>{roleLabel(selected)}</p><p className="truncate text-xs text-default-500">서버 ID: {selected.id}</p></div><Chip size="sm" variant="flat" color="success">{selected.botInstalled ? "봇 설치됨" : "봇 설치 필요"}</Chip></> : <p className="text-sm text-default-500">서버를 선택하면 권한과 봇 상태가 표시됩니다.</p>}
                        </div>
                    </div>
                    {guilds.length === 0 && <p className="text-sm text-default-500">가입한 Discord 서버가 없습니다.</p>}
                </>}
        </CardBody>
    </Card>
    {!loading && connection?.linked && connection.guildsAuthorized && !error && <Card radius="lg" shadow="none" className="mt-4 border border-default-200/80 dark:border-white/10"><CardBody className="p-4 sm:p-5">
        {!selected ? <div className="flex min-h-40 flex-col items-center justify-center gap-2 text-center text-sm text-default-500"><svg aria-hidden="true" className="h-9 w-9 text-default-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3" width="18" height="7" rx="2"/><rect x="3" y="14" width="18" height="7" rx="2"/><path d="M7 6.5h.01M7 17.5h.01M11 6.5h6M11 17.5h6"/></svg><p>서버를 선택해 주세요.</p></div>
            : !selected.canManage && delegatedGuildId !== selected.id ? <ReadOnlyGuildTabs key={selected.id} guildId={selected.id} botInstalled={selected.botInstalled} botUserId={botUserId} onManagePermission={canManage => { if (canManage) setDelegatedGuildId(selected.id); }}/>
            : !selected.botInstalled ? <DiscordBotInstallNotice botUserId={botUserId}/>
            : <DiscordGuildComponent key={selected.id} embeddedGuildId={selected.id}/>}
    </CardBody></Card>}
    </>;
}
