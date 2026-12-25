import type { Boss, Difficulty } from "@/app/api/checklist/boss/route";

export type BossInfoMode = Difficulty['mode'];

export type BossInfoDifficulty = {
    name: string;
    items: Difficulty[];
    entryRequirement: number;
    gold: number;
    boundGold: number;
};

export type BossInfoSection = {
    mode: BossInfoMode;
    difficulties: BossInfoDifficulty[];
};

const modeOrder: BossInfoMode[] = ['party', 'companion', 'normal'];

function getRequirement(item: Difficulty, usesPartyModes: boolean): number {
    return usesPartyModes ? item.combatPower ?? 0 : item.level;
}

function getHighestRequirement(boss: Boss): number {
    const requirements = boss.difficulty
        .filter(item => boss.usesPartyModes ? item.mode === 'party' || item.mode === 'companion' : item.mode === 'normal')
        .map(item => getRequirement(item, boss.usesPartyModes === true))
        .filter(Number.isFinite);
    return requirements.length ? Math.max(...requirements) : -1;
}

export function sortBossesForInfo(bosses: Boss[]): Boss[] {
    return [...bosses].sort((a, b) =>
        Number(b.usesPartyModes === true) - Number(a.usesPartyModes === true)
        || getHighestRequirement(b) - getHighestRequirement(a)
        || a.name.localeCompare(b.name, 'ko')
    );
}

export function getBossInfoSections(boss: Boss): BossInfoSection[] {
    const modes = boss.usesPartyModes ? modeOrder.slice(0, 2) : modeOrder.slice(2);
    return modes.map(mode => {
        const byName = new Map<string, Difficulty[]>();
        for (const item of boss.difficulty) {
            if (item.mode !== mode) continue;
            const items = byName.get(item.difficulty) ?? [];
            items.push(item);
            byName.set(item.difficulty, items);
        }
        const difficulties = [...byName].map(([name, items]) => ({
            name,
            items: [...items].sort((a, b) => a.stage - b.stage),
            entryRequirement: Math.min(...items.map(item => getRequirement(item, boss.usesPartyModes === true))),
            gold: items.reduce((sum, item) => sum + item.gold, 0),
            boundGold: items.reduce((sum, item) => sum + item.boundGold, 0)
        }));
        difficulties.sort((a, b) => b.entryRequirement - a.entryRequirement || a.name.localeCompare(b.name, 'ko'));
        return { mode, difficulties };
    }).filter(section => section.difficulties.length > 0);
}
