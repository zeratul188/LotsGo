import { normalizeChecklist } from "@/app/checklist/lib/normalizeChecklist";
import { selectChecklistCharacterFields } from "@/app/checklist/lib/selectChecklistCharacterFields";
import { CheckCharacter, Day } from "@/app/store/checklistSlice";
import { firestore } from "@/utiils/firebase";
import { collection, doc, getDocs, query, runTransaction, updateDoc, where } from "firebase/firestore";
import { NextRequest, NextResponse } from "next/server";
import jwt from "jsonwebtoken";

const JWT_SECRET = process.env.LOSTARK_JWT_SECRET!;

async function validateWorldBossAccess(req: NextRequest, id: string): Promise<NextResponse | null> {
    const authHeader = req.headers.get('authorization');
    if (!authHeader?.startsWith('Bearer ')) return NextResponse.json({ error: 'Login required.' }, { status: 401 });
    let decoded: { id: string; sessionId: string };
    try {
        decoded = jwt.verify(authHeader.slice(7), JWT_SECRET) as { id: string; sessionId: string };
    } catch {
        return NextResponse.json({ error: 'Invalid login token.' }, { status: 401 });
    }
    if (!decoded.id || !decoded.sessionId || decoded.id !== id) return NextResponse.json({ error: 'Member mismatch.' }, { status: 403 });
    const { adminDB } = await import('@/utiils/firebaseAdmin');
    const sessionSnapshot = await adminDB.collection('sessions').doc(decoded.sessionId).get();
    if (!sessionSnapshot.exists || sessionSnapshot.data()?.revoked || sessionSnapshot.data()?.userId !== decoded.id) {
        return NextResponse.json({ error: 'Session expired.' }, { status: 401 });
    }
    return null;
}

export async function GET(req: NextRequest) {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");

    try {
        const q = query(collection(firestore, 'members'), where("id", "==", id));
        const snapshot = await getDocs(q);

        if (snapshot.empty) {
            return NextResponse.json({ error: 'Not found a member with a specific ID.' }, { status: 400 });
        }

        const targetDoc = snapshot.docs[0];
        const data = targetDoc.data();
        const checklist = normalizeChecklist(data.checklist);
        return NextResponse.json(checklist);
    } catch(error) {
        console.error(error);
        return NextResponse.json({ error: 'Failed load Database.' }, { status: 500 });
    }
}

