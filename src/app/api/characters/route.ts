import { firestore } from "@/utiils/firebase";
import { collection, doc, getDoc, getDocs, query, runTransaction, serverTimestamp, where } from "firebase/firestore";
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
        const indexesByName = new Map<string, ReturnType<typeof doc>[]>();
        for (const name of names) {
            const indexes = await getDocs(query(collection(firestore, 'expeditionIndexs'), where('nickname', '==', name)));
            const refs = indexes.docs.map((entry) => entry.ref);
            const deterministicRef = doc(firestore, 'expeditionIndexs', encodeURIComponent(name));
            if (!refs.some((ref) => ref.path === deterministicRef.path)) refs.push(deterministicRef);
            indexesByName.set(name, refs);
        }
        const mergedRoster = await runTransaction(firestore, async (transaction) => {
            const indexSnapshots = new Map<string, Awaited<ReturnType<typeof transaction.get>>[]>();
            const parentIds = new Set<string>();
            for (const name of names) {
                const snapshots = await Promise.all(indexesByName.get(name)!.map((ref) => transaction.get(ref)));
                indexSnapshots.set(name, snapshots);
                for (const snapshot of snapshots) {
                    const expeditionId = snapshot.data()?.expeditionId;
                    if (typeof expeditionId === 'string' && expeditionId) parentIds.add(expeditionId);
                }
            }
            const parentSnapshots = await Promise.all([...parentIds].map((id) => transaction.get(doc(firestore, 'expeditions', id))));
            const validParents = parentSnapshots.filter((snapshot) => snapshot.exists());
            if (validParents.length > 1) throw new Error('EXPEDITION_CONFLICT');
            const firstNickname = [...names].sort()[0];
            const expeditionRef = validParents[0]?.ref ?? doc(firestore, 'expeditions', encodeURIComponent(firstNickname));
            const existingExpedition = validParents[0] ?? await transaction.get(expeditionRef);
            const previousMetadata = existingExpedition.data() ?? {};
            const previousRoster = Array.isArray(previousMetadata.expeditions) ? previousMetadata.expeditions : [];
            const oldNames = previousRoster.map((entry: any) => entry?.nickname).filter((value: unknown) => typeof value === 'string');
            if (existingExpedition.exists() && oldNames.length > 0 && !oldNames.some((name: string) => names.includes(name))) {
                throw new Error('EXPEDITION_CONFLICT');
            }
            const cachedChildren = new Map<string, Awaited<ReturnType<typeof transaction.get>>>();
            for (const name of names) {
                cachedChildren.set(name, await transaction.get(doc(expeditionRef, 'expeditionCharacters', encodeURIComponent(name))));
            }
            const previousByName = new Map<string, any>(previousRoster
                .filter((entry: any) => typeof entry?.nickname === 'string')
                .map((entry: any) => [entry.nickname, entry]));
            const merged = expeditions.map((entry: any) => {
                const previous = previousByName.get(entry.nickname);
                if (entry.nickname === nickname) return entry;
                const cached = cachedChildren.get(entry.nickname)?.data() as Record<string, any> | undefined;
                const cachedValue = Number(String(cached?.armory?.ArmoryProfile?.CombatPower
                    ?? cached?.profile?.combatPower ?? cached?.character?.profile?.combatPower ?? 0).replaceAll(',', ''));
                return {
                    ...entry,
                    combatPower: Number(entry.combatPower) > 0 ? entry.combatPower
                        : Number(previous?.combatPower) > 0 ? previous.combatPower
                        : Number.isFinite(cachedValue) && cachedValue > 0 ? cachedValue : 0,
                    type: previous?.type ?? entry.type
                };
            });
            if (names.length === 1 && previousRoster.length > 1) {
                for (const previous of previousRoster) {
                    if (typeof previous?.nickname === 'string' && previous.nickname !== nickname) merged.push(previous);
                }
            }
            merged.sort((a: any, b: any) => Number(b.level ?? 0) - Number(a.level ?? 0));
            const metadata: Record<string, unknown> = { ...previousMetadata, expeditions: merged };
            delete metadata.titles;
            delete metadata.attackPieces;
            delete metadata.supportorPieces;
            if (Buffer.byteLength(JSON.stringify(metadata), 'utf8') > 900 * 1024) throw new Error('EXPEDITION_TOO_LARGE');
            let writeCount = 2;
            for (const name of names) writeCount += 1 + indexSnapshots.get(name)!.filter((snapshot) =>
                snapshot.exists() && snapshot.ref.path !== doc(firestore, 'expeditionIndexs', encodeURIComponent(name)).path).length;
            if (writeCount > 450) throw new Error('EXPEDITION_TOO_LARGE');
            transaction.set(expeditionRef, metadata);
            transaction.set(doc(expeditionRef, 'expeditionCharacters', encodeURIComponent(nickname)), {
                armory, schemaVersion: 2, date: serverTimestamp()
            });
            for (const name of names) {
                const indexRef = doc(firestore, 'expeditionIndexs', encodeURIComponent(name));
                for (const snapshot of indexSnapshots.get(name)!) {
                    if (snapshot.exists() && snapshot.ref.path !== indexRef.path) transaction.delete(snapshot.ref);
                }
                transaction.set(indexRef, { expeditionId: expeditionRef.id, nickname: name });
            }
            return merged;
        });
        return NextResponse.json({ message: '데이터 저장에 성공하였습니다.', expeditions: mergedRoster });
    } catch(error) {
        if (error instanceof Error && error.message === 'EXPEDITION_CONFLICT') {
            return NextResponse.json({ error: '원정대 캐시 연결이 충돌합니다.' }, { status: 409 });
        }
        if (error instanceof Error && error.message === 'EXPEDITION_TOO_LARGE') {
            return NextResponse.json({ error: '원정대 데이터가 저장 한도를 초과합니다.' }, { status: 413 });
        }
        console.error(error);
        return NextResponse.json({ error: 'Failed load Database.' }, { status: 500 });
    }
}
