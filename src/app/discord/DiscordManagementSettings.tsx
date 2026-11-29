"use client";

import { useEffect, useState } from "react";
import { addToast, Button, Chip, Select, SelectItem, Spinner } from "@heroui/react";

type Role = { id: string; name: string; administrator: boolean };

export default function DiscordManagementSettings({ guildId }: { guildId: string }) {
    const [roles, setRoles] = useState<Role[]>([]);
    const [roleIds, setRoleIds] = useState<string[]>([]);
    const [selected, setSelected] = useState<Set<string>>(new Set());
    const [canEdit, setCanEdit] = useState(false);
    const [loading, setLoading] = useState(true);
    const [busy, setBusy] = useState(false);
    const [deleting, setDeleting] = useState(false);

    useEffect(() => {
        let active = true;
        setLoading(true);
        fetch(`/api/integrations/discord/guilds/${guildId}/managers`, { cache: "no-store" })
            .then(async response => { const data = await response.json(); if (!response.ok) throw new Error(data.error); return data; })
            .then(data => { if (active) { setRoles(data.roles); setRoleIds(data.roleIds); setCanEdit(data.canEdit); } })
            .catch(error => { if (active) addToast({ title: "설정 조회 실패", description: error.message, color: "danger" }); })
            .finally(() => { if (active) setLoading(false); });
        return () => { active = false; };
    }, [guildId]);

    async function changeRoles(method: "POST" | "DELETE", ids: string[]) {
        if (busy) return;
        setBusy(true);
        try {
            const response = await fetch(`/api/integrations/discord/guilds/${guildId}/managers`, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(method === "POST" ? { roleIds: ids } : { roleId: ids[0] }) });
            const data = await response.json();
            if (!response.ok) throw new Error(data.error ?? "역할을 변경하지 못했습니다.");
            setRoleIds(data.roleIds);
            setSelected(new Set());
        } catch (error) { addToast({ title: "관리 역할 변경 실패", description: error instanceof Error ? error.message : "다시 시도해 주세요.", color: "danger" }); }
        finally { setBusy(false); }
    }

    async function deleteParties() {
        if (deleting || !window.confirm("선택한 서버의 모든 파티와 Discord 모집 메시지를 삭제하시겠습니까?")) return;
        setDeleting(true);
        try {
            const response = await fetch(`/api/integrations/discord/guilds/${guildId}/parties`, { method: "DELETE" });
            const data = await response.json();
            if (!response.ok) throw new Error(data.error ?? "일괄 삭제에 실패했습니다.");
            window.dispatchEvent(new CustomEvent("discord-parties-changed", { detail: guildId }));
            addToast({ title: `파티 ${data.deleted}개 삭제 완료`, description: data.failed ? `${data.failed}개는 삭제하지 못했습니다. 다시 시도해 주세요.` : undefined, color: data.failed ? "warning" : "success" });
        } catch (error) { addToast({ title: "파티 삭제 실패", description: error instanceof Error ? error.message : "다시 시도해 주세요.", color: "danger" }); }
        finally { setDeleting(false); }
    }

    if (loading) return <div className="flex justify-center py-12"><Spinner color="primary"/></div>;
    return <div className="space-y-4">
        <div className="grid gap-4 rounded-xl border border-default-200 p-4 dark:border-white/10 sm:grid-cols-2">
            <div><h3 className="font-semibold">관리 역할</h3><p className="mt-1 text-xs text-default-500">선택한 역할을 가진 이용자는 로츠고의 서버 관리 기능을 사용할 수 있습니다.</p>
                <div className="mt-3 flex flex-wrap gap-2">{roleIds.length ? roleIds.map(id => <Chip key={id} onClose={canEdit && !busy ? () => void changeRoles("DELETE", [id]) : undefined} variant="flat" color="primary">{roles.find(role => role.id === id)?.name ?? id}</Chip>) : <span className="text-sm text-default-500">설정된 역할이 없습니다.</span>}</div>
            </div>
            {canEdit && <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-end"><Select label="관리 역할 추가" selectionMode="multiple" selectedKeys={selected} onSelectionChange={keys => setSelected(new Set(Array.from(keys).map(String)))} isDisabled={busy} className="w-full sm:w-[200px] sm:shrink-0">
                {roles.map(role => <SelectItem key={role.id} isDisabled={role.administrator || roleIds.includes(role.id)}>{role.name}</SelectItem>)}
            </Select><Button color="primary" isDisabled={!selected.size || busy} isLoading={busy} onPress={() => void changeRoles("POST", [...selected])} className="w-fit min-w-0 px-4">추가</Button></div>}
        </div>
        <div className="flex flex-col gap-3 rounded-xl border border-danger-200 bg-danger-50/40 p-4 dark:border-danger-800/40 dark:bg-danger-950/10 sm:flex-row sm:items-center sm:justify-between">
            <div><h3 className="font-semibold text-danger">서버 파티 일괄 삭제</h3><p className="mt-1 text-xs text-default-500">선택한 서버의 모든 파티와 Discord 모집 메시지를 삭제합니다.</p></div>
            <Button color="danger" isLoading={deleting} isDisabled={deleting} onPress={() => void deleteParties()}>모든 파티 삭제</Button>
        </div>
    </div>;
}