export async function POST(req: NextRequest) {
    const body = await req.json();
    const id = body.id;

    try {
        const q = query(collection(firestore, 'members'), where("id", "==", id));
        const snapshot = await getDocs(q);

        if (snapshot.empty) {
            return NextResponse.json({ error: 'Not found a member with a specific ID.' }, { status: 300 });
        }

        const targetDoc = snapshot.docs[0];
        const docRef = doc(firestore, "members", targetDoc.id);
        const checklist = selectChecklistCharacterFields(body.checklist);
        const updatedChecklist = [...checklist];
        const updateChecklist = (next: unknown, extra: Record<string, unknown> = {}) => runTransaction(firestore, async transaction => {
            const snapshot = await transaction.get(docRef);
            const stored = Array.isArray(snapshot.data()?.checklist) ? snapshot.data()!.checklist as CheckCharacter[] : [];
            const storedByNickname = new Map(stored.map(character => [character.nickname, character]));
            const merged = selectChecklistCharacterFields(next).map(character => {
                const previous = storedByNickname.get(character.nickname);
                return {
                    ...character,
                    account: previous ? previous.account ?? '본계정' : character.account ?? '본계정',
                    worldBossVisible: previous?.worldBossVisible === true,
                    worldBossCheck: previous?.worldBossCheck === true
                };
            });
            transaction.update(docRef, { checklist: merged, ...extra });
        });

        let characterIndex = -1, checklistIndex = -1, listIndex = -1;
        
        switch(body.type) {
            case 'migrate-day-v2': {
                const authHeader = req.headers.get('authorization');
                if (!authHeader?.startsWith('Bearer ')) return NextResponse.json({ error: 'Login required.' }, { status: 401 });
                let decoded: { id: string, sessionId: string };
                try {
                    decoded = jwt.verify(authHeader.slice(7), JWT_SECRET) as { id: string, sessionId: string };
                } catch {
                    return NextResponse.json({ error: 'Invalid login token.' }, { status: 401 });
                }
                if (!decoded.id || !decoded.sessionId || decoded.id !== id) return NextResponse.json({ error: 'Member mismatch.' }, { status: 403 });
                const { adminDB } = await import('@/utiils/firebaseAdmin');
                const sessionSnapshot = await adminDB.collection('sessions').doc(decoded.sessionId).get();
                if (!sessionSnapshot.exists || sessionSnapshot.data()?.revoked || sessionSnapshot.data()?.userId !== decoded.id) {
                    return NextResponse.json({ error: 'Session expired.' }, { status: 401 });
                }
                const result = await runTransaction(firestore, async transaction => {
                    const currentSnapshot = await transaction.get(docRef);
                    const current = currentSnapshot.data();
                    if (!current) return null;
                    if (Number(current.daySchemaVersion ?? 1) >= 2) return normalizeChecklist(current.checklist);
                    const migrated = normalizeChecklist(current.checklist).map(character => ({
                        ...character,
                        day: { adventure: 0, arkeBlessing: character.day.arkeBlessing === true, adventureRest: 0, adventureUsing: 0, adventureRestUses: [], quest: character.day.quest ?? 0, questBonus: character.day.questBonus ?? 0, questUsing: character.day.questUsing ?? 0 }
                    }));
                    transaction.update(docRef, { checklist: selectChecklistCharacterFields(migrated), daySchemaVersion: 2 });
                    return migrated;
                });
                if (!result) return NextResponse.json({ error: 'Member not found.' }, { status: 404 });
                return NextResponse.json({ checklist: result, daySchemaVersion: 2 });
            }
            case 'migrate-checklist-v2':
            case 'migrate-checklist-v3': {
                const targetVersion = body.type === 'migrate-checklist-v3' ? 3 : 2;
                const authHeader = req.headers.get('authorization');
                if (!authHeader?.startsWith('Bearer ')) {
                    return NextResponse.json({ error: 'Login required.' }, { status: 401 });
                }
                let decoded: { id: string, sessionId: string };
                try {
                    decoded = jwt.verify(authHeader.slice(7), JWT_SECRET) as { id: string, sessionId: string };
                } catch {
                    return NextResponse.json({ error: 'Invalid login token.' }, { status: 401 });
                }
                if (!decoded.id || !decoded.sessionId || decoded.id !== id) {
                    return NextResponse.json({ error: 'Member mismatch.' }, { status: 403 });
                }
                const { adminDB } = await import('@/utiils/firebaseAdmin');
                const sessionSnapshot = await adminDB.collection('sessions').doc(decoded.sessionId).get();
                const session = sessionSnapshot.data();
                if (!sessionSnapshot.exists || session?.revoked || session?.userId !== decoded.id) {
                    return NextResponse.json({ error: 'Session expired.' }, { status: 401 });
                }
                const proposed = selectChecklistCharacterFields(body.newChecklist);
                if (!Array.isArray(body.newChecklist) || !Array.isArray(body.previousChecklist)
                    || proposed.some((character) => !character.nickname || !Array.isArray(character.checklist))) {
                    return NextResponse.json({ error: 'Invalid checklist migration request.' }, { status: 400 });
                }
                const result = await runTransaction(firestore, async (transaction) => {
                    const currentSnapshot = await transaction.get(docRef);
                    const current = currentSnapshot.data();
                    if (!current) return 'missing';
                    if (Number(current.checklistSchemaVersion ?? 1) >= targetVersion) return 'current';
                    if (getChecklistSnapshotKey(current.checklist) !== getChecklistSnapshotKey(body.previousChecklist)) return 'changed';
                    const stored = Array.isArray(current.checklist) ? current.checklist as CheckCharacter[] : [];
                    const byNickname = new Map(proposed.map((character) => [character.nickname, character]));
                    if (byNickname.size !== proposed.length || stored.length !== proposed.length
                        || stored.some((character) => !byNickname.has(character.nickname))) return 'changed';
                    const next = stored.map((character) => ({
                        ...character,
                        checklist: byNickname.get(character.nickname)!.checklist
                    }));
                    transaction.update(docRef, {
                        checklist: selectChecklistCharacterFields(next),
                        checklistSchemaVersion: targetVersion
                    });
                    return 'saved';
                });
                if (result === 'missing') return NextResponse.json({ error: 'Member not found.' }, { status: 404 });
                if (result === 'current') return NextResponse.json({ error: 'Checklist migration already completed.' }, { status: 409 });
                if (result === 'changed') return NextResponse.json({ error: 'Character list changed. Reload and try again.' }, { status: 409 });
                return NextResponse.json({ message: 'Checklist migrated.', schemaVersion: targetVersion }, { status: 200 });
            }
            case 'update-combat-power': {
                const nickname = typeof body.nickname === 'string' ? body.nickname.trim() : '';
                const combatPower = body.combatPower;
                if (!nickname || typeof combatPower !== 'number' || !Number.isFinite(combatPower)
                    || combatPower < 0 || combatPower > 999999999
                    || Math.abs(combatPower * 100 - Math.round(combatPower * 100)) > 1e-8) {
                    return NextResponse.json({ error: 'Invalid combat power request.' }, { status: 400 });
                }
                const storedChecklist = (targetDoc.data().checklist ?? []) as CheckCharacter[];
                const characterIndex = findIndexByNickname(storedChecklist, nickname);
                if (characterIndex === -1) {
                    return NextResponse.json({ error: 'Character not found.' }, { status: 404 });
                }
                const nextChecklist = storedChecklist.map((character, index) => index === characterIndex
                    ? { ...character, combatPower: Math.round(combatPower * 100) / 100 }
                    : character);
                await updateChecklist(nextChecklist);
                return NextResponse.json({ message: 'Combat power saved.' }, { status: 200 });
            }
            case 'update-memo': {
                const nickname = typeof body.nickname === 'string' ? body.nickname : '';
                const memo = typeof body.memo === 'string' ? body.memo.trim() : null;

                if (!nickname || memo === null || memo.length > 300) {
                    return NextResponse.json({ error: 'Invalid memo request.' }, { status: 400 });
                }

                const storedChecklist = (targetDoc.data().checklist ?? []) as CheckCharacter[];
                const memoIndex = findIndexByNickname(storedChecklist, nickname);
                if (memoIndex === -1) {
                    return NextResponse.json({ error: 'Character not found.' }, { status: 404 });
                }

                const memoChecklist = storedChecklist.map((character, index) => index === memoIndex ? {
                    ...character,
                    memo
                } : character);
                await updateChecklist(memoChecklist);
                return NextResponse.json({ message: 'Memo saved.' }, { status: 200 });
            }
            case 'update-paradise-power': {
                const nickname = typeof body.nickname === 'string' ? body.nickname : '';
                const paradisePower = Number(body.paradisePower);

                if (!nickname || !Number.isInteger(paradisePower) || paradisePower < 0 || paradisePower > 999999999) {
                    return NextResponse.json({ error: 'Invalid paradise power request.' }, { status: 400 });
                }

                const storedChecklist = (targetDoc.data().checklist ?? []) as CheckCharacter[];
                const characterIndex = findIndexByNickname(storedChecklist, nickname);
                if (characterIndex === -1) {
                    return NextResponse.json({ error: 'Character not found.' }, { status: 404 });
                }

                const updatedStoredChecklist = storedChecklist.map((character, index) => index === characterIndex ? {
                    ...character,
                    paradisePower
                } : character);
                await updateChecklist(updatedStoredChecklist);
                return NextResponse.json({ message: 'Paradise power saved.' }, { status: 200 });
            }
            case 'check-halls-hourglass': {
                const nickname = typeof body.nickname === 'string' ? body.nickname : '';
                const isCheck = body.isCheck === true;
                const storedChecklist = (targetDoc.data().checklist ?? []) as CheckCharacter[];
                const characterIndex = findIndexByNickname(storedChecklist, nickname);

                if (!nickname || characterIndex === -1) {
                    return NextResponse.json({ error: 'Character not found.' }, { status: 404 });
                }
                if (Number(storedChecklist[characterIndex].level) < 1730) {
                    return NextResponse.json({ error: 'Character level is too low.' }, { status: 400 });
                }

                const updatedStoredChecklist = storedChecklist.map((character, index) => index === characterIndex ? {
                    ...character,
                    hallsHourglassCheck: isCheck
                } : character);
                await updateChecklist(updatedStoredChecklist);
                return NextResponse.json({ message: 'Halls hourglass checklist saved.' }, { status: 200 });
            }
            case 'check-paradise': {
                const nickname = typeof body.nickname === 'string' ? body.nickname : '';
                const isCheck = body.isCheck === true;
                const storedChecklist = (targetDoc.data().checklist ?? []) as CheckCharacter[];
                const characterIndex = findIndexByNickname(storedChecklist, nickname);

                if (!nickname || characterIndex === -1) {
                    return NextResponse.json({ error: 'Character not found.' }, { status: 404 });
                }
                if (Number(storedChecklist[characterIndex].level) < 1640) {
                    return NextResponse.json({ error: 'Character level is too low.' }, { status: 400 });
                }

                const updatedStoredChecklist = storedChecklist.map((character, index) => index === characterIndex ? {
                    ...character,
                    paradiseCheck: isCheck
                } : character);
                await updateChecklist(updatedStoredChecklist);
                return NextResponse.json({ message: 'Paradise checklist saved.' }, { status: 200 });
            }
            case 'check-world-boss': {
                const accessError = await validateWorldBossAccess(req, id);
                if (accessError) return accessError;
                const nickname = typeof body.nickname === 'string' ? body.nickname : '';
                if (!nickname || typeof body.isCheck !== 'boolean') return NextResponse.json({ error: 'Invalid world boss request.' }, { status: 400 });
                const result = await runTransaction(firestore, async transaction => {
                    const snapshot = await transaction.get(docRef);
                    const characters = (snapshot.data()?.checklist ?? []) as CheckCharacter[];
                    const characterIndex = findIndexByNickname(characters, nickname);
                    if (characterIndex === -1) return 'missing';
                    if (characters[characterIndex].worldBossVisible !== true) return 'hidden';
                    const account = characters[characterIndex].account ?? '본계정';
                    if (characters.some((character, index) => index !== characterIndex && (character.account ?? '본계정') === account && character.worldBossVisible === true)) return 'conflict';
                    characters[characterIndex] = { ...characters[characterIndex], worldBossCheck: body.isCheck };
                    transaction.update(docRef, { checklist: selectChecklistCharacterFields(characters) });
                    return 'saved';
                });
                if (result === 'missing') return NextResponse.json({ error: 'Character not found.' }, { status: 404 });
                if (result === 'hidden') return NextResponse.json({ error: 'World boss is hidden.' }, { status: 400 });
                if (result === 'conflict') return NextResponse.json({ error: 'World boss already assigned to this account.' }, { status: 409 });
                return NextResponse.json({ message: 'World boss checklist saved.' });
            }
            case 'update-fixed-content-visibility': {
                const nickname = typeof body.nickname === 'string' ? body.nickname : '';
                const content = body.content;
                const isVisible = body.isVisible;

                if (!nickname || (content !== 'hallsHourglass' && content !== 'paradise' && content !== 'worldBoss') || typeof isVisible !== 'boolean') {
                    return NextResponse.json({ error: 'Invalid fixed content visibility request.' }, { status: 400 });
                }

                const storedChecklist = (targetDoc.data().checklist ?? []) as CheckCharacter[];
                const characterIndex = findIndexByNickname(storedChecklist, nickname);
                if (characterIndex === -1) {
                    return NextResponse.json({ error: 'Character not found.' }, { status: 404 });
                }

                if (content === 'worldBoss') {
                    const accessError = await validateWorldBossAccess(req, id);
                    if (accessError) return accessError;
                    const result = await runTransaction(firestore, async transaction => {
                        const snapshot = await transaction.get(docRef);
                        const characters = (snapshot.data()?.checklist ?? []) as CheckCharacter[];
                        const index = findIndexByNickname(characters, nickname);
                        if (index === -1) return 'missing';
                        const account = characters[index].account ?? '본계정';
                        if (isVisible && characters.some((character, otherIndex) => otherIndex !== index && (character.account ?? '본계정') === account && character.worldBossVisible === true)) return 'conflict';
                        characters[index] = { ...characters[index], worldBossVisible: isVisible, worldBossCheck: isVisible ? characters[index].worldBossCheck === true : false };
                        transaction.update(docRef, { checklist: selectChecklistCharacterFields(characters) });
                        return 'saved';
                    });
                    if (result === 'missing') return NextResponse.json({ error: 'Character not found.' }, { status: 404 });
                    if (result === 'conflict') return NextResponse.json({ error: 'World boss already assigned to this account.' }, { status: 409 });
                    return NextResponse.json({ message: 'Fixed content visibility saved.' });
                }
                const visibilityField = content === 'hallsHourglass' ? 'hallsHourglassVisible' : 'paradiseVisible';
                const updatedStoredChecklist = storedChecklist.map((character, index) => index === characterIndex ? {
                    ...character,
                    [visibilityField]: isVisible
                } : character);
                await updateChecklist(updatedStoredChecklist);
                return NextResponse.json({ message: 'Fixed content visibility saved.' }, { status: 200 });
            }
            case 'init':
                await updateChecklist(checklist, { checklistSchemaVersion: 3, daySchemaVersion: 2 });
                return NextResponse.json({ message: '데이터 추가가 정상적으로 처리도었습니다.' }, { status: 200 });
            case 'edit-day':
                const day: Day = body.day;
                const nickname = body.nickname;
                const index = findIndexByNickname(checklist, nickname);
                updatedChecklist[index] = {
                    ...updatedChecklist[index],
                    day: day
                }
                await updateChecklist(updatedChecklist);
                return NextResponse.json({ message: '데이터 수정이 정상적으로 처리도었습니다.' }, { status: 200 });
            case 'check-week':
                characterIndex = body.characterIndex;
                checklistIndex = body.checklistIndex;
                const checklistItem = body.checklistItem;
                updatedChecklist[characterIndex].checklist[checklistIndex] = checklistItem;
                await updateChecklist(updatedChecklist);
                return NextResponse.json({ message: '데이터 수정이 정상적으로 처리도었습니다.' }, { status: 200 });
            case 'check-week-list':
                characterIndex = body.characterIndex;
                listIndex = body.listIndex;
                const weekListItem = body.listItem;
                updatedChecklist[characterIndex].weeklist[listIndex] = weekListItem;
                await updateChecklist(updatedChecklist);
                return NextResponse.json({ message: '데이터 수정이 정상적으로 처리도었습니다.' }, { status: 200 });
            case 'check-day-list':
                characterIndex = body.characterIndex;
                listIndex = body.listIndex;
                const dayListItem = body.listItem;
                updatedChecklist[characterIndex].daylist[listIndex] = dayListItem;
                await updateChecklist(updatedChecklist);
                return NextResponse.json({ message: '데이터 삭제 또는 추가가 정상적으로 처리도었습니다.' }, { status: 200 });
            case 'remove-week-item':
                characterIndex = body.characterIndex;
                const weekChecklist = body.weekChecklist;
                updatedChecklist[characterIndex].checklist = weekChecklist;
                await updateChecklist(updatedChecklist);
                return NextResponse.json({ message: '데이터 삭제 또는 추가가 정상적으로 처리도었습니다.' }, { status: 200 });
            case 'edit-week-list-item':
                characterIndex = body.characterIndex;
                const weekList = body.weekList;
                updatedChecklist[characterIndex].weeklist = weekList;
                await updateChecklist(updatedChecklist);
                return NextResponse.json({ message: '데이터 삭제 또는 추가가 정상적으로 처리도었습니다.' }, { status: 200 });
            case 'save-rest': {
                characterIndex = body.characterIndex;
                const newDay = body.day as Day | undefined;
                if (!Number.isInteger(characterIndex) || characterIndex < 0 || characterIndex >= updatedChecklist.length
                    || !newDay || typeof newDay !== 'object'
                    || (newDay.arkeBlessing !== undefined && typeof newDay.arkeBlessing !== 'boolean')
                    || typeof newDay.adventureRest !== 'number' || !Number.isFinite(newDay.adventureRest)
                    || newDay.adventureRest < 0 || newDay.adventureRest > 10
                    || !Number.isInteger(newDay.adventure ?? 0) || (newDay.adventure ?? 0) < 0
                    || (newDay.adventure ?? 0) > (newDay.arkeBlessing === true ? 6 : 5)) {
                    return NextResponse.json({ error: 'Invalid adventure rest settings.' }, { status: 400 });
                }
                updatedChecklist[characterIndex].day = newDay;
                await updateChecklist(updatedChecklist);
                return NextResponse.json({ message: '휴식 게이지 저장이 정상적으로 처리도었습니다.' }, { status: 200 });
            }
            case 'edit-day-list-item':
                characterIndex = body.characterIndex;
                const dayList = body.daylist;
                updatedChecklist[characterIndex].daylist = dayList;
                await updateChecklist(updatedChecklist);
                return NextResponse.json({ message: '데이터 삭제 또는 추가가 정상적으로 처리도었습니다.' }, { status: 200 });
            case 'reorder-content': {
                const nickname = typeof body.nickname === 'string' ? body.nickname : '';
                const contentType = body.contentType;
                const orderedItems = body.orderedItems;

                if (!nickname || !['checklist', 'weeklist', 'daylist'].includes(contentType) || !Array.isArray(orderedItems)) {
                    return NextResponse.json({ error: 'Invalid content reorder request.' }, { status: 400 });
                }

                const storedChecklist = (targetDoc.data().checklist ?? []) as CheckCharacter[];
                const targetIndex = findIndexByNickname(storedChecklist, nickname);
                if (targetIndex === -1) {
                    return NextResponse.json({ error: 'Character not found.' }, { status: 404 });
                }

                const storedUpdatedChecklist = [...storedChecklist];

                const targetCharacter = storedChecklist[targetIndex];
                const currentItems = contentType === 'checklist'
                    ? (targetCharacter.checklist ?? [])
                    : contentType === 'weeklist'
                        ? (targetCharacter.weeklist ?? [])
                        : (targetCharacter.daylist ?? []);

                if (currentItems.length !== orderedItems.length) {
                    return NextResponse.json({ error: 'Content list changed. Please reload and try again.' }, { status: 409 });
                }

                const currentCounts = countContentItems(currentItems, contentType);
                const orderedCounts = countContentItems(orderedItems, contentType);
                if (currentCounts.size !== orderedCounts.size || Array.from(currentCounts).some(([key, count]) => orderedCounts.get(key) !== count)) {
                    return NextResponse.json({ error: 'Content list changed. Please reload and try again.' }, { status: 409 });
                }

                const storedItemsByKey = new Map<string, unknown[]>();
                for (const item of currentItems) {
                    const key = getContentItemKey(item, contentType);
                    const itemsForKey = storedItemsByKey.get(key) ?? [];
                    itemsForKey.push(item);
                    storedItemsByKey.set(key, itemsForKey);
                }
                const reorderedStoredItems = orderedItems.map((item) => {
                    const key = getContentItemKey(item, contentType);
                    return storedItemsByKey.get(key)?.shift();
                }).filter((item) => item !== undefined);

                const nextCharacter = contentType === 'checklist'
                    ? { ...targetCharacter, checklist: reorderedStoredItems as CheckCharacter['checklist'] }
                    : contentType === 'weeklist'
                        ? { ...targetCharacter, weeklist: reorderedStoredItems as CheckCharacter['weeklist'] }
                        : { ...targetCharacter, daylist: reorderedStoredItems as CheckCharacter['daylist'] };
                storedUpdatedChecklist[targetIndex] = nextCharacter;

                await updateChecklist(storedUpdatedChecklist);
                return NextResponse.json({ message: 'Content order saved.' }, { status: 200 });
            }
            case 'check-gold':
                characterIndex = body.characterIndex;
                const isGold = body.isGold;
                updatedChecklist[characterIndex].isGold = isGold;
                await updateChecklist(updatedChecklist);
                return NextResponse.json({ message: '데이터 삭제 또는 추가가 정상적으로 처리도었습니다.' }, { status: 200 });
            case 'remove-character':
                characterIndex = body.characterIndex;
                const removedList = updatedChecklist.filter((_, index) => index !== characterIndex);
                await updateChecklist(removedList);
                return NextResponse.json({ message: '데이터 삭제가 정상적으로 처리도었습니다.' }, { status: 200 });
            case 'updated-checklist':
                const newChecklist = selectChecklistCharacterFields(body.newChecklist);
                await updateChecklist(newChecklist);
                return NextResponse.json({ message: '데이터 삭제 또는 추가가 정상적으로 처리도었습니다.' }, { status: 200 });
            case 'caculate-other-gold':
                characterIndex = body.characterIndex;
                const otherGold = body.otherGold;
                updatedChecklist[characterIndex].otherGold = otherGold;
                await updateChecklist(updatedChecklist);
                return NextResponse.json({ message: '데이터 수정이 정상적으로 처리도었습니다.' }, { status: 200 });
            case 'update-account': {
                const accessError = await validateWorldBossAccess(req, id);
                if (accessError) return accessError;
                const characterIndex = body.characterIndex;
                const account = body.account;
                if (!Number.isInteger(characterIndex) || typeof account !== 'string' || !account.trim()) return NextResponse.json({ error: 'Invalid account request.' }, { status: 400 });
                const result = await runTransaction(firestore, async transaction => {
                    const snapshot = await transaction.get(docRef);
                    const characters = (snapshot.data()?.checklist ?? []) as CheckCharacter[];
                    if (!characters[characterIndex]) return 'missing';
                    if (characters[characterIndex].worldBossVisible === true && characters.some((character, index) => index !== characterIndex && (character.account ?? '본계정') === account && character.worldBossVisible === true)) return 'conflict';
                    characters[characterIndex] = { ...characters[characterIndex], account };
                    transaction.update(docRef, { checklist: selectChecklistCharacterFields(characters) });
                    return 'saved';
                });
                if (result === 'missing') return NextResponse.json({ error: 'Character not found.' }, { status: 404 });
                if (result === 'conflict') return NextResponse.json({ error: 'World boss already assigned to this account.' }, { status: 409 });
                return NextResponse.json({ message: '데이터 수정이 정상적으로 처리도었습니다.' }, { status: 200 });
            }
            default: 
                return NextResponse.json({ message: '처리 종류를 선택하지 않았습니다.' }, { status: 400 });
        }
    } catch(error) {
        console.error(error);
        return NextResponse.json({ error: 'Failed load Database.' }, { status: 500 });
    }
}

function findIndexByNickname(
    characters: CheckCharacter[], 
    nickname: string
): number {
    return characters.findIndex((item) => item.nickname === nickname);
}

function getChecklistSnapshotKey(value: unknown): string {
    return JSON.stringify(normalizeChecklist(value).sort((a, b) => a.nickname.localeCompare(b.nickname)));
}

function countContentItems(items: unknown[], contentType: 'checklist' | 'weeklist' | 'daylist'): Map<string, number> {
    const counts = new Map<string, number>();
    for (const item of items) {
        const key = getContentItemKey(item, contentType);
        counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return counts;
}

function getContentItemKey(item: unknown, contentType: 'checklist' | 'weeklist' | 'daylist'): string {
    if (!item || typeof item !== 'object') return JSON.stringify(item);

    const value = item as Record<string, unknown>;
    if (contentType !== 'checklist') return String(value.name ?? '');

    const stages = Array.isArray(value.items)
        ? value.items.map((stage) => {
            if (!stage || typeof stage !== 'object') return String(stage);
            const stageValue = stage as Record<string, unknown>;
            return `${stageValue.difficulty ?? ''}:${stageValue.stage ?? ''}`;
        }).join('|')
        : '';
    return `${value.name ?? ''}|${stages}`;
}
