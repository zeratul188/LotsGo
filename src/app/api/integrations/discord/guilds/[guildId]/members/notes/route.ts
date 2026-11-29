import { NextRequest, NextResponse } from "next/server";
import { assertDiscordGuildAdministrator, getDiscordGuildMembers } from "@/lib/discordGuild";
import { memberNotes, readMemberNotes } from "@/lib/discordMemberNotes";
import { getAuthenticatedMemberSession } from "@/lib/serverSession";

type Context = { params: Promise<{ guildId: string }> };

async function handle(req: NextRequest, context: Context, cleanup: boolean) {
    try {
        const session = await getAuthenticatedMemberSession(req);
        if (!session) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
        const { guildId } = await context.params;
        await assertDiscordGuildAdministrator(req, session, guildId);
        const data = await getDiscordGuildMembers(guildId);
        if (cleanup) {
            const ids = new Set(data.members.map(member => member.id));
            const departed = (await readMemberNotes(guildId)).filter(note => !ids.has(note.id));
            for (const note of departed) await memberNotes(guildId).doc(note.id).delete();
            return NextResponse.json({ deletedIds: departed.map(note => note.id) });
        }
        const body = await req.json().catch(() => null);
        if (!body || typeof body.userId !== "string" || !/^\d{17,20}$/.test(body.userId) || typeof body.text !== "string" || body.text.length > 120) return NextResponse.json({ error: "메모는 최대 120자까지 입력할 수 있습니다." }, { status: 400 });
        const member = data.members.find(member => member.id === body.userId);
        if (!member) return NextResponse.json({ error: "현재 서버에 있는 이용자만 수정할 수 있습니다." }, { status: 404 });
        const text = body.text.trim();
        const ref = memberNotes(guildId).doc(member.id);
        if (text) await ref.set({ text, name: member.name, username: member.username, updatedAt: Date.now() });
        else await ref.delete();
        return NextResponse.json({ note: { id: member.id, text, name: member.name, username: member.username } });
    } catch (error) {
        const code = error instanceof Error ? error.message : "";
        if (["DISCORD_GUILD_AUTH_REQUIRED", "DISCORD_GUILD_FORBIDDEN", "DISCORD_GUILD_INVALID"].includes(code)) return NextResponse.json({ error: "서버 관리자만 메모를 관리할 수 있습니다." }, { status: 403 });
        return NextResponse.json({ error: "메모를 처리하지 못했습니다. 다시 시도해 주세요." }, { status: 500 });
    }
}

export const PUT = (req: NextRequest, context: Context) => handle(req, context, false);
export const DELETE = (req: NextRequest, context: Context) => handle(req, context, true);
