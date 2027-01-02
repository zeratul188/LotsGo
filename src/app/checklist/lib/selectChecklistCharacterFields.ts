import type { CheckCharacter } from "@/app/store/checklistSlice";

const characterFields: Record<keyof CheckCharacter, true> = {
    nickname: true,
    memo: true,
    paradisePower: true,
    hallsHourglassCheck: true,
    paradiseCheck: true,
    worldBossCheck: true,
    hallsHourglassVisible: true,
    paradiseVisible: true,
    worldBossVisible: true,
    level: true,
    combatPower: true,
    job: true,
    server: true,
    day: true,
    daylist: true,
    checklist: true,
    weeklist: true,
    isGold: true,
    otherGold: true,
    otherGoldRecords: true,
    position: true,
    account: true
};

const dayFields = ['adventure', 'arkeBlessing', 'adventureRest', 'adventureUsing', 'adventureRestUses', 'quest', 'questBonus', 'questUsing'] as const;

export function selectChecklistCharacterFields(value: unknown): CheckCharacter[] {
    if (!Array.isArray(value)) return [];

    return value.map((character: unknown) => {
        const source = character && typeof character === 'object'
            ? character as Record<string, unknown>
            : {};
        const selected: Record<string, unknown> = {};
        for (const key of Object.keys(characterFields)) {
            if (Object.prototype.hasOwnProperty.call(source, key)) selected[key] = source[key];
        }
        if (source.day && typeof source.day === 'object') {
            const day = source.day as Record<string, unknown>;
            selected.day = Object.fromEntries(dayFields.filter(key => Object.prototype.hasOwnProperty.call(day, key)).map(key => [key, day[key]]));
        }
        return selected as CheckCharacter;
    });
}
