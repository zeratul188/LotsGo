import { NextRequest, NextResponse } from "next/server";
import { adminDB } from "@/utiils/firebaseAdmin";
import { getAuthenticatedMemberSession } from "@/lib/serverSession";
import { assertDiscordGuildMember, assertDiscordGuildManager, deleteDiscordMessage, isDiscordApiNotFound, sendDiscordMessage } from "@/lib/discordGuild";
import { buildDiscordPartyMessage } from "@/lib/discordPartyMessage";

type Context = { params: Promise<{ guildId: string, partyId: string }> };

export async function POST(req: NextRequest, context: Context) {
    let reservation: { guildId: string, id: string } | null = null;
    try {
        const origin = req.headers.get("origin");
        if (origin && origin !== req.nextUrl.origin) return NextResponse.json({ error: "잘못된 요청입니다." }, { status: 403 });
        const session = await getAuthenticatedMemberSession(req);
        if (!session) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
        const { guildId, partyId } = await context.params;
        await assertDiscordGuildMember(req, session, guildId);
        const canManageGuild = await assertDiscordGuildManager(req, session, guildId).then(() => true).catch(() => false);
        const discordUserId = typeof session.memberData.discord?.userId === "string" ? session.memberData.discord.userId : "";
        const ref = adminDB.collection("discordParties").doc(partyId);
        const snapshot = await ref.get();
        const party = snapshot.data();
        if (!snapshot.exists || party?.guildId !== guildId) return NextResponse.json({ error: "파티를 찾을 수 없습니다." }, { status: 404 });
        if (!canManageGuild && (!discordUserId || party.ownerId !== discordUserId)) return NextResponse.json({ error: "서버 관리자 또는 파티장만 메시지를 갱신할 수 있습니다." }, { status: 403 });
        if (party.status !== "active" || typeof party.channelId !== "string" || typeof party.messageId !== "string") return NextResponse.json({ error: "갱신할 수 없는 파티입니다." }, { status: 409 });
        const cooldownRef = adminDB.collection("discordPartyMessageRefreshCooldowns").doc(guildId);
        const requestId = crypto.randomUUID();
        await adminDB.runTransaction(async tx => {
            const current = await tx.get(cooldownRef);
            if (Number(current.data()?.until ?? 0) > Date.now()) throw new Error("REFRESH_COOLDOWN");
            tx.set(cooldownRef, { until: Date.now() + 15_000, requestId });
        });
        reservation = { guildId, id: requestId };
        const message = await sendDiscordMessage<{ id: string }>(party.channelId, buildDiscordPartyMessage(partyId, party));
        try {
            await adminDB.runTransaction(async tx => {
                const latest = await tx.get(ref);
                const data = latest.data();
                if (!latest.exists || data?.guildId !== guildId || (!canManageGuild && data.ownerId !== discordUserId) || data.status !== "active" || data.channelId !== party.channelId || data.messageId !== party.messageId) throw new Error("PARTY_CHANGED");
                tx.update(ref, { messageId: message.id });
            });
        } catch (error) {
            await deleteDiscordMessage(party.channelId, message.id).catch(() => undefined);
            throw error;
        }
        let oldMessageRemovalFailed = false;
        try { await deleteDiscordMessage(party.channelId, party.messageId); }
        catch (error) {
            if (!isDiscordApiNotFound(error)) {
                oldMessageRemovalFailed = true;
                console.error("Failed to remove old Discord party message", { code: error instanceof Error ? error.message : "UNKNOWN" });
            }
        }
        return NextResponse.json({ messageId: message.id, oldMessageRemovalFailed });
    } catch (error) {
        const code = error instanceof Error ? error.message : "";
        if (reservation) {
            const cooldownRef = adminDB.collection("discordPartyMessageRefreshCooldowns").doc(reservation.guildId);
            await adminDB.runTransaction(async tx => {
                const current = await tx.get(cooldownRef);
                if (current.data()?.requestId === reservation!.id) tx.delete(cooldownRef);
            }).catch(() => undefined);
        }
        if (code === "REFRESH_COOLDOWN") return NextResponse.json({ error: "다른 파티의 메시지를 갱신한 뒤 15초가 지나야 다시 갱신할 수 있습니다.", code }, { status: 429 });
        if (code === "PARTY_CHANGED") return NextResponse.json({ error: "파티 메시지가 변경되었습니다. 다시 시도해 주세요." }, { status: 409 });
        if (code === "DISCORD_GUILD_AUTH_REQUIRED" || code === "DISCORD_GUILD_FORBIDDEN" || code === "DISCORD_GUILD_INVALID") return NextResponse.json({ error: "서버 관리 권한이 없습니다." }, { status: 403 });
        if (code === "DISCORD_API_ERROR_403") return NextResponse.json({ error: "로츠고봇에 모집 채널의 메시지 조회·전송 권한이 없습니다." }, { status: 403 });
        if (code === "DISCORD_API_ERROR_404") return NextResponse.json({ error: "기존 모집 메시지를 찾을 수 없습니다. 봇에서 메시지를 다시 게시해 주세요." }, { status: 404 });
        if (code === "DISCORD_API_ERROR_400") return NextResponse.json({ error: "Discord가 모집 메시지 형식을 허용하지 않았습니다." }, { status: 409 });
        console.error("Failed to repost Discord party message", { code });
        return NextResponse.json({ error: "모집 메시지를 다시 게시하지 못했습니다." }, { status: 500 });
    }
}

