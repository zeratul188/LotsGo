import { NextRequest, NextResponse } from "next/server";
import { assertDiscordGuildMember, assertDiscordGuildManager, getDiscordGuildMembers } from "@/lib/discordGuild";
import { readMemberNotes } from "@/lib/discordMemberNotes";
import { getAuthenticatedMemberSession } from "@/lib/serverSession";

type Context = { params: Promise<{ guildId: string }> };

export async function GET(req: NextRequest, context: Context) {
    try {
        const session = await getAuthenticatedMemberSession(req);
        if (!session) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
        const { guildId } = await context.params;
        await assertDiscordGuildMember(req, session, guildId);
        if (req.nextUrl.searchParams.get("permission") === "1") {
            const canManage = await assertDiscordGuildManager(req, session, guildId).then(() => true).catch(() => false);
            return NextResponse.json({ canManage }, { headers: { "Cache-Control": "private, no-store" } });
        }
        const data = await getDiscordGuildMembers(guildId);
        const canManage = await assertDiscordGuildManager(req, session, guildId).then(() => true).catch(() => false);
        const notes = canManage ? await readMemberNotes(guildId) : [];
        const ids = new Set(data.members.map(member => member.id));
        return NextResponse.json({ ...data, canManage, ...(canManage ? { notes: notes.filter(note => ids.has(note.id)), departedNotes: notes.filter(note => !ids.has(note.id)) } : {}) }, { headers: { "Cache-Control": "private, no-store" } });
    } catch (error) {
        const code = error instanceof Error ? error.message : "";
        if (code === "DISCORD_GUILD_AUTH_REQUIRED" || code === "DISCORD_GUILD_FORBIDDEN" || code === "DISCORD_GUILD_INVALID") return NextResponse.json({ error: "서버 이용 권한이 없습니다." }, { status: 403 });
        if (code === "DISCORD_API_ERROR_403") return NextResponse.json({ error: "봇의 서버 구성원 조회 권한을 확인해 주세요." }, { status: 403 });
        if (code === "DISCORD_API_ERROR_404") return NextResponse.json({ error: "로츠고봇이 이 서버에 설치되어 있지 않습니다." }, { status: 404 });
        console.error("Failed to load Discord guild members", { code });
        return NextResponse.json({ error: "서버 구성원을 불러오지 못했습니다." }, { status: 500 });
    }
}
