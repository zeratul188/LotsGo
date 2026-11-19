import { NextRequest, NextResponse } from "next/server";
import { adminDB } from "@/utiils/firebaseAdmin";
import { getAuthenticatedMemberSession } from "@/lib/serverSession";
import { assertDiscordGuildAdministrator, getManageableDiscordGuilds } from "@/lib/discordGuild";
import { Party } from "@/app/raids/model/types";

function value(input: unknown): string { return typeof input === "string" ? input.trim() : ""; }
const links = adminDB.collection("raidDiscordGuildLinks");

export async function GET(req: NextRequest) {
    const session = await getAuthenticatedMemberSession(req);
    if (!session) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
    const raidId = req.nextUrl.searchParams.get("raidId") ?? "";
    const raid = await adminDB.collection("raids").doc(raidId).get();
    if (!raid.exists || raid.data()?.managerId !== session.userId) return NextResponse.json({ error: "파티장만 조회할 수 있습니다." }, { status: 403 });
    const link = await links.doc(raidId).get();
    try {
        const { guilds } = await getManageableDiscordGuilds(req, session);
        return NextResponse.json({ linkedGuildId: value(link.data()?.guildId), linkedGuildName: value(link.data()?.guildName), guilds });
    } catch (error) {
        const code = error instanceof Error ? error.message : "DISCORD_ERROR";
        const status = code === "DISCORD_GUILD_AUTH_REQUIRED" ? 403 : code === "DISCORD_BOT_TOKEN_MISSING" ? 503 : 502;
        return NextResponse.json({ linkedGuildId: value(link.data()?.guildId), linkedGuildName: value(link.data()?.guildName), error: code }, { status });
    }
}

export async function POST(req: NextRequest) {
    const session = await getAuthenticatedMemberSession(req);
    if (!session) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
    const body = await req.json();
    const raidId = value(body.raidId);
    const guildId = value(body.guildId);
    if (!raidId || !/^\d+$/.test(guildId)) return NextResponse.json({ error: "파티와 서버를 선택해 주세요." }, { status: 400 });
    try {
        const guild = await assertDiscordGuildAdministrator(req, session, guildId);
        const guilds = await getManageableDiscordGuilds(req, session);
        if (!guilds.guilds.some(item => item.id === guildId && item.botInstalled)) return NextResponse.json({ error: "로츠고 봇을 먼저 설치해 주세요." }, { status: 409 });
        const raidRef = adminDB.collection("raids").doc(raidId);
        const linkRef = links.doc(raidId);
        const guildRef = adminDB.collection("raidDiscordGuildOwners").doc(guildId);
        await adminDB.runTransaction(async tx => {
            const [raid, oldLink, owner] = await Promise.all([tx.get(raidRef), tx.get(linkRef), tx.get(guildRef)]);
            if (!raid.exists || raid.data()?.managerId !== session.userId) throw new Error("NOT_MANAGER");
            if (oldLink.exists) throw new Error("ALREADY_LINKED");
            if (owner.exists) throw new Error("GUILD_IN_USE");
            tx.create(linkRef, { raidId, guildId, guildName: guild.name, linkedBy: session.userId, linkedAt: new Date() });
            tx.create(guildRef, { raidId });
            tx.update(raidRef, { discordGuildId: guildId });
        });
        return NextResponse.json({ guildId, guildName: guild.name });
    } catch (error) {
        const code = error instanceof Error ? error.message : "LINK_FAILED";
        return NextResponse.json({ error: code }, { status: code === "GUILD_IN_USE" || code === "ALREADY_LINKED" ? 409 : 403 });
    }
}

export async function DELETE(req: NextRequest) {
    const session = await getAuthenticatedMemberSession(req);
    if (!session) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
    const raidId = value((await req.json()).raidId);
    if (!raidId) return NextResponse.json({ error: "파티를 선택해 주세요." }, { status: 400 });
    const raidRef = adminDB.collection("raids").doc(raidId);
    const linkRef = links.doc(raidId);
    try {
        await adminDB.runTransaction(async tx => {
            const [raid, link] = await Promise.all([tx.get(raidRef), tx.get(linkRef)]);
            if (!raid.exists || raid.data()?.managerId !== session.userId) throw new Error("NOT_MANAGER");
            if (!link.exists) throw new Error("NOT_LINKED");
            const guildId = value(link.data()?.guildId);
            const ownerRef = adminDB.collection("raidDiscordGuildOwners").doc(guildId);
            const owner = await tx.get(ownerRef);
            const party: Party[] = raid.data()?.party ?? [];
            tx.update(raidRef, { discordGuildId: null, party: party.map(item => ({ ...item, teams: item.teams.filter(member => member.source !== "discord") })) });
            tx.delete(linkRef);
            if (owner.data()?.raidId === raidId) tx.delete(ownerRef);
        });
        return NextResponse.json({ message: "디스코드 연동을 해제하고 참가 기록을 정리했습니다." });
    } catch (error) {
        return NextResponse.json({ error: error instanceof Error ? error.message : "UNLINK_FAILED" }, { status: 403 });
    }
}
