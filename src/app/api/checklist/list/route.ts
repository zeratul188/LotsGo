import { normalizeChecklist } from "@/app/checklist/lib/normalizeChecklist";
import { CheckCharacter, Day } from "@/app/store/checklistSlice";
import { firestore } from "@/utiils/firebase";
import { collection, doc, getDocs, query, updateDoc, where } from "firebase/firestore";
import { NextRequest, NextResponse } from "next/server";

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
        const storedChecklist = targetDoc.data().checklist;
        const checklist = preserveStoredCubeFields(body.checklist, storedChecklist);
        const updatedChecklist = [...checklist];

        let characterIndex = -1, checklistIndex = -1, listIndex = -1;
        
        switch(body.type) {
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
                await updateDoc(docRef, { checklist: memoChecklist });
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
                await updateDoc(docRef, { checklist: updatedStoredChecklist });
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
                await updateDoc(docRef, { checklist: updatedStoredChecklist });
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
                await updateDoc(docRef, { checklist: updatedStoredChecklist });
                return NextResponse.json({ message: 'Paradise checklist saved.' }, { status: 200 });
            }
            case 'update-fixed-content-visibility': {
                const nickname = typeof body.nickname === 'string' ? body.nickname : '';
                const content = body.content;
                const isVisible = body.isVisible;

                if (!nickname || (content !== 'hallsHourglass' && content !== 'paradise') || typeof isVisible !== 'boolean') {
                    return NextResponse.json({ error: 'Invalid fixed content visibility request.' }, { status: 400 });
                }

                const storedChecklist = (targetDoc.data().checklist ?? []) as CheckCharacter[];
                const characterIndex = findIndexByNickname(storedChecklist, nickname);
                if (characterIndex === -1) {
                    return NextResponse.json({ error: 'Character not found.' }, { status: 404 });
                }

                const visibilityField = content === 'hallsHourglass' ? 'hallsHourglassVisible' : 'paradiseVisible';
                const updatedStoredChecklist = storedChecklist.map((character, index) => index === characterIndex ? {
                    ...character,
                    [visibilityField]: isVisible
                } : character);
                await updateDoc(docRef, { checklist: updatedStoredChecklist });
                return NextResponse.json({ message: 'Fixed content visibility saved.' }, { status: 200 });
            }
            case 'init':
                await updateDoc(docRef, {
                    checklist: checklist
                });
                return NextResponse.json({ message: '데이터 추가가 정상적으로 처리도었습니다.' }, { status: 200 });
            case 'edit-day':
                const day: Day = body.day;
                const nickname = body.nickname;
                const index = findIndexByNickname(checklist, nickname);
                updatedChecklist[index] = {
                    ...updatedChecklist[index],
                    day: day
                }
                await updateDoc(docRef, {
                    checklist: updatedChecklist
                });
                return NextResponse.json({ message: '데이터 수정이 정상적으로 처리도었습니다.' }, { status: 200 });
            case 'check-week':
                characterIndex = body.characterIndex;
                checklistIndex = body.checklistIndex;
                const checklistItem = body.checklistItem;
                updatedChecklist[characterIndex].checklist[checklistIndex] = checklistItem;
                await updateDoc(docRef, {
                    checklist: updatedChecklist
                });
                return NextResponse.json({ message: '데이터 수정이 정상적으로 처리도었습니다.' }, { status: 200 });
            case 'check-week-list':
                characterIndex = body.characterIndex;
                listIndex = body.listIndex;
                const weekListItem = body.listItem;
                updatedChecklist[characterIndex].weeklist[listIndex] = weekListItem;
                await updateDoc(docRef, {
                    checklist: updatedChecklist
                });
                return NextResponse.json({ message: '데이터 수정이 정상적으로 처리도었습니다.' }, { status: 200 });
            case 'check-day-list':
                characterIndex = body.characterIndex;
                listIndex = body.listIndex;
                const dayListItem = body.listItem;
                updatedChecklist[characterIndex].daylist[listIndex] = dayListItem;
                await updateDoc(docRef, {
                    checklist: updatedChecklist
                });
                return NextResponse.json({ message: '데이터 삭제 또는 추가가 정상적으로 처리도었습니다.' }, { status: 200 });
            case 'remove-week-item':
                characterIndex = body.characterIndex;
                const weekChecklist = body.weekChecklist;
                updatedChecklist[characterIndex].checklist = weekChecklist;
                await updateDoc(docRef, {
                    checklist: updatedChecklist
                });
                return NextResponse.json({ message: '데이터 삭제 또는 추가가 정상적으로 처리도었습니다.' }, { status: 200 });
            case 'edit-week-list-item':
                characterIndex = body.characterIndex;
                const weekList = body.weekList;
                updatedChecklist[characterIndex].weeklist = weekList;
                await updateDoc(docRef, {
                    checklist: updatedChecklist
                });
                return NextResponse.json({ message: '데이터 삭제 또는 추가가 정상적으로 처리도었습니다.' }, { status: 200 });
            case 'save-rest':
                characterIndex = body.characterIndex;
                const newDay = body.day;
                updatedChecklist[characterIndex].day = newDay;
                await updateDoc(docRef, {
                    checklist: updatedChecklist
                });
                return NextResponse.json({ message: '휴식 게이지 저장이 정상적으로 처리도었습니다.' }, { status: 200 });
            case 'edit-day-list-item':
                characterIndex = body.characterIndex;
                const dayList = body.daylist;
                updatedChecklist[characterIndex].daylist = dayList;
                await updateDoc(docRef, {
                    checklist: updatedChecklist
                });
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

                await updateDoc(docRef, { checklist: storedUpdatedChecklist });
                return NextResponse.json({ message: 'Content order saved.' }, { status: 200 });
            }
            case 'check-gold':
                characterIndex = body.characterIndex;
                const isGold = body.isGold;
                updatedChecklist[characterIndex].isGold = isGold;
                await updateDoc(docRef, {
                    checklist: updatedChecklist
                });
                return NextResponse.json({ message: '데이터 삭제 또는 추가가 정상적으로 처리도었습니다.' }, { status: 200 });
            case 'remove-character':
                characterIndex = body.characterIndex;
                const removedList = updatedChecklist.filter((_, index) => index !== characterIndex);
                await updateDoc(docRef, {
                    checklist: removedList
                });
                return NextResponse.json({ message: '데이터 삭제가 정상적으로 처리도었습니다.' }, { status: 200 });
            case 'updated-checklist':
                const newChecklist = preserveStoredCubeFields(body.newChecklist, storedChecklist);
                await updateDoc(docRef, {
                    checklist: newChecklist
                });
                return NextResponse.json({ message: '데이터 삭제 또는 추가가 정상적으로 처리도었습니다.' }, { status: 200 });
            case 'caculate-other-gold':
                characterIndex = body.characterIndex;
                const otherGold = body.otherGold;
                updatedChecklist[characterIndex].otherGold = otherGold;
                await updateDoc(docRef, {
                    checklist: updatedChecklist
                });
                return NextResponse.json({ message: '데이터 수정이 정상적으로 처리도었습니다.' }, { status: 200 });
            case 'update-account':
                characterIndex = body.characterIndex;
                const account = body.account;
                updatedChecklist[characterIndex].account = account;
                await updateDoc(docRef, {
                    checklist: updatedChecklist
                });
                return NextResponse.json({ message: '데이터 수정이 정상적으로 처리도었습니다.' }, { status: 200 });
            default: 
                return NextResponse.json({ message: '처리 종류를 선택하지 않았습니다.' }, { status: 400 });
        }
    } catch(error) {
        console.error(error);
        return NextResponse.json({ error: 'Failed load Database.' }, { status: 500 });
    }
}

type StoredCharacter = CheckCharacter & { cube?: unknown; cubelist?: unknown };

function preserveStoredCubeFields(submitted: unknown, stored: unknown): CheckCharacter[] {
    const storedByNickname = new Map<string, StoredCharacter>();
    if (Array.isArray(stored)) {
        for (const character of stored as StoredCharacter[]) {
            if (typeof character?.nickname === 'string') storedByNickname.set(character.nickname, character);
        }
    }

    if (!Array.isArray(submitted)) return [];
    return (submitted as StoredCharacter[]).map((character) => {
        const next = { ...character };
        delete next.cube;
        delete next.cubelist;

        const previous = storedByNickname.get(character.nickname);
        if (previous && Object.prototype.hasOwnProperty.call(previous, 'cube')) next.cube = previous.cube;
        if (previous && Object.prototype.hasOwnProperty.call(previous, 'cubelist')) next.cubelist = previous.cubelist;
        return next;
    });
}

function findIndexByNickname(
    characters: CheckCharacter[], 
    nickname: string
): number {
    return characters.findIndex((item) => item.nickname === nickname);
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
