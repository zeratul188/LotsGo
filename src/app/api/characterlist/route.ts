import { firestore } from "@/utiils/firebase";
import { collection, doc, getDoc, getDocs, query, where } from "firebase/firestore";
import { NextRequest, NextResponse } from "next/server";

export async function GET(req: NextRequest) {
    const { searchParams } = new URL(req.url);
    const characterName = searchParams.get("characterName");

    if (!characterName) {
        return NextResponse.json({ error: "characterName is required." }, { status: 400 });
    }

    try {
        const indexQuery = query(
            collection(firestore, "expeditionIndexs"),
            where("nickname", "==", characterName)
        );
        const indexSnapshot = await getDocs(indexQuery);
        if (indexSnapshot.empty) {
            return NextResponse.json({ error: "Character not found." }, { status: 404 });
        }

        let expeditionRef = null;
        let expeditionSnapshot = null;
        for (const indexDoc of indexSnapshot.docs) {
            const expeditionId = indexDoc.data().expeditionId;
            if (typeof expeditionId !== "string" || !expeditionId) continue;
            const candidateRef = doc(firestore, "expeditions", expeditionId);
            const candidate = await getDoc(candidateRef);
            if (!candidate.exists()) continue;
            const roster = candidate.data().expeditions;
            if (!Array.isArray(roster) || !roster.some((item) => item?.nickname === characterName)) continue;
            expeditionRef = candidateRef;
            expeditionSnapshot = candidate;
            break;
        }
        if (!expeditionRef || !expeditionSnapshot) {
            return NextResponse.json({ error: "Expedition not found." }, { status: 404 });
        }

        const roster = new Set((expeditionSnapshot.data().expeditions as { nickname?: string }[]).map((item) => item?.nickname));
        const expeditionCharactersSnapshot = await getDocs(collection(expeditionRef, "expeditionCharacters"));
        const expeditionCharacters = expeditionCharactersSnapshot.docs.filter((snapshot) => {
            const data = snapshot.data();
            return roster.has(data.armory?.ArmoryProfile?.CharacterName ?? data.nickname ?? decodeURIComponent(snapshot.id));
        }).map((snapshot) => ({
            id: snapshot.id,
            ...snapshot.data()
        }));

        return NextResponse.json({ expeditionCharacters });
    } catch (error) {
        console.error(error);
        return NextResponse.json({ error: "Failed load Database." }, { status: 500 });
    }
}
