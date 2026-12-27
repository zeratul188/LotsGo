import axios from 'axios';
import {
    EMPTY_GEM_PRICE,
    GEM_LEVELS,
    GemPriceData,
    GemPrice,
    gemNameForLevel
} from '../model/types';

const LOSTARK_MARKET_URL = 'https://developer-lostark.game.onstove.com/markets/items';
const GEM_CATEGORY_CODE = 210000;

type AuctionItem = {
    Name?: string;
    Icon?: string;
    Grade?: string;
    CurrentMinPrice?: number;
};

type AuctionResponse = {
    Items?: AuctionItem[];
};

function getLowerPrice(current: GemPrice, item: AuctionItem): GemPrice {
    const price = Number(item.CurrentMinPrice);
    if (!Number.isFinite(price) || price <= 0) return current;
    if (current.price !== null && current.price <= price) return current;

    return {
        price,
        icon: typeof item.Icon === 'string' ? item.Icon : null,
        grade: typeof item.Grade === 'string' ? item.Grade : null,
        name: typeof item.Name === 'string' ? item.Name : null
    };
}

async function loadGemMarketPrice(apiKey: string, level: number): Promise<GemPrice> {
    const canonicalName = gemNameForLevel(level);
    const response = await axios.post<AuctionResponse>(
        LOSTARK_MARKET_URL,
        {
            Sort: 'CURRENT_MIN_PRICE',
            CategoryCode: GEM_CATEGORY_CODE,
            ItemName: canonicalName,
            PageNo: 1,
            SortCondition: 'ASC'
        },
        {
            headers: {
                Authorization: `Bearer ${apiKey}`,
                Accept: 'application/json',
                'Content-Type': 'application/json'
            },
            timeout: 15000
        }
    );

    let result: GemPrice = { ...EMPTY_GEM_PRICE, name: canonicalName };
    for (const item of response.data.Items ?? []) {
        if (item.Name !== canonicalName) continue;
        result = getLowerPrice(result, item);
    }

    return result;
}

export async function loadGemPriceData(apiKey: string): Promise<GemPriceData> {
    const entries = await Promise.all(
        GEM_LEVELS.map(async (level) => {
            return [String(level), await loadGemMarketPrice(apiKey, level)] as const;
        })
    );

    const levels = Object.fromEntries(entries);
    return {
        version: 2,
        updatedAt: Date.now(),
        levels
    };
}
