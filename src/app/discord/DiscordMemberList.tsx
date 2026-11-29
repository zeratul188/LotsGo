"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Avatar, Button, Chip, Input, Pagination, Progress, Select, SelectItem, Tooltip, Modal, ModalContent, ModalHeader, ModalBody, ModalFooter, Textarea, Popover, PopoverTrigger, PopoverContent } from "@heroui/react";

type Member = { id: string; username: string; name: string; avatar: string | null; roleIds: string[]; joinedAt: string | null };
type Role = { id: string; name: string; color: number; position: number; administrator: boolean };
type Note = { id: string; text: string; name: string; username: string };
type SortKey = "name" | "username" | "roles" | "joinedAt";
type SortDirection = "asc" | "desc";
const PAGE_SIZE = 30;
const cooldownKey = "discord-members-refresh-until";

export default function DiscordMemberList({ guildId, botInstalled, botUserId, onManagePermission }: { guildId: string; botInstalled: boolean; botUserId?: string; onManagePermission?: (canManage: boolean) => void }) {
    const [members, setMembers] = useState<Member[]>([]);
    const [roles, setRoles] = useState<Role[]>([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const [search, setSearch] = useState("");
    const [selectedRoles, setSelectedRoles] = useState<Set<string>>(new Set());
    const [page, setPage] = useState(1);
    const [sort, setSort] = useState<{ key: SortKey | "default"; direction: SortDirection }>({ key: "default", direction: "desc" });
    const [cooldownUntil, setCooldownUntil] = useState(0);
    const [now, setNow] = useState(Date.now());
    const [canManage, setCanManage] = useState(false);
    const [notes, setNotes] = useState<Note[]>([]);
    const [departedNotes, setDepartedNotes] = useState<Note[]>([]);
    const [withoutRoles, setWithoutRoles] = useState(false);
    const [editing, setEditing] = useState<Member | null>(null);
    const [draft, setDraft] = useState("");
    const [saving, setSaving] = useState(false);
    const [noteError, setNoteError] = useState("");
    const requestId = useRef(0);

    const load = useCallback(async () => {
        if (!botInstalled) return;
        const currentRequest = ++requestId.current;
        setLoading(true);
        setError("");
        try {
            const response = await fetch(`/api/integrations/discord/guilds/${guildId}/members`, { cache: "no-store" });
            const data = await response.json();
            if (!response.ok) throw new Error(data.error || "서버 구성원을 불러오지 못했습니다.");
            if (currentRequest !== requestId.current) return;
            setMembers(data.members ?? []);
            setRoles(data.roles ?? []);
            setCanManage(data.canManage === true);
            onManagePermission?.(data.canManage === true);
            setNotes(data.notes ?? []);
            setDepartedNotes(data.departedNotes ?? []);
        } catch (cause) {
            if (currentRequest === requestId.current) setError(cause instanceof Error ? cause.message : "서버 구성원을 불러오지 못했습니다.");
        } finally { if (currentRequest === requestId.current) setLoading(false); }
    }, [guildId, botInstalled]);

    useEffect(() => { setMembers([]); setRoles([]); setCanManage(false); setNotes([]); setDepartedNotes([]); setEditing(null); setWithoutRoles(false); setSearch(""); setSelectedRoles(new Set()); setPage(1); setSort({ key: "default", direction: "desc" }); void load(); return () => { requestId.current += 1; }; }, [load]);
    useEffect(() => {
        setCooldownUntil(Number(localStorage.getItem(cooldownKey) || 0));
        const timer = window.setInterval(() => setNow(Date.now()), 1000);
        return () => window.clearInterval(timer);
    }, []);

    const filtered = useMemo(() => {
        const query = search.trim().replace(/^@/, "").toLocaleLowerCase();
        if (withoutRoles) return members.filter(member => !member.roleIds.some(id => id !== guildId));
        return members.filter(member => (!query || member.name.toLocaleLowerCase().includes(query) || member.username.toLocaleLowerCase().includes(query))
            && (selectedRoles.size === 0 || member.roleIds.some(id => selectedRoles.has(id))));
    }, [members, search, selectedRoles, withoutRoles, guildId]);
    const roleMap = useMemo(() => new Map(roles.map(role => [role.id, role])), [roles]);
    const sorted = useMemo(() => [...filtered].sort((a, b) => {
        const aRoles = a.roleIds.map(id => roleMap.get(id)).filter((role): role is Role => !!role);
        const bRoles = b.roleIds.map(id => roleMap.get(id)).filter((role): role is Role => !!role);
        const adminOrder = Number(bRoles.some(role => role.administrator)) - Number(aRoles.some(role => role.administrator));
        if (sort.key === "default" && adminOrder) return adminOrder;
        let result = 0;
        if (sort.key === "roles" || sort.key === "default") result = aRoles.length - bRoles.length;
        else if (sort.key === "joinedAt") result = (a.joinedAt ? Date.parse(a.joinedAt) || 0 : 0) - (b.joinedAt ? Date.parse(b.joinedAt) || 0 : 0);
        else result = a[sort.key].localeCompare(b[sort.key], "ko", { sensitivity: "base", numeric: true });
        if (result) return sort.direction === "asc" ? result : -result;
        return a.name.localeCompare(b.name, "ko", { sensitivity: "base", numeric: true }) || a.id.localeCompare(b.id);
    }), [filtered, roleMap, sort]);
    const pages = Math.max(1, Math.ceil(sorted.length / PAGE_SIZE));
    const currentPage = Math.min(page, pages);
    const visible = sorted.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
    const changeSort = (key: SortKey) => { setSort(previous => ({ key, direction: previous.key === key ? previous.direction === "asc" ? "desc" : "asc" : key === "roles" ? "desc" : "asc" })); setPage(1); };
    const refresh = () => {
        const until = Date.now() + 10_000;
        localStorage.setItem(cooldownKey, String(until));
        setCooldownUntil(until);
        setNow(Date.now());
        void load();
    };
    const joinedText = (value: string | null) => {
        if (!value || Number.isNaN(Date.parse(value))) return "가입일 확인 불가";
        return new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(value));
    };
    const roleChips = (member: Member) => {
        const assigned = member.roleIds.map(id => roleMap.get(id)).filter((role): role is Role => !!role).sort((a, b) => b.position - a.position);
        const chip = (role: Role) => <Chip key={role.id} size="sm" variant={role.administrator ? "solid" : "flat"} color={role.administrator ? "primary" : "default"} style={!role.administrator && role.color > 0 ? { color: `#${role.color.toString(16).padStart(6, "0")}` } : undefined}>{role.name}</Chip>;
        return assigned.length ? <div className="flex flex-wrap items-center gap-1">{assigned.slice(0, 4).map(chip)}{assigned.length > 4 && <Tooltip content={<div className="flex max-w-64 flex-wrap gap-1 p-1">{assigned.slice(4).map(chip)}</div>}><Button isIconOnly size="sm" radius="full" variant="flat" aria-label={`숨겨진 역할 ${assigned.length - 4}개 보기`} className="h-6 min-w-6 w-6 text-sm">+</Button></Tooltip>}</div> : <span className="text-default-400">역할 없음</span>;
    };
    const sortHeader = (key: SortKey, label: string) => <button type="button" onClick={() => changeSort(key)} className="flex items-center gap-1 text-left hover:text-primary" aria-label={`${label} 정렬`} aria-sort={sort.key === key ? sort.direction === "asc" ? "ascending" : "descending" : "none"}>{label}<span aria-hidden="true" className={sort.key === key ? "text-primary" : "text-default-400"}>{sort.key === key ? sort.direction === "asc" ? "↑" : "↓" : "↕"}</span></button>;
    const noteCell = (member: Member) => <button type="button" className="min-h-9 w-full min-w-0 rounded-lg bg-default-100/60 px-2 py-1 text-left text-xs text-default-500 hover:bg-default-200 focus-visible:outline-primary" onClick={() => { setEditing(member); setDraft(notes.find(note => note.id === member.id)?.text ?? ""); setNoteError(""); }}><span className="line-clamp-3 whitespace-pre-wrap break-all">{notes.find(note => note.id === member.id)?.text || "메모 추가"}</span></button>;
    const mutateNotes = async (cleanup: boolean) => {
        setSaving(true); setNoteError("");
        try {
            const response = await fetch(`/api/integrations/discord/guilds/${guildId}/members/notes`, { method: cleanup ? "DELETE" : "PUT", headers: { "Content-Type": "application/json" }, ...(!cleanup ? { body: JSON.stringify({ userId: editing?.id, text: draft }) } : {}) });
            const data = await response.json();
            if (!response.ok) throw new Error(data.error || "메모를 처리하지 못했습니다.");
            if (cleanup) setDepartedNotes(current => current.filter(note => !data.deletedIds.includes(note.id)));
            else { setNotes(current => [...current.filter(note => note.id !== data.note.id), ...(data.note.text ? [data.note] : [])]); setEditing(null); }
        } catch (cause) { setNoteError(cause instanceof Error ? cause.message : "메모를 처리하지 못했습니다."); }
        finally { setSaving(false); }
    };
    const columns = canManage ? "grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1.5fr)_minmax(0,1fr)_minmax(140px,180px)]" : "grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,2fr)_minmax(0,1fr)]";

    return <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-default-200 bg-default-50/60 p-3 dark:border-white/10 dark:bg-white/[0.03]">
            <p className="mr-auto whitespace-nowrap text-sm font-semibold">서버 이용자 {members.length}명{(withoutRoles || search || selectedRoles.size > 0) && <span className="ml-2 text-default-500">· 검색 결과 {filtered.length}명</span>}</p>
            <Input isDisabled={withoutRoles} size="sm" aria-label="별명 또는 Discord 아이디 검색" placeholder="별명 또는 Discord 아이디 검색" value={search} onValueChange={value => { setSearch(value); setPage(1); }} className="w-full sm:w-56"/>
            <Select isDisabled={withoutRoles} size="sm" aria-label="역할 필터" placeholder="전체 역할" selectionMode="multiple" selectedKeys={selectedRoles} onSelectionChange={keys => { setSelectedRoles(keys === "all" ? new Set(roles.map(role => role.id)) : new Set(Array.from(keys).map(String))); setPage(1); }} className="w-full sm:w-52" renderValue={items => `${items.length}개 역할 선택`}>
                {roles.map(role => <SelectItem key={role.id} textValue={role.name}>{role.name}</SelectItem>)}
            </Select>
            <Tooltip content="역할 없는 이용자만 보기"><Button isIconOnly role="switch" aria-checked={withoutRoles} aria-label="역할 없는 이용자만 보기" size="sm" radius="lg" variant="flat" className={withoutRoles ? "border border-primary/50 bg-primary/15 text-primary-700 dark:border-blue-400/60 dark:bg-blue-400/20 dark:text-[#bfdbfe]" : "border border-transparent text-default-700 dark:text-white"} onPress={() => { setWithoutRoles(value => !value); setPage(1); }}><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-4 w-4"><circle cx="9" cy="7" r="4"/><path d="M2 21v-3a7 7 0 0 1 12-5M16 17h6"/></svg></Button></Tooltip>
            <Button isIconOnly size="sm" radius="lg" variant="flat" aria-label="길드원 목록 새로고침" title={cooldownUntil > now ? `${Math.ceil((cooldownUntil - now) / 1000)}초 후 새로고침 가능` : "새로고침"} isDisabled={loading || !botInstalled || cooldownUntil > now} onPress={refresh}><svg aria-hidden="true" className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20 11a8 8 0 0 0-14-5L3 9"/><path d="M3 4v5h5M4 13a8 8 0 0 0 14 5l3-3"/><path d="M21 20v-5h-5"/></svg></Button>
        </div>
        {canManage && departedNotes.length > 0 && <Popover placement="bottom-start"><PopoverTrigger><button className="text-left text-sm text-danger">메모가 남아 있는 탈퇴 이용자가 {departedNotes.length}명 있습니다.</button></PopoverTrigger><PopoverContent className="w-80 max-w-[calc(100vw-32px)] items-stretch gap-3 p-4"><p className="font-semibold">탈퇴 이용자 메모</p><div className="max-h-72 space-y-2 overflow-y-auto">{departedNotes.map(note => <div key={note.id} className="rounded-lg bg-default-100 p-2"><p className="text-sm font-semibold">{note.name}</p><p className="text-xs text-default-500">@{note.username}</p><p className="mt-1 whitespace-pre-wrap break-all text-sm">{note.text}</p></div>)}</div>{noteError && <p role="alert" className="text-xs text-danger">{noteError}</p>}<Button color="danger" isLoading={saving} onPress={() => void mutateNotes(true)}>탈퇴 이용자 메모 전체 삭제</Button></PopoverContent></Popover>}
        {loading && <Progress aria-label="서버 이용자 목록 로딩" size="sm" isIndeterminate color="primary"/>}
        {!botInstalled ? <div className="flex flex-col items-center gap-3 py-10 text-center"><p className="text-sm text-default-500">이용자 현황을 보려면 로츠고봇이 서버에 설치되어 있어야 합니다.</p>{botUserId && <Button as="a" href={`https://discord.com/oauth2/authorize?client_id=${botUserId}&permissions=405883920&integration_type=0&scope=bot+applications.commands`} target="_blank" rel="noreferrer" color="default" radius="lg" className="font-semibold">로츠고봇 초대</Button>}</div>
            : error ? <p className="py-10 text-center text-sm text-danger">{error}</p>
            : !loading && filtered.length === 0 ? <p className="py-10 text-center text-sm text-default-500">{members.length ? "조건에 맞는 이용자가 없습니다." : "서버 이용자가 없습니다."}</p>
            : <><div className="hidden overflow-hidden rounded-xl border border-default-200 dark:border-white/10 lg:block">
                <div className={`grid ${columns} gap-3 bg-default-50 px-4 py-2 text-xs font-semibold text-default-500 dark:bg-white/[0.03]`}>{sortHeader("name", "이용자")}{sortHeader("username", "Discord 아이디")}{sortHeader("roles", "보유 역할")}{sortHeader("joinedAt", "서버 가입일")}{canManage && <span>메모</span>}</div>
                {visible.map(member => <div key={member.id} className={`grid ${columns} items-center gap-3 border-t border-default-200 px-4 py-3 text-sm dark:border-white/10`}><div className="flex min-w-0 items-center gap-2"><Avatar size="sm" showFallback name={member.name} src={member.avatar || undefined}/><span className="truncate font-semibold" title={member.name}>{member.name}</span></div><span className="truncate text-default-500" title={`@${member.username}`}>@{member.username}</span>{roleChips(member)}<span className="text-xs text-default-500">{joinedText(member.joinedAt)}</span>{canManage && noteCell(member)}</div>)}
            </div><div className="space-y-2 lg:hidden">{visible.map(member => <div key={member.id} className="rounded-xl border border-default-200 p-3 dark:border-white/10"><div className="flex items-center gap-2"><Avatar size="sm" showFallback name={member.name} src={member.avatar || undefined}/><div className="min-w-0"><p className="truncate font-semibold">{member.name}</p><p className="truncate text-xs text-default-500">@{member.username}</p></div></div><div className="mt-3">{roleChips(member)}</div><p className="mt-2 text-xs text-default-500">서버 가입일 · {joinedText(member.joinedAt)}</p>{canManage && <div className="mt-3">{noteCell(member)}</div>}</div>)}</div></>}
        <Modal isOpen={canManage && !!editing} onClose={() => { if (!saving) setEditing(null); }} size="sm"><ModalContent><ModalHeader>{editing?.name} 메모</ModalHeader><ModalBody><Textarea aria-label="관리자 공용 메모" placeholder="메모를 입력하세요" maxLength={120} value={draft} onValueChange={setDraft} description={draft.length + " / 120"} isDisabled={saving}/>{noteError && <p role="alert" className="text-sm text-danger">{noteError}</p>}</ModalBody><ModalFooter><Button variant="light" isDisabled={saving} onPress={() => setEditing(null)}>취소</Button><Button color="primary" isLoading={saving} onPress={() => void mutateNotes(false)}>저장</Button></ModalFooter></ModalContent></Modal>
        {pages > 1 && <div className="flex justify-center pt-2"><Pagination page={currentPage} total={pages} onChange={setPage} color="primary" showControls/></div>}
    </div>;
}
