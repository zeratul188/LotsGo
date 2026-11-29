import { NextRequest, NextResponse } from "next/server";
import { adminDB } from "@/utiils/firebaseAdmin";
import { getAuthenticatedMemberSession } from "@/lib/serverSession";
import { assertDiscordGuildMember, assertDiscordGuildManager, deleteDiscordMessage, getDiscordGuildMemberName, isDiscordApiNotFound } from "@/lib/discordGuild";

type Context = { params: Promise<{ guildId: string }> };

export async function GET(req: NextRequest, context: Context) {
    try {
        const session = await getAuthenticatedMemberSession(req);
        if (!session) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
        const { guildId } = await context.params;
        await assertDiscordGuildMember(req, session, guildId);
        const canManageGuild = await assertDiscordGuildManager(req, session, guildId).then(() => true).catch(() => false);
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

export async function DELETE(req: NextRequest, context: Context) {
    const origin = req.headers.get("origin");
    if (origin && origin !== req.nextUrl.origin) return NextResponse.json({ error: "잘못된 요청입니다." }, { status: 403 });
    try {
        const session = await getAuthenticatedMemberSession(req);
        if (!session) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
        const { guildId } = await context.params;
        await assertDiscordGuildManager(req, session, guildId);
        const snapshot = await adminDB.collection("discordParties").where("guildId", "==", guildId).get();
        let deleted = 0;
        let failed = 0;
        for (const doc of snapshot.docs) {
            try {
                const location = await adminDB.runTransaction(async tx => {
                    const current = await tx.get(doc.ref);
                    const data = current.data();
                    if (!data || data.guildId !== guildId) return null;
                    tx.update(doc.ref, { status: "deleting" });
                    return { channelId: data.channelId, messageId: data.messageId };
                });
                if (!location) continue;
                if (typeof location.channelId === "string" && typeof location.messageId === "string" && location.channelId && location.messageId) {
                    try { await deleteDiscordMessage(location.channelId, location.messageId); }
                    catch (error) { if (!isDiscordApiNotFound(error)) throw error; }
                }
                await adminDB.runTransaction(async tx => {
                    const current = await tx.get(doc.ref);
                    const data = current.data();
                    if (!data || data.guildId !== guildId || data.channelId !== location.channelId || data.messageId !== location.messageId) throw new Error("PARTY_CHANGED");
                    tx.delete(doc.ref);
                });
                deleted += 1;
            } catch { failed += 1; }
        }
        return NextResponse.json({ deleted, failed });
    } catch (error) {
        const code = error instanceof Error ? error.message : "";
        if (["DISCORD_GUILD_AUTH_REQUIRED", "DISCORD_GUILD_FORBIDDEN", "DISCORD_GUILD_INVALID"].includes(code)) return NextResponse.json({ error: "서버 관리 권한이 없습니다." }, { status: 403 });
        return NextResponse.json({ error: "파티를 일괄 삭제하지 못했습니다." }, { status: 500 });
    }
}
