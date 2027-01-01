import { firestore } from "@/utiils/firebase";
import { collection, doc, getDoc, getDocs, query, runTransaction, serverTimestamp, where } from "firebase/firestore";
import { NextRequest, NextResponse } from "next/server";
import lostarkData from "../lostark/data.json";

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
        if (!body || typeof body !== 'object' || Array.isArray(body)) {
            return NextResponse.json({ error: '올바르지 않은 캐릭터 데이터입니다.' }, { status: 400 });
        }
        const nickname = typeof body.nickname === 'string' ? body.nickname.trim() : '';
        const armory = body.armory;
        const expeditions = body.expeditions;
        const personalKey = typeof body.key === 'string' ? body.key.trim() : body.key;
        if ((personalKey !== undefined && (typeof personalKey !== 'string' || !personalKey.trim()))
            || !nickname || !armory || typeof armory !== 'object' || Array.isArray(armory)
            || armory.ArmoryProfile?.CharacterName !== nickname
            || !armory.ArkGrid || typeof armory.ArkGrid !== 'object'
            || !Array.isArray(armory.ArkGrid.Slots) || !Array.isArray(armory.ArkGrid.Effects)
            || !Array.isArray(expeditions) || expeditions.length === 0
            || expeditions.some((entry: any) => typeof entry?.nickname !== 'string' || !entry.nickname.trim())
            || new Set(expeditions.map((entry: any) => entry.nickname)).size !== expeditions.length
            || !expeditions.some((entry: any) => entry.nickname === nickname)) {
            return NextResponse.json({ error: '올바르지 않은 캐릭터 데이터입니다.' }, { status: 400 });
        }
        const encodedSize = Buffer.byteLength(JSON.stringify({ armory, date: '', schemaVersion: 2 }), 'utf8');
        if (encodedSize > 900 * 1024) {
            return NextResponse.json({ error: '캐릭터 데이터가 저장 한도를 초과합니다.' }, { status: 413 });
        }
        const names: string[] = expeditions.map((entry: any) => entry.nickname);
        type IndexEntry = { ref: ReturnType<typeof doc>, expeditionId: string | null };
        const indexEntriesByName = new Map<string, IndexEntry[]>();
        const loadIndexEntries = async (name: string) => {
            const cached = indexEntriesByName.get(name);
            if (cached) return cached;
            const indexes = await getDocs(query(collection(firestore, 'expeditionIndexs'), where('nickname', '==', name)));
            const entries = indexes.docs.map((entry) => ({
                ref: entry.ref,
                expeditionId: typeof entry.data().expeditionId === 'string' ? entry.data().expeditionId as string : null
            }));
            indexEntriesByName.set(name, entries);
            return entries;
        };

        // 기존 캐릭터는 본인 인덱스만 확인하고, 신규 캐릭터일 때만 형제 인덱스로 기존 원정대를 찾습니다.
        const parentCache = new Map<string, { ref: ReturnType<typeof doc>, roster: any[] } | null>();
        let selectedParent: ReturnType<typeof doc> | null = null;
        let selectedRoster: any[] = [];
        for (const name of [nickname, ...names.filter((name) => name !== nickname)]) {
            const indexes = await loadIndexEntries(name);
            for (const index of indexes) {
                if (!index.expeditionId) continue;
                let parent = parentCache.get(index.expeditionId);
                if (parent === undefined) {
                    const snapshot = await getDoc(doc(firestore, 'expeditions', index.expeditionId));
                    const data = snapshot.data() as { expeditions?: any[] } | undefined;
                    parent = snapshot.exists() ? { ref: snapshot.ref, roster: Array.isArray(data?.expeditions) ? data.expeditions : [] } : null;
                    parentCache.set(index.expeditionId, parent);
                }
                if (!parent || !parent.roster.some((entry: any) => entry?.nickname === name)) continue;
                if (selectedParent && selectedParent.path !== parent.ref.path) throw new Error('EXPEDITION_CONFLICT');
                selectedParent = parent.ref;
                selectedRoster = parent.roster;
            }
            if (selectedParent) break;
        }
        const expeditionRef = selectedParent ?? doc(firestore, 'expeditions', encodeURIComponent([...names].sort()[0]));
        if (!selectedParent) {
            const fallbackParent = await getDoc(expeditionRef);
            const fallbackData = fallbackParent.data() as { expeditions?: any[] } | undefined;
            const fallbackRoster = Array.isArray(fallbackData?.expeditions) ? fallbackData.expeditions : [];
            if (fallbackParent.exists() && fallbackRoster.length > 0 && !fallbackRoster.some((entry: any) => names.includes(entry?.nickname))) {
                throw new Error('EXPEDITION_CONFLICT');
            }
            selectedRoster = fallbackRoster;
        }
        const previousRoster = selectedRoster;
        const previousNames = new Set<string>(previousRoster
            .map((entry: any) => entry?.nickname)
            .filter((name: unknown): name is string => typeof name === 'string'));
        const incomingNames = new Set(names);
        const addedNames = names.filter((name) => !previousNames.has(name));
        const removedNames = [...previousNames].filter((name) => !incomingNames.has(name));
        if (removedNames.length > 0) {
            const apiKey = personalKey && personalKey !== 'null' && personalKey !== 'undefined'
                ? personalKey : process.env.NEXT_PUBLIC_LOSTARK_API_KEY;
            if (!apiKey) throw new Error('EXPEDITION_API_KEY_REQUIRED');
            let response: Response;
            try {
                response = await fetch(`${lostarkData.lostarkAPIBase}/characters/${encodeURIComponent(nickname)}/siblings`, {
                    headers: { Authorization: `bearer ${apiKey}` },
                    cache: 'no-store'
                });
            } catch {
                throw new Error('EXPEDITION_VERIFICATION_FAILED');
            }
            if (response.status === 429) throw new Error('EXPEDITION_RATE_LIMIT');
            if (!response.ok) throw new Error('EXPEDITION_VERIFICATION_FAILED');
            let siblings: unknown;
            try {
                siblings = await response.json();
            } catch {
                throw new Error('EXPEDITION_VERIFICATION_FAILED');
            }
            if (!Array.isArray(siblings) || siblings.length === 0
                || siblings.some((entry: any) => typeof entry?.CharacterName !== 'string' || !entry.CharacterName.trim())) {
                throw new Error('EXPEDITION_VERIFICATION_FAILED');
            }
            const verifiedNames = new Set<string>(siblings.map((entry: any) => entry.CharacterName));
            if (verifiedNames.size !== siblings.length || !verifiedNames.has(nickname)
                || verifiedNames.size !== incomingNames.size
                || [...incomingNames].some((name) => !verifiedNames.has(name))) {
                throw new Error('EXPEDITION_ROSTER_MISMATCH');
            }
        }
        const indexNames = [...new Set([nickname, ...addedNames, ...removedNames])];
        await Promise.all(indexNames.map((name) => loadIndexEntries(name)));

        const mergedRoster = await runTransaction(firestore, async (transaction) => {
            const indexRefs = new Map<string, ReturnType<typeof doc>>();
            for (const name of indexNames) {
                for (const entry of indexEntriesByName.get(name) ?? []) indexRefs.set(entry.ref.path, entry.ref);
                const deterministicRef = doc(firestore, 'expeditionIndexs', encodeURIComponent(name));
                indexRefs.set(deterministicRef.path, deterministicRef);
            }
            const [existingExpedition, ...indexSnapshots] = await Promise.all([
                transaction.get(expeditionRef),
                ...[...indexRefs.values()].map((ref) => transaction.get(ref))
            ]);
            const snapshotsByName = new Map<string, typeof indexSnapshots>();
            for (const name of indexNames) {
                const refs = new Set([
                    ...(indexEntriesByName.get(name) ?? []).map((entry) => entry.ref.path),
                    doc(firestore, 'expeditionIndexs', encodeURIComponent(name)).path
                ]);
                snapshotsByName.set(name, indexSnapshots.filter((snapshot) => refs.has(snapshot.ref.path)));
            }
            const otherParentIds = new Set<string>();
            for (const name of [nickname, ...addedNames]) {
                for (const snapshot of snapshotsByName.get(name) ?? []) {
                    const id = snapshot.data()?.expeditionId;
                    if (typeof id === 'string' && id && id !== expeditionRef.id) otherParentIds.add(id);
                }
            }
            const otherParents = await Promise.all([...otherParentIds].map((id) => transaction.get(doc(firestore, 'expeditions', id))));
            if (otherParents.some((snapshot) => snapshot.exists())) throw new Error('EXPEDITION_CONFLICT');
            const missingParentIds = new Set([...otherParentIds]);

            const previousMetadata = (existingExpedition.data() ?? {}) as Record<string, any>;
            const currentRoster = Array.isArray(previousMetadata.expeditions) ? previousMetadata.expeditions : [];
            const currentNames = currentRoster.map((entry: any) => entry?.nickname).filter((name: unknown): name is string => typeof name === 'string');
            if (currentNames.length !== previousNames.size || currentNames.some((name: string) => !previousNames.has(name))) {
                throw new Error('EXPEDITION_CONFLICT');
            }
            if (existingExpedition.exists() && currentNames.length > 0 && !currentNames.some((name: string) => incomingNames.has(name))) {
                throw new Error('EXPEDITION_CONFLICT');
            }
            const previousByName = new Map<string, any>(currentRoster
                .filter((entry: any) => typeof entry?.nickname === 'string')
                .map((entry: any) => [entry.nickname, entry]));
            const needsCombatPower = names.filter((name) => {
                const previous = previousByName.get(name);
                return name !== nickname && previous && !(Number(previous.combatPower) > 0);
            });
            const recoveredChildren = await Promise.all(needsCombatPower.map((name) =>
                transaction.get(doc(expeditionRef, 'expeditionCharacters', encodeURIComponent(name)))));
            const recoveredPower = new Map<string, number>();
            needsCombatPower.forEach((name, index) => {
                const cached = recoveredChildren[index].data() as Record<string, any> | undefined;
                const value = Number(String(cached?.armory?.ArmoryProfile?.CombatPower
                    ?? cached?.profile?.combatPower ?? cached?.character?.profile?.combatPower ?? 0).replaceAll(',', ''));
                if (Number.isFinite(value) && value > 0) recoveredPower.set(name, value);
            });
            const merged = expeditions.map((entry: any) => {
                if (entry.nickname === nickname) return entry;
                const previous = previousByName.get(entry.nickname);
                if (!previous) return entry;
                const power = recoveredPower.get(entry.nickname);
                return power === undefined ? previous : { ...previous, combatPower: power };
            });
            merged.sort((a: any, b: any) => Number(b.level ?? 0) - Number(a.level ?? 0));
            const metadata: Record<string, unknown> = { ...previousMetadata, expeditions: merged };
            delete metadata.titles;
            delete metadata.attackPieces;
            delete metadata.supportorPieces;
            if (Buffer.byteLength(JSON.stringify(metadata), 'utf8') > 900 * 1024) throw new Error('EXPEDITION_TOO_LARGE');

            const indexDeletes = new Map<string, ReturnType<typeof doc>>();
            for (const name of indexNames) {
                const deterministicPath = doc(firestore, 'expeditionIndexs', encodeURIComponent(name)).path;
                for (const snapshot of snapshotsByName.get(name) ?? []) {
                    if (!snapshot.exists()) continue;
                    const id = snapshot.data()?.expeditionId;
                    if (name === nickname || addedNames.includes(name)) {
                        if (snapshot.ref.path !== deterministicPath && (!id || id === expeditionRef.id || missingParentIds.has(id))) {
                            indexDeletes.set(snapshot.ref.path, snapshot.ref);
                        }
                    } else if (id === expeditionRef.id) {
                        indexDeletes.set(snapshot.ref.path, snapshot.ref);
                    }
                }
            }
            const indexUpserts = [...new Set([nickname, ...addedNames])];
            const writeCount = 2 + indexUpserts.length + indexDeletes.size;
            if (writeCount > 450) throw new Error('EXPEDITION_TOO_LARGE');

            transaction.set(expeditionRef, metadata);
            transaction.set(doc(expeditionRef, 'expeditionCharacters', encodeURIComponent(nickname)), {
                armory, schemaVersion: 2, date: serverTimestamp()
            });
            for (const ref of indexDeletes.values()) transaction.delete(ref);
            for (const name of indexUpserts) transaction.set(doc(firestore, 'expeditionIndexs', encodeURIComponent(name)), {
                expeditionId: expeditionRef.id, nickname: name
            });
            return merged;
        });
        return NextResponse.json({ message: '데이터 저장에 성공하였습니다.', expeditions: mergedRoster });
    } catch(error) {
        if (error instanceof Error && error.message === 'EXPEDITION_API_KEY_REQUIRED') {
            return NextResponse.json({ error: '원정대 목록을 검증할 API 키가 없습니다.' }, { status: 503 });
        }
        if (error instanceof Error && error.message === 'EXPEDITION_RATE_LIMIT') {
            return NextResponse.json({ error: '로스트아크 API 요청 한도를 초과해 원정대 목록을 검증하지 못했습니다.' }, { status: 429 });
        }
        if (error instanceof Error && error.message === 'EXPEDITION_VERIFICATION_FAILED') {
            return NextResponse.json({ error: '로스트아크 원정대 목록을 다시 확인하지 못했습니다.' }, { status: 502 });
        }
        if (error instanceof Error && error.message === 'EXPEDITION_ROSTER_MISMATCH') {
            return NextResponse.json({ error: '원정대 목록이 최신 로스트아크 데이터와 일치하지 않습니다.' }, { status: 409 });
        }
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
