import { NextRequest, NextResponse } from "next/server";
import { adminDB } from "@/utiils/firebaseAdmin";
import { getAuthenticatedMemberSession } from "@/lib/serverSession";
import { assertDiscordGuildAdministrator, assertDiscordGuildManager, canManageDiscordGuild, getDiscordGuildManagerRoleIds, getDiscordGuildMembers } from "@/lib/discordGuild";

type Context = { params: Promise<{ guildId: string }> };

async function handle(req: NextRequest, context: Context, method: "GET" | "POST" | "DELETE") {
    try {
        if (method !== "GET" && req.headers.get("origin") && req.headers.get("origin") !== req.nextUrl.origin) return NextResponse.json({ error: "잘못된 요청입니다." }, { status: 403 });
        const session = await getAuthenticatedMemberSession(req);
        if (!session) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
        const { guildId } = await context.params;
        const guild = method === "GET" ? await assertDiscordGuildManager(req, session, guildId) : await assertDiscordGuildAdministrator(req, session, guildId);
        const roles = (await getDiscordGuildMembers(guildId)).roles;
        const ref = adminDB.collection("discordGuildManagerRoles").doc(guildId);
        const configured = await getDiscordGuildManagerRoleIds(guildId);
        if (method === "GET") return NextResponse.json({ roles, roleIds: configured, canEdit: canManageDiscordGuild(guild) });
        const body = await req.json().catch(() => null);
        const ids: unknown = method === "POST" ? body?.roleIds : [body?.roleId];
        if (!Array.isArray(ids) || !ids.length || ids.length > 50 || ids.some(id => typeof id !== "string" || !/^\d{17,20}$/.test(id))) return NextResponse.json({ error: "역할을 확인해 주세요." }, { status: 400 });
        const requested = ids as string[];
        if (method === "POST" && requested.some(id => configured.includes(id) || !roles.some(role => role.id === id && !role.administrator))) return NextResponse.json({ error: "추가할 수 없는 역할이 포함되어 있습니다." }, { status: 400 });
        if (method === "DELETE" && !configured.includes(requested[0])) return NextResponse.json({ error: "설정된 역할이 아닙니다." }, { status: 404 });
        const next = await adminDB.runTransaction(async tx => {
            const current = await tx.get(ref);
            const saved = Array.isArray(current.data()?.roleIds) ? current.data()!.roleIds as string[] : [];
            if (method === "POST" && requested.some(id => saved.includes(id))) throw new Error("ROLE_CHANGED");
            if (method === "DELETE" && !saved.includes(requested[0])) throw new Error("ROLE_CHANGED");
            const updated = method === "POST" ? [...new Set([...saved, ...requested])] : saved.filter(id => id !== requested[0]);
            tx.set(ref, { roleIds: updated, updatedAt: Date.now() });
            return updated;
        });
        return NextResponse.json({ roleIds: next });
    } catch (error) {
        const code = error instanceof Error ? error.message : "";
        if (code === "ROLE_CHANGED") return NextResponse.json({ error: "역할 설정이 변경되었습니다. 새로고침 후 다시 시도해 주세요." }, { status: 409 });
        if (["DISCORD_GUILD_AUTH_REQUIRED", "DISCORD_GUILD_FORBIDDEN", "DISCORD_GUILD_INVALID"].includes(code)) return NextResponse.json({ error: "서버 관리 권한이 없습니다." }, { status: 403 });
        return NextResponse.json({ error: "관리 역할을 처리하지 못했습니다." }, { status: 500 });
    }
}

export const GET = (req: NextRequest, context: Context) => handle(req, context, "GET");
export const POST = (req: NextRequest, context: Context) => handle(req, context, "POST");
export const DELETE = (req: NextRequest, context: Context) => handle(req, context, "DELETE");
