import { SetStateFn } from "@/utiils/utils";
import { Checklist, ChecklistContent, RaidMember } from "../../api/raids/members/route";
import { addToast } from "@heroui/react";
import { Boss } from "../../api/checklist/boss/route";
import { Character } from "../../signup/signupFeat";
import type { AppDispatch } from "../../store/store";
import { changeSelectedRaid, initialMembers } from "../../store/partySlice";
import { Raid, RemainCharacter } from "../model/types";
import { getAllGoldCharacter, getCompleteBoundGoldCharacter, getCompleteGoldCharacter, getCompleteSharedGoldCharacter } from "@/app/checklist/lib/checklistFeat";
import type { CheckCharacter, ChecklistItem } from "@/app/store/checklistSlice";

// 선택한 파티 적용 함수
export function applyChangeParty(
    selectedKey: string,
    raids: Raid[],
    dispatch: AppDispatch
) {
    const findRaid = raids.find(raid => raid.id === selectedKey);
    if (findRaid) {
        dispatch(changeSelectedRaid(findRaid));
    } else {
        dispatch(changeSelectedRaid(null));
    }
}

// 해당 파티 인원 데이터 가져오기
export async function loadPartyData(
    party: Raid,
    setLoading: SetStateFn<boolean>,
    dispatch: AppDispatch
) {
    setLoading(true);
    const sp = new URLSearchParams();
    party.members.forEach(member => sp.append('list', member));
    const res = await fetch(`/api/raids/members?${sp.toString()}`);
    if (!res.ok) {
        addToast({
            title: "요청 오류",
            description: `데이터를 불러오는데 문제가 발생하였습니다.`,
            color: "danger"
        });
        return;
    }
    const members: RaidMember[] = await res.json();
    dispatch(initialMembers(members));
    setLoading(false);
}

// 콘텐츠 정보 가져오기
export async function loadBosses(setBosses: SetStateFn<Boss[]>) {
    try {
        const response = await fetch('/api/checklist/boss?view=checklist', { cache: 'no-store' });
        if (!response.ok) throw new Error('콘텐츠를 불러오지 못했습니다.');
        setBosses(await response.json() as Boss[]);
    } catch {
        setBosses([]);
        addToast({ title: '콘텐츠 로딩 오류', description: '숙제 콘텐츠를 불러오지 못했습니다.', color: 'danger' });
    }
}

// 대표 캐릭터 정보 가져오기
export function getCharacterByMain(expeditions: Character[], mainName: string): Character | null {
    const character = expeditions.find(ch => ch.nickname === mainName);
    if (character) return character;
    return null;
}

// 남은 레이드 상황 객체 타입
export type RemainContent = {
    name: string,
    remain: number,
    max: number
}

// 남은 레이드 현황 데이터 반환
export function getRemainContents(checklist: Checklist[], bosses: Boss[]): RemainContent[] {
    const list: RemainContent[] = [];
    [...bosses].sort((a, b) => {
        const bDiff = bosses.find(boss => boss.name === b.name);
        const aDiff = bosses.find(boss => boss.name === a.name);
        let bValue = 0, aValue = 0;
        if (bDiff){
            bValue = bDiff.difficulty.length ? Math.min(...bDiff.difficulty.map(diff => diff.level)) : 0;
        }
        if (aDiff) {
            aValue = aDiff.difficulty.length ? Math.min(...aDiff.difficulty.map(diff => diff.level)) : 0;
        }
        return bValue - aValue;
    }).forEach(boss => {
        let remain = 0, max = 0;
        checklist.forEach(character => {
            const findContent = character.contents.find(content => content.name === boss.name);
            if (findContent) {
                max++;
                if (!findContent.items.every(item => item.isCheck)) {
                    remain++;
                }
            }
        })
        if (max > 0) {
            list.push({
                name: boss.name,
                remain: remain,
                max: max
            });
        }
    });
    return list;
}

// 체크리스트 난이도 출력 함수
type PrintDifficulty = {
    difficulty: string,
    result: string
}
export function printDifficulty(items: ChecklistItem[]): string {
    const prints: PrintDifficulty[] = [];
    for (const item of items) {
        if (prints.length > 0) {
            if (prints[prints.length-1].difficulty === item.difficulty) {
                prints[prints.length-1].result += item.stage;
            } else {
                prints.push({
                    difficulty: item.difficulty,
                    result: item.stage.toString()
                });
            }
        } else {
            prints.push({
                difficulty: item.difficulty,
                result: item.stage.toString()
            });
        }
    }
    let result = '';
    for (let i = 0; i < prints.length; i++) {
        if (i > 0) {
            result += ' ';
        }
        result += `${prints[i].difficulty}${prints[i].result}`;
    }
    return result;
}

// 파티 응답의 contents를 숙제 페이지와 동일한 계산 형식으로 연결합니다.
function asChecklistCharacter(bosses: Boss[], character: Checklist): CheckCharacter {
    const contents = character.contents.map((content) => {
        const boss = bosses.find((entry) => entry.name === content.name);
        if (!boss?.usesPartyModes) return content;
        const items = content.items.map((item) => {
            if (item.mode === 'companion' || item.mode === 'party') return item;
            const matches = boss.difficulty.filter((difficulty) => difficulty.difficulty === item.difficulty && difficulty.stage === item.stage);
            if (matches.some((difficulty) => difficulty.mode === 'normal')) return item;
            const fallback = matches.find((difficulty) => difficulty.mode === 'party');
            return fallback ? { ...item, mode: fallback.mode } : item;
        });
        return { ...content, items };
    });
    return { ...character, checklist: contents } as unknown as CheckCharacter;
}

export function getAllGoldByMember(bosses: Boss[], checklist: Checklist[]): number {
    return checklist.reduce((total, character) => total + getAllGoldByMemberCharacter(bosses, character) + character.otherGold, 0);
}

export function getCompleteSharedGoldByMember(bosses: Boss[], character: Checklist): number {
    return getCompleteSharedGoldCharacter(bosses, asChecklistCharacter(bosses, character));
}

export function getCompleteBoundGoldByMember(bosses: Boss[], character: Checklist): number {
    return getCompleteBoundGoldCharacter(bosses, asChecklistCharacter(bosses, character));
}

export function getAllGoldByMemberCharacter(bosses: Boss[], character: Checklist): number {
    return getAllGoldCharacter(bosses, asChecklistCharacter(bosses, character));
}

export function getCompleteGoldByMemberCharacter(bosses: Boss[], character: Checklist): number {
    return getCompleteGoldCharacter(bosses, asChecklistCharacter(bosses, character)) + character.otherGold;
}

export function getHaveGoldByMember(bosses: Boss[], checklist: Checklist[]): number {
    return checklist.reduce((total, character) => total + getCompleteGoldByMemberCharacter(bosses, character), 0);
}
// 특정 보스가 있는 값만 가져오기
export function getRemainContentsByCharacter(checklist: Checklist[], content: string, bosses: Boss[]): RemainCharacter[] {
    const contents: RemainCharacter[] = [];
    const contentName = bosses.find(boss => boss.id === content)?.name ?? 'null';
    checklist.forEach(item => {
        item.contents.forEach(content => {
            if (content.name === contentName) {
                contents.push({ 
                    nickname: item.nickname,
                    items: content.items,
                    job: item.job,
                    level: item.level,
                    server: item.server,
                    isGold: item.isGold && content.isGold
                });
            }
        });
    });
    return contents;
}

// 숙제 완료한 캐릭터인지 체크 여부
export function isCompleteContent(item: RemainCharacter): boolean {
    return item.items.every(item => item.isCheck);
}
