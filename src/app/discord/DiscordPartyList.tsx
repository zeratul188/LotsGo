"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { addToast, Button, Input, Progress, Select, SelectItem } from "@heroui/react";
import AttackIcon from "@/Icons/AttackIcon";
import SupportorIcon from "@/Icons/SupportorIcon";
import DeleteIcon from "@/app/icons/DeleteIcon";
import PersonIcon from "@/Icons/PersonIcon";
import SearchEmptyIcon from "@/Icons/SearchEmptyIcon";

type Participant = { discordUserId: string; characterName: string; characterClassName: string; itemAvgLevel: string; combatPower: string; role: "dealer" | "support" };
type Party = { id: string; title: string; bossNames: string[]; dateText: string; ownerDisplay: string; canManage: boolean; maxParticipants: number; participants: Participant[]; status: "active" | "deleting" };

export default function DiscordPartyList({ guildId }: { guildId: string }) {
    const [parties, setParties] = useState<Party[]>([]);
    const [loading, setLoading] = useState(true);
    const [deletingId, setDeletingId] = useState("");
    const [messageAction, setMessageAction] = useState<{ partyId: string; method: "POST" | "PUT" } | null>(null);
    const [error, setError] = useState("");
    const [search, setSearch] = useState("");
    const [content, setContent] = useState("");
    const [cooldownUntil, setCooldownUntil] = useState(0);
    const [messageCooldownUntil, setMessageCooldownUntil] = useState(0);
    const [now, setNow] = useState(0);
    const requestId = useRef(0);
    const messageBusyRef = useRef(false);
    const cooldownKey = `discord-party-refresh-${guildId}`;
    const messageCooldownKey = `discord-party-message-refresh-${guildId}`;

    const loadParties = useCallback(async () => {
        const currentRequest = ++requestId.current;
        setLoading(true);
        setError("");
        try {
            const response = await fetch(`/api/integrations/discord/guilds/${guildId}/parties`, { cache: "no-store" });
            const data = await response.json();
            if (!response.ok) throw new Error(data.error ?? "파티 목록을 불러오지 못했습니다.");
            if (requestId.current === currentRequest) setParties(data.parties ?? []);
        } catch (cause) {
            if (requestId.current === currentRequest) setError(cause instanceof Error ? cause.message : "파티 목록을 불러오지 못했습니다.");
        } finally { if (requestId.current === currentRequest) setLoading(false); }
    }, [guildId]);

    useEffect(() => {
        setParties([]);
        setSearch("");
        setContent("");
        setCooldownUntil(Number(sessionStorage.getItem(cooldownKey)) || 0);
        setMessageCooldownUntil(Number(localStorage.getItem(messageCooldownKey)) || 0);
        setNow(Date.now());
        void loadParties();
        return () => { requestId.current += 1; };
    }, [cooldownKey, messageCooldownKey, loadParties]);

    useEffect(() => {
        const onChange = (event: Event) => {
            if ((event as CustomEvent<string>).detail === guildId) void loadParties();
        };
        window.addEventListener("discord-parties-changed", onChange);
        return () => window.removeEventListener("discord-parties-changed", onChange);
    }, [guildId, loadParties]);

    useEffect(() => {
        const onStorage = (event: StorageEvent) => {
            if (event.key === messageCooldownKey) setMessageCooldownUntil(Number(event.newValue) || 0);
        };
        window.addEventListener("storage", onStorage);
        return () => window.removeEventListener("storage", onStorage);
    }, [messageCooldownKey]);

    useEffect(() => {
        if (cooldownUntil <= now && messageCooldownUntil <= now) return;
        const timer = window.setInterval(() => setNow(Date.now()), 1000);
        return () => window.clearInterval(timer);
    }, [cooldownUntil, messageCooldownUntil, now]);

    const contents = useMemo(() => [...new Set(parties.flatMap(party => party.bossNames))].sort((a, b) => a.localeCompare(b, "ko")), [parties]);
    const filteredParties = useMemo(() => parties.filter(party => {
        const query = search.trim().toLocaleLowerCase();
        return (!query || party.title.toLocaleLowerCase().includes(query) || party.ownerDisplay.toLocaleLowerCase().includes(query))
            && (!content || party.bossNames.includes(content));
    }), [parties, search, content]);

    const refresh = () => {
        const nextAllowed = Number(sessionStorage.getItem(cooldownKey)) || 0;
        if (loading || Date.now() < nextAllowed) return;
        const until = Date.now() + 10_000;
        sessionStorage.setItem(cooldownKey, String(until));
        setCooldownUntil(until);
        setNow(Date.now());
        void loadParties();
    };

    const remove = async (party: Party) => {
        if (!party.canManage) return;
        if (!window.confirm(`「${party.title}」 파티와 Discord 모집 메시지를 삭제할까요?`)) return;
        setDeletingId(party.id);
        try {
            const response = await fetch(`/api/integrations/discord/guilds/${guildId}/parties/${party.id}`, { method: "DELETE" });
            const data = await response.json();
            if (!response.ok) throw new Error(data.error ?? "삭제하지 못했습니다.");
            setParties(current => current.filter(item => item.id !== party.id));
            addToast({ title: "파티를 삭제했습니다.", color: "success" });
        } catch (cause) {
            addToast({ title: "삭제 실패", description: cause instanceof Error ? cause.message : "다시 시도해 주세요.", color: "danger" });
        } finally { setDeletingId(""); }
    };

    const changeMessage = async (party: Party, method: "POST" | "PUT") => {
        const nextAllowed = Number(localStorage.getItem(messageCooldownKey)) || 0;
        if (!party.canManage || party.status !== "active" || loading || deletingId || messageBusyRef.current || Date.now() < nextAllowed) return;
        messageBusyRef.current = true;
        setMessageAction({ partyId: party.id, method });
        let orphanMessageUrl: string | null = null;
        try {
            const response = await fetch(`/api/integrations/discord/guilds/${guildId}/parties/${party.id}`, { method });
            const data = await response.json();
            if (response.status === 429) {
                const until = Date.now() + 15_000;
                localStorage.setItem(messageCooldownKey, String(until));
                setMessageCooldownUntil(until);
                setNow(Date.now());
            }
            if (!response.ok) {
                if (method === "PUT" && typeof data.orphanMessageUrl === "string" && /^https:\/\/discord\.com\/channels\/\d+\/\d+\/\d+$/.test(data.orphanMessageUrl)) {
                    orphanMessageUrl = data.orphanMessageUrl;
                }
                throw new Error(data.error ?? (method === "POST" ? "메시지를 갱신하지 못했습니다." : "메시지를 끌어올리지 못했습니다."));
            }
            const until = Date.now() + 15_000;
            localStorage.setItem(messageCooldownKey, String(until));
            setMessageCooldownUntil(until);
            setNow(Date.now());
            if (method === "POST") {
                addToast({ title: "모집 메시지를 갱신했습니다.", color: "success" });
            } else {
                addToast({ title: "모집 메시지를 끌어올렸습니다.", color: "success" });
                if (data.oldMessageRemovalFailed) {
                    addToast({ title: "기존 메시지를 삭제하지 못했습니다.", description: "봇의 메시지 관리 권한을 확인해 주세요.", color: "warning" });
                }
            }
        } catch (cause) {
            const message = cause instanceof Error ? cause.message : "다시 시도해 주세요.";
            addToast({
                title: method === "POST" ? "갱신 실패" : "끌어올리기 실패",
                description: orphanMessageUrl ? <span>{message}<a href={orphanMessageUrl} target="_blank" rel="noopener noreferrer" className="mt-1 block break-all underline">{orphanMessageUrl}</a></span> : message,
                color: "danger"
            });
        } finally {
            messageBusyRef.current = false;
            setMessageAction(null);
        }
    };

    return <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-default-200 bg-default-50/60 p-3 dark:border-white/10 dark:bg-white/[0.03]"><p className="mr-auto whitespace-nowrap text-sm font-semibold">파티 총 {parties.length}개</p><Input size="sm" aria-label="파티 제목 또는 파티장 검색" placeholder="제목 또는 파티장 검색" value={search} onValueChange={setSearch} className="w-full sm:w-56"/><Select size="sm" aria-label="콘텐츠 선택" placeholder="전체 콘텐츠" selectedKeys={content ? [content] : ["__all__"]} onSelectionChange={keys => { const selected = String(Array.from(keys)[0] ?? "__all__"); setContent(selected === "__all__" ? "" : selected); }} className="w-full sm:w-48">{["__all__", ...contents].map(name => <SelectItem key={name} textValue={name === "__all__" ? "전체 콘텐츠" : name}>{name === "__all__" ? "전체 콘텐츠" : name}</SelectItem>)}</Select><Button isIconOnly size="sm" radius="lg" variant="flat" aria-label="파티 목록 새로고침" title={cooldownUntil > now ? `${Math.ceil((cooldownUntil - now) / 1000)}초 후 새로고침 가능` : "새로고침"} isDisabled={loading || cooldownUntil > now} onPress={refresh}><svg aria-hidden="true" className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20 11a8 8 0 0 0-14-5L3 9"/><path d="M3 4v5h5M4 13a8 8 0 0 0 14 5l3-3"/><path d="M21 20v-5h-5"/></svg></Button></div>
        {loading && <Progress isIndeterminate aria-label="파티 목록을 불러오는 중" size="sm" color="primary"/>}
        {loading && !parties.length ? <p className="py-12 text-center text-sm text-default-500">파티 목록을 불러오는 중입니다.</p> : null}
        {error && <p className="py-12 text-center text-sm text-danger">{error}</p>}
        {!loading && !error && !filteredParties.length && <div className="flex flex-col items-center justify-center gap-2 py-12 text-center text-sm text-default-500"><SearchEmptyIcon size={40} className="text-default-400"/><p>{parties.length ? "검색 조건에 맞는 파티가 없습니다." : "이 서버에 등록된 파티가 없습니다."}</p></div>}
        {filteredParties.length > 0 && <>
        <div className="hidden grid-cols-[minmax(0,1.2fr)_minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1.3fr)_90px_112px] gap-3 px-4 text-xs font-semibold text-default-500 lg:grid"><span>제목</span><span>레이드 목록</span><span>일정</span><span>파티장</span><span>참여 인원</span><span>관리</span></div>
        {filteredParties.map(party => <div key={party.id} className="overflow-hidden rounded-xl border border-default-200 dark:border-white/10">
            <div className="grid gap-3 p-4 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1.3fr)_90px_112px] lg:items-center">
                <p className="min-w-0 break-words font-semibold">{party.title}</p>
                <div className="min-w-0 text-sm text-default-600 dark:text-default-400"><span className="text-xs text-default-400 lg:hidden">레이드</span>{party.bossNames.length ? party.bossNames.map((name, index) => <p key={`${name}-${index}`} className="break-words">{name}</p>) : <p>레이드 정보 없음</p>}</div>
                <p className="min-w-0 break-words text-sm"><span className="mr-2 text-xs text-default-400 lg:hidden">일정</span>{party.dateText}</p>
                <div className="min-w-0 break-words text-left text-sm"><span className="text-xs text-default-400 lg:hidden">파티장</span><p>{party.ownerDisplay.replace(/ \(@[^)]+\)$/, "")}</p><p className="text-xs text-default-500">{party.ownerDisplay.match(/\(@([^)]+)\)$/)?.[1] ? `@${party.ownerDisplay.match(/\(@([^)]+)\)$/)?.[1]}` : ""}</p></div>
                <div className="flex items-center justify-between gap-3 lg:contents">
                    <div className="flex w-fit min-w-0 flex-col items-start gap-0.5">
                        <div className="grid grid-cols-4 gap-0.5" aria-label={`참여 인원 ${party.participants.length}명, 정원 ${party.maxParticipants}명`}>
                            {Array.from({ length: party.maxParticipants }, (_, index) => <PersonIcon key={index} className={`h-5 w-3 fill-current ${index < party.participants.length ? "text-green-600 dark:text-green-400" : "text-gray-400 dark:text-gray-500"}`}/>)}
                        </div>
                        <span className="w-full text-center text-xs text-default-500">{party.participants.length}/{party.maxParticipants}</span>
                    </div>
                    <div className="flex items-center gap-1">
                        <Button isIconOnly size="sm" radius="full" color="primary" variant="flat" aria-label={`${party.title} 메시지 갱신`} title={!party.canManage ? "서버 관리자 또는 파티장만 갱신할 수 있습니다." : messageCooldownUntil > now ? `${Math.ceil((messageCooldownUntil - now) / 1000)}초 후 갱신 가능` : "메시지 갱신"} isLoading={messageAction?.partyId === party.id && messageAction?.method === "POST"} isDisabled={!party.canManage || party.status !== "active" || loading || !!deletingId || !!messageAction || messageCooldownUntil > now} onPress={() => void changeMessage(party, "POST")}><svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M20 11.5a7.5 7.5 0 0 1-7.5 7.5H7l-4 2v-6.5A7.5 7.5 0 0 1 10.5 4h2A7.5 7.5 0 0 1 20 11.5Z"/><path d="M8 10h7M8 13h5"/></svg></Button>
                        <Button isIconOnly size="sm" radius="full" color="secondary" variant="flat" aria-label={`${party.title} 메시지 끌어올리기`} title={!party.canManage ? "서버 관리자 또는 파티장만 끌어올릴 수 있습니다." : messageCooldownUntil > now ? `${Math.ceil((messageCooldownUntil - now) / 1000)}초 후 끌어올리기 가능` : "메시지 끌어올리기 (새 메시지 게시)"} isLoading={messageAction?.partyId === party.id && messageAction?.method === "PUT"} isDisabled={!party.canManage || party.status !== "active" || loading || !!deletingId || !!messageAction || messageCooldownUntil > now} onPress={() => void changeMessage(party, "PUT")}><svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M12 17V5m-4 4 4-4 4 4M4 20h16"/></svg></Button>
                        <Button isIconOnly size="sm" radius="full" color="danger" variant="flat" aria-label={`${party.title} 삭제`} title={!party.canManage ? "서버 관리자 또는 파티장만 삭제할 수 있습니다." : "파티 삭제"} isLoading={deletingId === party.id} isDisabled={!party.canManage || !!messageAction} onPress={() => void remove(party)}><DeleteIcon/></Button>
                    </div>
                </div>
            </div>
            <div className="grid gap-2 border-t border-default-200 bg-default-50/70 p-3 text-default-600 dark:border-white/10 dark:bg-white/[0.04] dark:text-default-400 sm:grid-cols-2 xl:grid-cols-4">
                {party.participants.length ? party.participants.map(member => <div key={member.discordUserId} className="min-w-0 rounded-xl border border-default-200 bg-white px-3 py-2.5 shadow-sm dark:border-white/10 dark:bg-[#1e1e1e]"><div className="flex items-center gap-1.5">{member.role === "support" ? <SupportorIcon size={16}/> : <AttackIcon size={15} color="currentColor" className="shrink-0 text-rose-600"/>}<strong className="truncate text-sm text-foreground">{member.characterName}</strong></div><p className="mt-1 break-words text-xs">{member.characterClassName} · Lv.{member.itemAvgLevel} · <span className={member.role === "support" ? "font-semibold text-emerald-600 dark:text-emerald-400" : "font-semibold text-rose-600 dark:text-rose-400"}>{member.combatPower}</span></p></div>) : <p className="px-2 py-1 text-xs">참여한 캐릭터가 없습니다.</p>}
            </div>
        </div>)}
        </>}
    </div>;
}
