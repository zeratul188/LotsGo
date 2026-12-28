export const GEM_LEVELS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] as const;

export type GemLevel = typeof GEM_LEVELS[number];

export type GemPrice = {
    price: number | null;
    icon: string | null;
    grade: string | null;
    name: string | null;
};

export type GemPriceData = {
    version: 2;
    updatedAt: number;
    levels: Record<string, GemPrice>;
};

export const EMPTY_GEM_PRICE: GemPrice = {
    price: null,
    icon: null,
    grade: null,
    name: null
};

export function gemNameForLevel(level: number): string {
    return `${level}레벨 ${level <= 10 ? '광휘' : '성휘'}의 보석`;
}

export function hasGemPrices(data: GemPriceData | null): data is GemPriceData {
    return data !== null && GEM_LEVELS.some(level => {
        const price = data.levels[String(level)]?.price;
        return typeof price === 'number' && Number.isFinite(price) && price > 0;
    });
}

function normalizePrice(value: unknown): number | null {
    if (typeof value !== 'number') return null;
    const price = value;
    return Number.isFinite(price) && price > 0 ? price : null;
}

function normalizeGemPrice(value: unknown): GemPrice {
    if (!value || typeof value !== 'object') {
        return { ...EMPTY_GEM_PRICE };
    }

    const item = value as Record<string, unknown>;
    return {
        price: normalizePrice(item.price),
        icon: typeof item.icon === 'string' ? item.icon : null,
        grade: typeof item.grade === 'string' ? item.grade : null,
        name: typeof item.name === 'string' ? item.name : null
    };
}

export function normalizeGemPriceData(value: unknown): GemPriceData | null {
    if (!value || typeof value !== 'object') return null;

    const data = value as Record<string, unknown>;
    const updatedAt = Number(data.updatedAt);
    if (data.version !== 2 || !Number.isFinite(updatedAt) || updatedAt <= 0
        || !data.levels || typeof data.levels !== 'object') {
        return null;
    }

    const sourceLevels = data.levels as Record<string, unknown>;
    const levels: Record<string, GemPrice> = {};

    for (const level of GEM_LEVELS) {
        const source = sourceLevels[String(level)];
        levels[String(level)] = normalizeGemPrice(source);
    }

    return { version: 2, updatedAt, levels };
}
