import { createSlice, PayloadAction } from "@reduxjs/toolkit"
import type { OtherGoldRecord } from "@/app/checklist/model/types"
import { normalizeOtherGoldRecords } from "@/app/checklist/lib/otherGold"

export type Day = {
    adventure?: number,
    arkeBlessing?: boolean,
    adventureRest?: number,
    adventureUsing?: number,
    adventureRestUses?: number[],
    dungeon: number,
    dungeonBouus: number,
    dungeonUsing: number,
    boss: number,
    bossBonus: number,
    bossUsing: number,
    quest: number,
    questBonus: number,
    questUsing: number
}
export type OtherList = {
    name: string,
    isCheck: boolean
}
export type Checklist = {
    name: string,
    items: ChecklistItem[],
    isGold: boolean,
    busGold: number
}
export type ChecklistItem = {
    difficulty: string,
    stage: number,
    mode?: 'normal' | 'companion' | 'party',
    isCheck: boolean,
    isDisable: boolean,
    isBonus: boolean,
    isBiweekly: boolean
}
export type CheckCharacter = {
    nickname: string,
    memo?: string,
    paradisePower?: number,
    hallsHourglassCheck?: boolean,
    paradiseCheck?: boolean,
    worldBossCheck?: boolean,
    hallsHourglassVisible?: boolean,
    paradiseVisible?: boolean,
    worldBossVisible?: boolean,
    level: number,
    combatPower: number,
    job: string,
    server: string,
    day: Day
    daylist: OtherList[],
    checklist: Checklist[],
    weeklist: OtherList[],
    isGold: boolean,
    otherGold: number,
    otherGoldRecords: OtherGoldRecord[],
    position: number,
    account: string
}
type ChecklistState = {
    checklist: CheckCharacter[]
}

const initialState: ChecklistState = {
    checklist: []
}

function findIndexByNickname(
    characters: CheckCharacter[], 
    nickname: string
): number {
    return characters.findIndex((item) => item.nickname === nickname);
}

export type EditDay = {
    nickname: string,
    day: Day
}
export type CheckWeek = {
    characterIndex: number,
    checklistIndex: number,
    checklist: Checklist
}
export type RemoveWeek = {
    characterIndex: number,
    checklist: Checklist[]
}
export type EditWeekList = {
    characterIndex: number,
    weeklist: OtherList[]
}
export type CheckWeekList = {
    characterIndex: number,
    listIndex: number,
    weeklist: OtherList
}
export type CheckDayList = {
    characterIndex: number,
    listIndex: number,
    daylist: OtherList
}
export type RestStatue = {
    characterIndex: number,
    day: Day
}
export type EditDayList = {
    characterIndex: number,
    daylist: OtherList[]
}
export type ReorderContentType = 'checklist' | 'weeklist' | 'daylist'
export type ReorderContent = {
    characterIndex: number,
    contentType: ReorderContentType,
    items: Checklist[] | OtherList[]
}
export type CheckGold = {
    characterIndex: number,
    isGold: boolean
}
export type CalculateOtherGold = {
    characterIndex: number,
    otherGold: number
}
export type UpdateOtherGoldRecords = {
    nickname: string,
    records: OtherGoldRecord[]
}
export type UpdateAccount = {
    characterIndex: number,
    account: string
}
export type UpdateMemo = {
    nickname: string,
    memo: string
}
export type UpdateParadisePower = {
    nickname: string,
    paradisePower: number
}
export type UpdateHallsHourglassCheck = {
    nickname: string,
    isCheck: boolean
}
export type UpdateParadiseCheck = {
    nickname: string,
    isCheck: boolean
}
export type FixedContentType = 'hallsHourglass' | 'paradise' | 'worldBoss'
export type UpdateFixedContentVisibility = {
    nickname: string,
    content: FixedContentType,
    isVisible: boolean
}

