import { firestore } from "@/utiils/firebase";
import { collection, doc, getDoc, getDocs, query, serverTimestamp, where, writeBatch } from "firebase/firestore";
import { NextRequest, NextResponse } from "next/server";

function normalizeCharacter(character: any) {
    if (!character?.equipment?.orb) return character;

    const score = typeof character.equipment.orb.score === "number" ? character.equipment.orb.score : 0;
    return {
        ...character,
        equipment: {
            ...character.equipment,
            orb: {
                ...character.equipment.orb,
                score
            }
        }
    };
}

export async function GET(req: NextRequest) {
    const { searchParams } = new URL(req.url);
    const nickname = searchParams.get('nickname');
    if (!nickname?.trim()) return NextResponse.json({ error: 'nickname is required.' }, { status: 400 });
    const encodeNickname = encodeURIComponent(nickname || '');

    try {
        const indexQuery = query(
            collection(firestore, 'expeditionIndexs'),
            where('nickname', '==', nickname),
        );
        const indexSnapshot = await getDocs(indexQuery);
        if (indexSnapshot.empty) throw new Error("CHAARACTER_NOT_FOUND");
        let expeditionSnapshot = null;
        let characterDoc = null;
        for (const indexDoc of indexSnapshot.docs) {
            const expeditionId = indexDoc.data().expeditionId;
            if (typeof expeditionId !== 'string' || !expeditionId) continue;
            const candidate = doc(firestore, 'expeditions', expeditionId);
            const parent = await getDoc(candidate);
            if (!parent.exists()) continue;
            const roster = parent.data().expeditions;
            if (Array.isArray(roster) && !roster.some((entry: any) => entry?.nickname === nickname)) continue;
            const child = await getDoc(doc(candidate, 'expeditionCharacters', encodeNickname));
            if (!child.exists()) continue;
            expeditionSnapshot = parent;
            characterDoc = child;
            break;
        }
        if (!expeditionSnapshot || !characterDoc) throw new Error("CHAARACTER_NOT_FOUND");
        const expeditionData = expeditionSnapshot.data();
        const { date, armory, schemaVersion, ...character } = characterDoc.data();
        const normalizedCharacter = normalizeCharacter(character);

        return NextResponse.json({ 
            date,
            armory: armory ?? null,
            schemaVersion: schemaVersion ?? 1,
            ...(Object.keys(normalizedCharacter).length > 0 ? { character: normalizedCharacter } : {}),
            titles: expeditionData.titles ?? [], 
            expeditions: expeditionData.expeditions ?? [],
            attackPieces: expeditionData.attackPieces ?? [],
            supportorPieces: expeditionData.supportorPieces ?? []
        });
    } catch(e: any) {
        if (e.message === "CHAARACTER_NOT_FOUND") {
            return NextResponse.json({ error: '캐릭터를 찾을 수 없습니다.' }, { status: 404 });
        }
        console.log(e);
        return NextResponse.json({ error: 'Failed load Database.' }, { status: 500 });
    }
}

