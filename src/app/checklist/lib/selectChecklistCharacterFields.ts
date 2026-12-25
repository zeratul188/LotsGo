import type { CheckCharacter } from "@/app/store/checklistSlice";

const characterFields: Record<keyof CheckCharacter, true> = {
    nickname: true,
    memo: true,
    paradisePower: true,
    hallsHourglassCheck: true,
    paradiseCheck: true,
    hallsHourglassVisible: true,
    paradiseVisible: true,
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
        return selected as CheckCharacter;
    });
}