const checklistSlice = createSlice({
    name: 'checklist',
    initialState,
    reducers: {
        // 데이터 저장
        saveData(state, action: PayloadAction<CheckCharacter[]>) {
            const newChecklist = (action.payload ?? []).map((charaacter: any) => {
                return {
                    ...charaacter,
                    combatPower: typeof charaacter.combatPower === 'number' && Number.isFinite(charaacter.combatPower) ? Math.max(0, Math.round(charaacter.combatPower * 100) / 100) : 0,
                    memo: charaacter.memo ?? '',
                    paradisePower: Number.isFinite(charaacter.paradisePower) ? Math.max(0, Math.trunc(charaacter.paradisePower)) : 0,
                    hallsHourglassCheck: charaacter.hallsHourglassCheck ?? false,
                    paradiseCheck: charaacter.paradiseCheck ?? false,
                    worldBossCheck: charaacter.worldBossCheck === true,
                    hallsHourglassVisible: charaacter.hallsHourglassVisible !== false,
                    paradiseVisible: charaacter.paradiseVisible !== false,
                    worldBossVisible: charaacter.worldBossVisible === true,
                    otherGoldRecords: normalizeOtherGoldRecords(charaacter.otherGoldRecords, charaacter.otherGold),
                    otherGold: normalizeOtherGoldRecords(charaacter.otherGoldRecords, charaacter.otherGold)
                        .reduce((sum, record) => sum + record.gold, 0),
                    position: charaacter.position ?? 9999
                };
            });
            state.checklist = newChecklist;
        },
        // 일일 콘텐츠 수정
        editDay(state, action: PayloadAction<EditDay>) {
            state.checklist[findIndexByNickname(state.checklist, action.payload.nickname)].day = action.payload.day;
        },
        // 주간 콘텐츠 체크
        checkWeek(state, action: PayloadAction<CheckWeek>) {
            const characterIndex = action.payload.characterIndex;
            const checklistIndex = action.payload.checklistIndex;
            state.checklist[characterIndex].checklist[checklistIndex] = action.payload.checklist;
        },
        // 주간 콘텐츠 삭제 (+추가)
        removeWeek(state, action: PayloadAction<RemoveWeek>) {
            const characterIndex = action.payload.characterIndex;
            state.checklist[characterIndex].checklist = action.payload.checklist;
        },
        // 주간 목록 추가 및 삭제
        editWeekList(state, action:PayloadAction<EditWeekList>) {
            const characterIndex = action.payload.characterIndex;
            state.checklist[characterIndex].weeklist = action.payload.weeklist;
        },
        // 주간 목록 체크
        checkWeekList(state, action:PayloadAction<CheckWeekList>) {
            const characterIndex = action.payload.characterIndex;
            const listIndex = action.payload.listIndex;
            state.checklist[characterIndex].weeklist[listIndex] = action.payload.weeklist;
        },
        // 휴식 게이지 저장
        saveRest(state, action:PayloadAction<RestStatue>) {
            const characterIndex = action.payload.characterIndex;
            state.checklist[characterIndex].day = action.payload.day;
        },
        // 일일 목록 추가 및 삭제
        editDayList(state, action: PayloadAction<EditDayList>) {
            const characterIndex = action.payload.characterIndex;
            state.checklist[characterIndex].daylist = action.payload.daylist;
        },
        reorderContent(state, action: PayloadAction<ReorderContent>) {
            const character = state.checklist[action.payload.characterIndex];
            if (!character) return;

            if (action.payload.contentType === 'checklist') {
                character.checklist = action.payload.items as Checklist[];
            } else if (action.payload.contentType === 'weeklist') {
                character.weeklist = action.payload.items as OtherList[];
            } else {
                character.daylist = action.payload.items as OtherList[];
            }
        },
        // 일일 목록 체크
        checkDayList(state, action: PayloadAction<CheckDayList>) {
            const characterIndex = action.payload.characterIndex;
            const listIndex = action.payload.listIndex;
            state.checklist[characterIndex].daylist[listIndex] = action.payload.daylist;
        },
        // 골드 지정
        checkGold(state, action: PayloadAction<CheckGold>) {
            const characterIndex = action.payload.characterIndex;
            state.checklist[characterIndex].isGold = action.payload.isGold;
        },
        // 캐릭터 삭제 + 캐릭터 갱신
        removeCharacter(state, action: PayloadAction<CheckCharacter[]>) {
            const removedChecklist = action.payload;
            state.checklist = removedChecklist;
        },
        // 부수입 계산
        calculateOtherGold(state, action: PayloadAction<CalculateOtherGold>) {
            const characterIndex = action.payload.characterIndex;
            state.checklist[characterIndex].otherGold = action.payload.otherGold;
        },
        updateOtherGoldRecords(state, action: PayloadAction<UpdateOtherGoldRecords>) {
            const character = state.checklist.find(item => item.nickname === action.payload.nickname);
            if (!character) return;
            character.otherGoldRecords = action.payload.records;
            character.otherGold = action.payload.records.reduce((sum, record) => sum + record.gold, 0);
        },
        updateAccount(state, action: PayloadAction<UpdateAccount>) {
            const characterIndex = action.payload.characterIndex;
            const account = action.payload.account;
            state.checklist[characterIndex].account = account;
        },
        updateMemo(state, action: PayloadAction<UpdateMemo>) {
            const character = state.checklist.find(item => item.nickname === action.payload.nickname);
            if (character) {
                character.memo = action.payload.memo;
            }
        },
        updateParadisePower(state, action: PayloadAction<UpdateParadisePower>) {
            const character = state.checklist.find(item => item.nickname === action.payload.nickname);
            if (character) {
                character.paradisePower = action.payload.paradisePower;
            }
        },
        updateHallsHourglassCheck(state, action: PayloadAction<UpdateHallsHourglassCheck>) {
            const character = state.checklist.find(item => item.nickname === action.payload.nickname);
            if (character) {
                character.hallsHourglassCheck = action.payload.isCheck;
            }
        },
        updateParadiseCheck(state, action: PayloadAction<UpdateParadiseCheck>) {
            const character = state.checklist.find(item => item.nickname === action.payload.nickname);
            if (character) {
                character.paradiseCheck = action.payload.isCheck;
            }
        },
        updateWorldBossCheck(state, action: PayloadAction<UpdateParadiseCheck>) {
            const character = state.checklist.find(item => item.nickname === action.payload.nickname);
            if (character) character.worldBossCheck = action.payload.isCheck;
        },
        updateFixedContentVisibility(state, action: PayloadAction<UpdateFixedContentVisibility>) {
            const character = state.checklist.find(item => item.nickname === action.payload.nickname);
            if (!character) return;

            if (action.payload.content === 'hallsHourglass') {
                character.hallsHourglassVisible = action.payload.isVisible;
            } else if (action.payload.content === 'paradise') {
                character.paradiseVisible = action.payload.isVisible;
            } else {
                character.worldBossVisible = action.payload.isVisible;
                if (!action.payload.isVisible) character.worldBossCheck = false;
            }
        }
    }
})

export const { 
    saveData, 
    editDay, 
    checkWeek, 
    removeWeek,
    editWeekList,
    checkWeekList,
    saveRest,
    editDayList,
    reorderContent,
    checkDayList,
    checkGold,
    removeCharacter,
    calculateOtherGold,
    updateOtherGoldRecords,
    updateAccount,
    updateMemo,
    updateParadisePower,
    updateHallsHourglassCheck,
    updateParadiseCheck,
    updateWorldBossCheck,
    updateFixedContentVisibility
} = checklistSlice.actions;
export default checklistSlice.reducer;
