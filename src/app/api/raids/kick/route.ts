import { NextRequest, NextResponse } from "next/server";
import { adminDB } from "@/utiils/firebaseAdmin";
import { getAuthenticatedMemberSession } from "@/lib/serverSession";
import { Party } from "@/app/raids/model/types";

export async function POST(req: NextRequest) {
    const session = await getAuthenticatedMemberSession(req);
    if (!session) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
    const { raidId, partyId, userId } = await req.json();
    if (![raidId, partyId, userId].every(value => typeof value === "string" && value.length > 0)) return NextResponse.json({ error: "참가자를 선택해 주세요." }, { status: 400 });
    try {
        const raidRef = adminDB.collection("raids").doc(raidId);
        const partys = await adminDB.runTransaction(async tx => {
            const snapshot = await tx.get(raidRef);
            if (!snapshot.exists) throw new Error("RAID_NOT_FOUND");
            const partys: Party[] = snapshot.data()?.party ?? [];
            const party = partys.find(item => item.id === partyId);
            if (!party) throw new Error("PARTY_NOT_FOUND");
            if (!party.teams.some(member => member.userId === session.userId && member.isManager)) throw new Error("NOT_MANAGER");
            const target = party.teams.find(member => member.userId === userId);
            if (!target || target.isManager) throw new Error("INVALID_TARGET");
            const next = partys.map(item => item.id === partyId ? { ...item, teams: item.teams.filter(member => member.userId !== userId) } : item);
            tx.update(raidRef, { party: next });
            return next;
        });
        return NextResponse.json({ partys });
    } catch (error) {
        return NextResponse.json({ error: error instanceof Error ? error.message : "KICK_FAILED" }, { status: 403 });
    }
}
