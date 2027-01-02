import type { CheckCharacter, Day } from "@/app/store/checklistSlice";
import { normalizeOtherGoldRecords } from "@/app/checklist/lib/otherGold";

export function normalizeChecklist(value: unknown): CheckCharacter[] {
    if (!Array.isArray(value)) return [];

    return value.map((rawItem) => {
        const item = rawItem as Partial<CheckCharacter>;
        const defaultDay: Day = {
            adventure: 0,
            arkeBlessing: false,
            adventureRest: 0,
            adventureUsing: 0,
            adventureRestUses: [],
            boss: 0,
            bossBonus: 0,
            bossUsing: 0,
            dungeon: 0,
            dungeonBouus: 0,
            dungeonUsing: 0,
            quest: 0,
            questBonus: 0,
            questUsing: 0
        };

        const otherGoldRecords = normalizeOtherGoldRecords(
            item.otherGoldRecords,
            item.otherGold
        );

        return {
            nickname: item.nickname ?? '',
            memo: typeof item.memo === 'string' ? item.memo : '',
            paradisePower: typeof item.paradisePower === 'number' && Number.isFinite(item.paradisePower)
                ? Math.max(0, Math.trunc(item.paradisePower))
                : 0,
            hallsHourglassCheck: item.hallsHourglassCheck === true,
            paradiseCheck: item.paradiseCheck === true,
            worldBossCheck: item.worldBossCheck === true,
            worldBossVisible: item.worldBossVisible === true,
            hallsHourglassVisible: item.hallsHourglassVisible !== false,
            paradiseVisible: item.paradiseVisible !== false,
            level: item.level ?? 0,
            combatPower: typeof item.combatPower === 'number' && Number.isFinite(item.combatPower)
                ? Math.max(0, Math.round(item.combatPower * 100) / 100)
                : 0,
            job: item.job ?? '',
            server: item.server ?? '',
            day: { ...defaultDay, ...(item.day ?? {}), arkeBlessing: item.day?.arkeBlessing === true, adventureRestUses: Array.isArray(item.day?.adventureRestUses)
                ? item.day.adventureRestUses
                : Array.from({ length: Math.min(item.day?.arkeBlessing === true ? 6 : 5, Math.max(0, item.day?.adventureUsing ?? 0)) }, (_, index) => index) },
            daylist: item.daylist ?? [],
            checklist: Array.isArray(item.checklist) ? item.checklist.map((entry) => ({
                ...entry,
                items: Array.isArray(entry.items) ? entry.items.map((checkItem) => {
                    const legacyItem = checkItem as typeof checkItem & { busGold?: number };
                    return {
                        difficulty: checkItem.difficulty,
                        stage: checkItem.stage,
                        mode: checkItem.mode === 'companion' || checkItem.mode === 'party' ? checkItem.mode : 'normal',
                        isCheck: checkItem.isCheck,
                        isDisable: checkItem.isDisable,
                        isBonus: checkItem.isBonus,
                        isBiweekly: checkItem.isBiweekly ?? false,
                        busGold: legacyItem.busGold ?? 0
                    };
                }) : []
            })) : [],
            weeklist: item.weeklist ?? [],
            isGold: item.isGold ?? false,
            otherGold: otherGoldRecords.reduce((sum, record) => sum + record.gold, 0),
            otherGoldRecords,
            position: item.position ?? 9999,
            account: item.account ?? '본계정'
        };
    });
}
