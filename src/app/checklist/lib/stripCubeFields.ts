import type { CheckCharacter } from "@/app/store/checklistSlice";

type LegacyCharacter = CheckCharacter & { cube?: unknown; cubelist?: unknown };

export function stripCubeFields(value: unknown): CheckCharacter[] {
    if (!Array.isArray(value)) return [];

    return (value as LegacyCharacter[]).map((character) => {
        const cleaned = { ...character };
        delete cleaned.cube;
        delete cleaned.cubelist;
        return cleaned;
    });
}