export async function POST(req: NextRequest) {
    try {
        const body = await req.json();
        const nickname = typeof body.nickname === 'string' ? body.nickname.trim() : '';
        const armory = body.armory;
        const expeditions = body.expeditions;
        if (!nickname || !armory || typeof armory !== 'object' || Array.isArray(armory)
            || armory.ArmoryProfile?.CharacterName !== nickname
            || !armory.ArkGrid || typeof armory.ArkGrid !== 'object'
            || !Array.isArray(armory.ArkGrid.Slots) || !Array.isArray(armory.ArkGrid.Effects)
            || !Array.isArray(expeditions) || expeditions.length === 0
            || expeditions.some((entry: any) => typeof entry?.nickname !== 'string' || !entry.nickname.trim())
            || !expeditions.some((entry: any) => entry.nickname === nickname)) {
            return NextResponse.json({ error: '올바르지 않은 캐릭터 데이터입니다.' }, { status: 400 });
        }
        const encodedSize = Buffer.byteLength(JSON.stringify({ armory, date: '', schemaVersion: 2 }), 'utf8');
        if (encodedSize > 900 * 1024) {
            return NextResponse.json({ error: '캐릭터 데이터가 저장 한도를 초과합니다.' }, { status: 413 });
        }
        const names = [...new Set<string>(expeditions.map((entry: any) => entry.nickname))];
        const indexesByName = new Map<string, Awaited<ReturnType<typeof getDocs>>>();
        const existingParents = new Map<string, ReturnType<typeof doc>>();
        for (const name of names) {
            const indexes = await getDocs(query(collection(firestore, 'expeditionIndexs'), where('nickname', '==', name)));
            indexesByName.set(name, indexes);
            for (const indexDoc of indexes.docs) {
                const expeditionId = indexDoc.data().expeditionId;
                if (typeof expeditionId !== 'string' || !expeditionId || existingParents.has(expeditionId)) continue;
                const candidate = doc(firestore, 'expeditions', expeditionId);
                if ((await getDoc(candidate)).exists()) existingParents.set(expeditionId, candidate);
            }
        }
        if (existingParents.size > 1) {
            return NextResponse.json({ error: '서로 다른 원정대 캐시가 연결되어 있습니다.' }, { status: 409 });
        }
        let expeditionRef = existingParents.values().next().value ?? null;
        if (!expeditionRef) {
            const firstNickname = [...names].sort()[0];
            expeditionRef = doc(firestore, 'expeditions', encodeURIComponent(firstNickname));
        }
        const existingExpedition = await getDoc(expeditionRef);
        const previousMetadata = existingExpedition.data() ?? {};
        const oldNames = Array.isArray(previousMetadata.expeditions)
            ? previousMetadata.expeditions.map((entry: any) => entry?.nickname).filter((value: unknown) => typeof value === 'string')
            : [];
        if (existingExpedition.exists() && oldNames.length > 0 && !oldNames.some((name: string) => names.includes(name))) {
            return NextResponse.json({ error: '원정대 캐시 연결이 충돌합니다.' }, { status: 409 });
        }
        const metadata = {
            ...previousMetadata,
            expeditions: names.length === 1 && oldNames.length > 1 ? previousMetadata.expeditions : expeditions,
            titles: Array.isArray(body.titles) ? body.titles : (previousMetadata.titles ?? []),
            attackPieces: Array.isArray(body.attackPieces) ? body.attackPieces : (previousMetadata.attackPieces ?? []),
            supportorPieces: Array.isArray(body.supportorPieces) ? body.supportorPieces : (previousMetadata.supportorPieces ?? [])
        };
        if (Buffer.byteLength(JSON.stringify(metadata), 'utf8') > 900 * 1024) {
            return NextResponse.json({ error: '원정대 데이터가 저장 한도를 초과합니다.' }, { status: 413 });
        }
        const batch = writeBatch(firestore);
        batch.set(expeditionRef, metadata);
        const characterRef = doc(expeditionRef, 'expeditionCharacters', encodeURIComponent(nickname));
        batch.set(characterRef, {
            armory,
            schemaVersion: 2,
            date: serverTimestamp()
        });
        const expeditionId = expeditionRef.id;
        let writeCount = 2;
        for (const name of names) {
            const matches = indexesByName.get(name)!;
            const indexRef = doc(firestore, 'expeditionIndexs', encodeURIComponent(name));
            for (const match of matches.docs) if (match.ref.path !== indexRef.path) {
                batch.delete(match.ref);
                writeCount++;
            }
            batch.set(indexRef, { expeditionId, nickname: name });
            writeCount++;
        }
        if (writeCount > 450) return NextResponse.json({ error: '원정대 인덱스가 너무 많습니다.' }, { status: 413 });
        await batch.commit();

        return NextResponse.json({ message: '데이터 저장에 성공하였습니다.' });
    } catch(error) {
        console.error(error);
        return NextResponse.json({ error: 'Failed load Database.' }, { status: 500 });
    }
}
