import type { AbilityEffectColor, AbilityItem } from '../model/types';
import { getParsedText } from './characterFeat';

const slots = [
    '무기', '완갑', '투구', '견갑', '상의', '허리띠', '하의', '장갑',
    '성물', '인장', '목걸이', '귀걸이', '귀걸이', '반지', '반지', '팔찌'
] as const;

function text(value: unknown): string {
    if (typeof value !== 'string') return '';
    return getParsedText(value.replace(/<br\s*\/?>/gi, '\n').replace(/<\/p>/gi, '\n')).trim();
}

const effectColors: Record<string, AbilityEffectColor> = {
    FFFFFF: 'white',
    '91FE02': 'green',
    '00B5FF': 'blue',
    CE43FC: 'purple',
    FE9600: 'orange'
};

function effects(value: unknown): { lines: string[], colors: (AbilityEffectColor | null)[] } {
    if (typeof value !== 'string') return { lines: [], colors: [] };
    const lines: string[] = [];
    const colors: (AbilityEffectColor | null)[] = [];
    for (const rawLine of value.split(/<br\s*\/?>|\|/i)) {
        const colorCodes = [...rawLine.matchAll(/<font\b[^>]*\bcolor\s*=\s*['"]?#?([0-9a-f]{6})/gi)];
        const color = colorCodes.length > 0 ? effectColors[colorCodes[colorCodes.length - 1][1].toUpperCase()] ?? null : null;
        for (const line of text(rawLine).split(/\r?\n/).map((part) => part.trim()).filter(Boolean)) {
            lines.push(line);
            colors.push(color);
        }
    }
    return { lines, colors };
}

function tooltip(value: unknown): Record<string, any> {
    if (value && typeof value === 'object' && !Array.isArray(value)) return value as Record<string, any>;
    if (typeof value !== 'string') return {};
    try {
        const parsed = JSON.parse(value);
        return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    } catch {
        return {};
    }
}

function parseItem(item: Record<string, any>, slot: string): AbilityItem {
    const data = tooltip(item.Tooltip);
    const title = data.Element_001?.value;
    const levelMatch = text(title?.leftStr2).match(/아이템\s*레벨\s*([\d,]+)/);
    const itemLevel = levelMatch ? Number(levelMatch[1].replaceAll(',', '')) : null;
    let honingLevel: number | null = null;
    let refinementStage: number | undefined;
    let magicInfusionStage: string | undefined;
    let bonusEffectPercent: AbilityItem['bonusEffectPercent'];
    const refinementEffects: string[] = [];
    const magicEffects: string[] = [];
    const refinementEffectColors: (AbilityEffectColor | null)[] = [];
    const magicEffectColors: (AbilityEffectColor | null)[] = [];

    for (const section of Object.values(data)) {
        const value = section?.value;
        if (!value || typeof value !== 'object' || Array.isArray(value)) continue;
        const heading = text(value.Element_000);
        if (/추가\s*효과/.test(heading)) {
            const percents = [...text(value.Element_001).matchAll(/(?:^|[^\d.-])\+?(10|6|3)(?:\.0+)?\s*%/g)]
                .map((match) => Number(match[1]) as 3 | 6 | 10);
            if (percents.length > 0) bonusEffectPercent = Math.max(bonusEffectPercent ?? 0, ...percents) as 3 | 6 | 10;
        }
        if (/\[재련\]/.test(heading)) {
            const match = heading.match(/(\d+)\s*단계/);
            if (match) honingLevel = Number(match[1]);
        }
        if (/\[마력\s*주입\]/.test(heading)) {
            const match = heading.match(/\[마력\s*주입\]\s*([^\d]+?)\s*(\d+)\s*단계/);
            if (match) magicInfusionStage = `${match[1].trim()} ${match[2]}단계`;
        }
        if (/\[연마\]/.test(heading)) {
            const match = heading.match(/\[연마\]\s*(\d+)\s*단계/);
            if (match) refinementStage = Number(match[1]);
            const parsed = effects(value.Element_001);
            refinementEffects.push(...parsed.lines);
            refinementEffectColors.push(...parsed.colors);
        }
        if (/마력\s*주입\s*효과/.test(heading)) {
            const parsed = effects(value.Element_001);
            magicEffects.push(...parsed.lines);
            magicEffectColors.push(...parsed.colors);
        }
    }

    return {
        slot,
        icon: typeof item.Icon === 'string' ? item.Icon : '',
        name: typeof item.Name === 'string' ? text(item.Name) : '',
        grade: typeof item.Grade === 'string' ? item.Grade : '',
        itemLevel: itemLevel !== null && Number.isFinite(itemLevel) ? itemLevel : null,
        honingLevel,
        refinementStage,
        refinementEffects,
        magicEffects,
        magicInfusionStage,
        bonusEffectPercent,
        refinementEffectColors,
        magicEffectColors
    };
}

export function getAbilityItems(equipment: unknown): AbilityItem[] {
    if (!Array.isArray(equipment)) return [];
    const byType = new Map<string, Record<string, any>[]>();
    for (const item of equipment) {
        if (!item || typeof item !== 'object' || typeof item.Type !== 'string') continue;
        const group = byType.get(item.Type) ?? [];
        group.push(item);
        byType.set(item.Type, group);
    }
    const seen = new Map<string, number>();
    const result: AbilityItem[] = [];
    for (const type of slots) {
        const index = seen.get(type) ?? 0;
        seen.set(type, index + 1);
        const item = byType.get(type)?.[index];
        if (!item) continue;
        result.push(parseItem(item, type === '귀걸이' || type === '반지' ? `${type}${index + 1}` : type));
    }
    return result;
}
