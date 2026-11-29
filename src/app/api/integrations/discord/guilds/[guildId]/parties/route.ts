import { NextRequest, NextResponse } from "next/server";
import { adminDB } from "@/utiils/firebaseAdmin";
import { getAuthenticatedMemberSession } from "@/lib/serverSession";
import { assertDiscordGuildMember, canManageDiscordGuild, getDiscordGuildMemberName } from "@/lib/discordGuild";

type Context = { params: Promise<{ guildId: string }> };

export async function GET(req: NextRequest, context: Context) {
    try {
        const session = await getAuthenticatedMemberSession(req);
        if (!session) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
        const { guildId } = await context.params;
        const guild = await assertDiscordGuildMember(req, session, guildId);
        const canManageGuild = canManageDiscordGuild(guild);
        const discordUserId = typeof session.memberData.discord?.userId === "string" ? session.memberData.discord.userId : "";
        const snapshot = await adminDB.collection("discordParties").where("guildId", "==", guildId).get();
        const documents: Array<Record<string, unknown> & { id: string }> = snapshot.docs.map(doc => ({ ...doc.data(), id: doc.id }));
        const owners = [...new Set(documents.map(party => String(party.ownerId ?? "")).filter(Boolean))];
        const ownerNames = new Map(await Promise.all(owners.map(async id => [id, await getDiscordGuildMemberName(guildId, id)] as const)));
        const parties = documents.map(party => ({
            id: party.id,
            title: typeof party.title === "string" ? party.title : "",
            bossNames: Array.isArray(party.bossNames) && party.bossNames.length ? party.bossNames.filter((name: unknown): name is string => typeof name === "string") : [party.bossName].filter((name): name is string => typeof name === "string"),
            dateText: typeof party.dateText === "string" ? party.dateText : "",
            maxParticipants: typeof party.maxParticipants === "number" ? party.maxParticipants : 0,
            participants: Array.isArray(party.participants) ? party.participants : [],
            ownerDisplay: ownerNames.get(String(party.ownerId ?? "")) ?? `${party.ownerTag ?? "알 수 없음"} (@${party.ownerId ?? "알 수 없음"})`,
            canManage: canManageGuild || (!!discordUserId && party.ownerId === discordUserId),
            status: party.status === "deleting" ? "deleting" : "active",
            createdAt: typeof party.createdAt === "number" ? party.createdAt : 0
        })).sort((a, b) => b.createdAt - a.createdAt);
        return NextResponse.json({ parties });
    } catch (error) {
        const code = error instanceof Error ? error.message : "";
        if (code === "DISCORD_GUILD_AUTH_REQUIRED" || code === "DISCORD_GUILD_FORBIDDEN" || code === "DISCORD_GUILD_INVALID") return NextResponse.json({ error: "서버 관리 권한이 없습니다." }, { status: 403 });
        console.error("Failed to load Discord parties", { code });
        return NextResponse.json({ error: "파티 목록을 불러오지 못했습니다." }, { status: 500 });
    }
}
