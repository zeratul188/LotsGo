import { SetStateFn } from "@/utiils/utils";
import { LoginUser } from "../../store/loginSlice";
import { addToast } from "@heroui/react";
import { CheckCharacter } from "../../store/checklistSlice";
import { Boss } from "../../api/checklist/boss/route";

export type ChecklistData = {
    nickname: string,
    level: number,
    job: string,
    isGold: boolean,
    isGoldCharacter: boolean,
    contentName: string,
    difficultys: ChecklistDataDifficulty[]
}

export type ChecklistDataDifficulty = {
    stage: number,
    difficulty: string,
    isComplete: boolean
}

export type FixedWeeklyContentType = 'paradise'

export type FixedWeeklyContentStatus = {
    type: FixedWeeklyContentType,
    title: string,
    minimumLevel: number,
    total: number,
    completed: number,
    incompleteCharacters: CheckCharacter[]
}

export type IncompleteRaidStatus = {
    name: string,
    remainingStageCount: number,
    isGold: boolean,
    stages: Array<{ stage: number, difficulty: string }>
}

const fixedWeeklyContentSettings: Array<{
    type: FixedWeeklyContentType,
    title: string,
    minimumLevel: number,
    isVisible: (character: CheckCharacter) => boolean,
    isComplete: (character: CheckCharacter) => boolean
}> = [
    {
        type: 'paradise',
        title: '낙원',
        minimumLevel: 1640,
        isVisible: (character) => character.paradiseVisible !== false,
        isComplete: (character) => character.paradiseCheck === true
    }
];

export function getFixedWeeklyContentStatuses(checklist: CheckCharacter[]): FixedWeeklyContentStatus[] {
    return fixedWeeklyContentSettings.map((setting) => {
        const eligibleCharacters = checklist.filter((character) => (
            character.level >= setting.minimumLevel && setting.isVisible(character)
        ));
        const incompleteCharacters = eligibleCharacters.filter((character) => !setting.isComplete(character));

        return {
            type: setting.type,
            title: setting.title,
            minimumLevel: setting.minimumLevel,
            total: eligibleCharacters.length,
            completed: eligibleCharacters.length - incompleteCharacters.length,
            incompleteCharacters
        };
    });
}

// 로그인 여부 확인 함수
export function isLogin(): boolean {
    const userStr = sessionStorage.getItem('user');
    const storedUser: LoginUser = userStr ? JSON.parse(userStr) : null;
    if (!storedUser) {
        return false;
    }
    return true;
}

// 숙제 데이터 불러오는 함수
export async function loadChecklist(
    setChecklist: SetStateFn<CheckCharacter[]>,
    setLoading: SetStateFn<boolean>,
    bosses: Boss[]
) {
    const userStr = sessionStorage.getItem('user');
    const storedUser: LoginUser = userStr ? JSON.parse(userStr) : null;
    const id = storedUser.id;

    const res = await fetch(`/api/checklist/list?id=${id}`);

    if (!res.ok) {
        addToast({
            title: "데이터 로드 오류",
            description: `데이터를 가져오는데 문제가 발생하였습니다.`,
            color: "danger"
        });
        return;
    }

    const checklist: CheckCharacter[] = await res.json();
    checklist.sort((a, b) => b.level - a.level);
    checklist.sort((a, b) => {
        if (a.isGold && !b.isGold) return -1;
        if (!a.isGold && b.isGold) return 1;
        return 0;
    });
    checklist.sort((a, b) => a.position - b.position);
    setChecklist(checklist);
    setLoading(false);
}

export function getLevelByContent(bosses: Boss[], contentName: string, difficultys: ChecklistDataDifficulty[]): number {
    for (const boss of bosses) {
        if (boss.name === contentName) {
            for (const diff of difficultys) {
                const findDiff = boss.difficulty.find(d => d.stage === diff.stage && d.difficulty === diff.difficulty);
                if (findDiff) {
                    return findDiff.level;
                }
            }
        }
    }
    return 0;
}

export const combatPowerRanges = [
    { label: '12,000+', min: 12000, max: Infinity },
    { label: '8,000 ~ 11,999', min: 8000, max: 12000 },
    { label: '4,000 ~ 7,999', min: 4000, max: 8000 },
    { label: '0 ~ 3,999', min: 0, max: 4000 }
] as const;

export function groupByCombatPower(characters: CheckCharacter[]) {
    return combatPowerRanges.map(range => ({
        ...range,
        characters: characters.filter(character => (character.combatPower ?? 0) >= range.min && (character.combatPower ?? 0) < range.max)
    }));
}

// 해당 캐릭터가 숙제를 완료했는지 확인하는 함수
export function isCompleteHomeworkByCharacter(character: CheckCharacter): boolean {
    return character.checklist.every(checkItem => checkItem.items.every(item => item.isDisable || item.isCheck));
}

// 캐릭터별 미완료 레이드의 간단한 이름 반환
export function getIncompleteHomeworkNames(character: CheckCharacter): string[] {
    return Array.from(new Set(
        character.checklist
            .filter(checkItem => !checkItem.items.every(item => item.isDisable || item.isCheck))
            .map((checkItem) => {
                const [, ...simpleNameParts] = checkItem.name.split(' - ');
                return simpleNameParts.length > 0
                    ? simpleNameParts.join(' - ').trim()
                    : checkItem.name.trim();
            })
    ));
}

// 캐릭터별 미완료 레이드의 간단한 이름과 남은 관문 수 반환
export function getIncompleteRaidStatuses(character: CheckCharacter, bosses: Boss[]): IncompleteRaidStatus[] {
    const incompleteRaids = new Map<string, IncompleteRaidStatus>();

    character.checklist.forEach((checkItem) => {
        const items = Array.isArray(checkItem.items) ? checkItem.items : [];
        const remainingItems = items.filter(item => !item.isDisable && !item.isCheck);
        const remainingStageCount = remainingItems.length;
        if (remainingStageCount === 0) return;

        const boss = bosses.find(item => item.name === checkItem.name);
        const [, ...simpleNameParts] = checkItem.name.split(' - ');
        const fallbackName = simpleNameParts.length > 0
            ? simpleNameParts.join(' - ').trim()
            : checkItem.name.trim();
        const name = boss?.simple || fallbackName || '알 수 없는 콘텐츠';
        const existingRaid = incompleteRaids.get(name);

        incompleteRaids.set(name, {
            name,
            remainingStageCount: (existingRaid?.remainingStageCount || 0) + remainingStageCount,
            isGold: Boolean(existingRaid?.isGold || checkItem.isGold),
            stages: [
                ...(existingRaid?.stages || []),
                ...remainingItems.map(item => ({ stage: item.stage, difficulty: item.difficulty || '' }))
            ]
        });
    });

    return Array.from(incompleteRaids.values());
}