export async function DELETE(req: NextRequest, context: Context) {
    try {
        const origin = req.headers.get("origin");
        if (origin && origin !== req.nextUrl.origin) return NextResponse.json({ error: "잘못된 요청입니다." }, { status: 403 });
        const session = await getAuthenticatedMemberSession(req);
        if (!session) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
        const { guildId, partyId } = await context.params;
        await assertDiscordGuildMember(req, session, guildId);
        const canManageGuild = await assertDiscordGuildManager(req, session, guildId).then(() => true).catch(() => false);
        const discordUserId = typeof session.memberData.discord?.userId === "string" ? session.memberData.discord.userId : "";
        const ref = adminDB.collection("discordParties").doc(partyId);
        const party = await adminDB.runTransaction(async tx => {
            const snapshot = await tx.get(ref);
            if (!snapshot.exists || snapshot.data()?.guildId !== guildId) throw new Error("PARTY_NOT_FOUND");
            const data = snapshot.data()!;
            if (!canManageGuild && (!discordUserId || data.ownerId !== discordUserId)) throw new Error("PARTY_FORBIDDEN");
            if (data.status !== "deleting") tx.update(ref, { status: "deleting" });
            return { channelId: data.channelId, messageId: data.messageId };
        });
        if (typeof party.channelId === "string" && typeof party.messageId === "string" && party.channelId && party.messageId) {
            try { await deleteDiscordMessage(party.channelId, party.messageId); }
            catch (error) { if (!isDiscordApiNotFound(error)) throw error; }
        }
        await adminDB.runTransaction(async tx => {
            const latest = await tx.get(ref);
            if (!latest.exists) return;
            const data = latest.data()!;
            if (data.guildId !== guildId || (!canManageGuild && data.ownerId !== discordUserId) || data.channelId !== party.channelId || data.messageId !== party.messageId) throw new Error("PARTY_CHANGED");
            tx.delete(ref);
        });
        return NextResponse.json({ deleted: true });
    } catch (error) {
        const code = error instanceof Error ? error.message : "";
        if (code === "PARTY_NOT_FOUND") return NextResponse.json({ error: "파티를 찾을 수 없습니다." }, { status: 404 });
        if (code === "PARTY_FORBIDDEN") return NextResponse.json({ error: "서버 관리자 또는 파티장만 삭제할 수 있습니다." }, { status: 403 });
        if (code === "PARTY_CHANGED") return NextResponse.json({ error: "모집 메시지 위치가 변경되었습니다. 다시 삭제해 주세요." }, { status: 409 });
        if (code === "DISCORD_GUILD_AUTH_REQUIRED" || code === "DISCORD_GUILD_FORBIDDEN" || code === "DISCORD_GUILD_INVALID") return NextResponse.json({ error: "서버 관리 권한이 없습니다." }, { status: 403 });
        console.error("Failed to delete Discord party", { code });
        return NextResponse.json({ error: "파티 또는 Discord 메시지를 삭제하지 못했습니다. 다시 시도해 주세요." }, { status: 500 });
    }
}
