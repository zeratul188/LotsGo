import { SetStateFn } from "@/utiils/utils";
import { addToast } from "@heroui/react";
import { load } from 'cheerio';
import { decrypt } from '@/utiils/crypto';
import type { LoginUser } from '../../store/loginSlice';
import data from "@/data/characters/data.json";
import { saveHistory, updateHistory } from "./history";
import type { Badge } from "../../api/administrator/badge/route";
import { CardData, CardPiece, CardSet, CharacterInfo, Equipment, ExpeditionCharacterInfo, Gem, Stat, StoneEffect, Title } from "../model/types";
import { getCharacterInfoByFile, toNumber } from "./characterInfo";
import { ReactNode, createElement } from "react";

export type CharacterFile = {
    profile: any, equipment: any[], gem: any[] | null, cards: any | null,
    stats: any[] | null, engraving: any[] | null, arkpassive: any | null,
    skills: any[] | null, collects: any[] | null, avatars: any[] | null, arkGrid: any | null
};

export type UpdateUI = {
    setDisable: SetStateFn<boolean>, setLoadingUpdate: SetStateFn<boolean>,
    setExpeditions: SetStateFn<ExpeditionCharacterInfo[]>, setCharacterInfo: SetStateFn<CharacterInfo | null>,
    setTitles: SetStateFn<string[]>, setAttackPieces: SetStateFn<CardPiece[]>,
    setSupportorPieces: SetStateFn<CardPiece[]>
};
export type UpdatePayload = { nickname: string | null, expeditions: ExpeditionCharacterInfo[], titles: string[], attackPieces: CardPiece[], supportorPieces: CardPiece[] };
export type LoadProfileUI = {
    setSearched: SetStateFn<boolean>, setLoading: SetStateFn<boolean>, setNickname: SetStateFn<string>,
    setNothing: SetStateFn<boolean>, setExpeditions: SetStateFn<ExpeditionCharacterInfo[]>,
    setBadge: SetStateFn<boolean>, setSavingProfile: SetStateFn<boolean>, setCharacterInfo: SetStateFn<CharacterInfo | null>,
    setTitles: SetStateFn<string[]>, setAttackPieces: SetStateFn<CardPiece[]>, setSupporterPieces: SetStateFn<CardPiece[]>
};

type Armory = Record<string, any>;
function cacheAge(date: unknown): number {
    const timestamp = date && typeof date === 'object' && 'seconds' in date
        ? Number((date as { seconds: number }).seconds) * 1000
        : new Date(date as string).getTime();
    return Date.now() - timestamp;
}
export function parseArmory(armory: Armory): CharacterInfo {
    const profile = armory?.ArmoryProfile;
    if (!profile?.CharacterName) throw new Error('캐릭터 프로필 정보가 없습니다.');
    const file: CharacterFile = {
        profile,
        equipment: Array.isArray(armory.ArmoryEquipment) ? armory.ArmoryEquipment : [],
        gem: Array.isArray(armory.ArmoryGem?.Gems) ? armory.ArmoryGem.Gems : null,
        cards: armory.ArmoryCard ?? null,
        stats: Array.isArray(profile.Stats) ? profile.Stats : [],
        engraving: Array.isArray(armory.ArmoryEngraving?.Effects) ? armory.ArmoryEngraving.Effects : Array.isArray(armory.ArmoryEngraving?.ArkPassiveEffects) ? armory.ArmoryEngraving.ArkPassiveEffects : [],
        arkpassive: armory.ArkPassive ?? null,
        skills: Array.isArray(armory.ArmorySkills) ? armory.ArmorySkills : [],
        collects: Array.isArray(armory.Collectibles) ? armory.Collectibles : [],
        avatars: Array.isArray(armory.ArmoryAvatars) ? armory.ArmoryAvatars : [],
        arkGrid: armory.ArkGrid ?? null
    };
    return getCharacterInfoByFile(file, toNumber(profile.CombatPower));
}

function getLostarkKey(): string | null {
    const stored = sessionStorage.getItem('user');
    const user: LoginUser | null = stored ? JSON.parse(stored) : null;
    return user?.apiKey ? decrypt(user.apiKey, process.env.NEXT_PUBLIC_SECRET_KEY ?? 'null') : null;
}

async function fetchLostark(nickname: string, code: number): Promise<any> {
    const key = getLostarkKey();
    const response = await fetch('/api/lostark', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ value: nickname, code, ...(key ? { key } : {}) })
    });
    if (!response.ok) throw new Error('로스트아크 API에서 캐릭터 정보를 불러오지 못했습니다.');
    return response.json();
}

async function fetchExpeditions(nickname: string): Promise<ExpeditionCharacterInfo[]> {
    const siblings = await fetchLostark(nickname, 0);
    if (!Array.isArray(siblings) || siblings.length === 0
        || siblings.some((item: any) => !item || typeof item.CharacterName !== 'string' || !item.CharacterName.trim())
        || new Set(siblings.map((item: any) => item.CharacterName)).size !== siblings.length
        || !siblings.some((item: any) => item.CharacterName === nickname)) {
        throw new Error('원정대 목록을 확인할 수 없습니다.');
    }
    return siblings.map((item: any) => ({
        nickname: item.CharacterName, job: item.CharacterClassName ?? '', server: item.ServerName ?? '',
        level: toNumber(item.ItemAvgLevel), combatPower: 0, type: 'attack'
    })).sort((a: ExpeditionCharacterInfo, b: ExpeditionCharacterInfo) => b.level - a.level);
}

async function loadArmory(nickname: string, forceRefresh: boolean, onFreshArmory?: (info: CharacterInfo) => void, previousExpeditions: ExpeditionCharacterInfo[] = []) {
    let fallbackExpeditions = previousExpeditions;
    if (!forceRefresh) {
        try {
            const response = await fetch(`/api/characters?nickname=${encodeURIComponent(nickname)}`);
            if (response.ok) {
                const cached = await response.json();
                if (Array.isArray(cached.expeditions)) fallbackExpeditions = cached.expeditions;
                const age = cacheAge(cached.date);
                if (cached.armory?.ArmoryProfile && Number.isFinite(age) && age >= 0 && age < 3 * 24 * 60 * 60 * 1000) {
                    const info = parseArmory(cached.armory);
                    return { info, expeditions: Array.isArray(cached.expeditions) ? cached.expeditions as ExpeditionCharacterInfo[] : [], saved: true };
                }
            }
        } catch { /* 캐시 조회 실패 시 API에서 갱신합니다. */ }
    }
    const armory = await fetchLostark(nickname, 5) as Armory;
    const characterInfo = parseArmory(armory);
    onFreshArmory?.(characterInfo);
    let expeditions: ExpeditionCharacterInfo[];
    try {
        expeditions = await fetchExpeditions(nickname);
    } catch {
        addToast({ title: '원정대 조회 실패', description: '최신 캐릭터 정보는 표시하지만 원정대 목록을 확인하지 못해 캐시를 저장하지 않았습니다.', color: 'warning' });
        return { info: characterInfo, expeditions: fallbackExpeditions, saved: false };
    }
    const profile = armory.ArmoryProfile;
    const currentCharacterIndex = expeditions.findIndex(item => item.nickname === nickname);
    const currentCharacter: ExpeditionCharacterInfo = {
        nickname: profile?.CharacterName ?? nickname,
        job: profile?.CharacterClassName ?? characterInfo.profile.className,
        server: profile?.ServerName ?? characterInfo.profile.server,
        level: toNumber(profile?.ItemAvgLevel),
        combatPower: toNumber(profile?.CombatPower),
        type: characterInfo.profile.characterType === 'supportor' ? 'supportor' : 'attack'
    };
    if (currentCharacterIndex >= 0) {
        expeditions[currentCharacterIndex] = currentCharacter;
        expeditions.sort((a, b) => b.level - a.level);
    } else if (profile?.CharacterName) {
        expeditions.push(currentCharacter);
        expeditions.sort((a, b) => b.level - a.level);
    }
    try {
        const key = getLostarkKey();
        const save = await fetch('/api/characters', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ nickname, armory, expeditions, ...(key ? { key } : {}) })
        });
        if (!save.ok) throw new Error('캐시 저장 실패');
        const saved = await save.json();
        if (Array.isArray(saved.expeditions)) {
            return { info: characterInfo, expeditions: saved.expeditions as ExpeditionCharacterInfo[], saved: true };
        }
    } catch {
        addToast({ title: '캐릭터 저장 실패', description: '최신 정보는 표시되지만 캐시에 저장하지 못했습니다.', color: 'warning' });
    }
    return { info: characterInfo, expeditions, saved: false };
}

function recordHistory(nickname: string, info: CharacterInfo, refresh: boolean) {
    const history = { nickname, job: info.profile.className, level: info.profile.itemLevel, server: info.profile.server, date: new Date() };
    if (refresh) updateHistory(history);
    else saveHistory(history);
}

export function useClickUpdate(ui: UpdateUI, payload: UpdatePayload) {
    return async () => {
        if (!payload.nickname) return false;
        ui.setLoadingUpdate(true);
        try {
            const { info, expeditions, saved } = await loadArmory(payload.nickname, true, ui.setCharacterInfo, payload.expeditions);
            ui.setCharacterInfo(info);
            ui.setExpeditions(expeditions);
            recordHistory(payload.nickname, info, true);
            if (saved) addToast({ title: '갱신 완료', description: '캐릭터 정보를 갱신했습니다.', color: 'success' });
            return saved;
        } catch (error) {
            addToast({ title: '갱신 오류', description: error instanceof Error ? error.message : '캐릭터를 불러오지 못했습니다.', color: 'danger' });
            return false;
        } finally { ui.setLoadingUpdate(false); }
    };
}

export function handleSearch(searchValue: string, setSearched: SetStateFn<boolean>, setLoading: SetStateFn<boolean>, setNickname: SetStateFn<string>) {
    const params = new URLSearchParams(window.location.search);
    params.set('nickname', searchValue);
    window.history.pushState({}, '', `${window.location.pathname}?${params.toString()}`);
    setNickname(searchValue); setSearched(true); setLoading(true);
}

export async function loadProfile(nickname: string, ui: LoadProfileUI, isCurrent: () => boolean = () => true) {
    ui.setLoading(true);
    ui.setBadge(false);
    try {
        const { info, expeditions } = await loadArmory(nickname, false, (freshInfo) => {
            if (!isCurrent()) return;
            ui.setSavingProfile(true);
            ui.setCharacterInfo(freshInfo);
            ui.setExpeditions([]);
            ui.setNothing(false);
            ui.setLoading(false);
        });
        if (!isCurrent()) return;
        try {
            const badgeRes = await fetch('/api/administrator/badge');
            if (badgeRes.ok) {
                const badges: Badge[] = await badgeRes.json();
                if (isCurrent()) ui.setBadge(badges.some(badge => badge.nickname === nickname));
            }
        } catch { /* 후원자 정보 조회 실패 시 기본 닉네임을 표시합니다. */ }
        if (!isCurrent()) return;
        ui.setExpeditions(expeditions);
        ui.setCharacterInfo(info);
        ui.setNothing(false);
        ui.setSearched(true);
        recordHistory(nickname, info, false);
    } catch (error) {
        if (!isCurrent()) return;
        ui.setCharacterInfo(null);
        ui.setNothing(true);
        addToast({ title: '조회 오류', description: error instanceof Error ? error.message : '캐릭터를 불러오지 못했습니다.', color: 'danger' });
    } finally {
        if (isCurrent()) {
            ui.setSavingProfile(false);
            ui.setLoading(false);
        }
    }
}
export function getTitleData(title: string): Title | undefined {
    return data.titles?.find(t => t.title === title);
}

// 장비 종류에 따른 값 반환 함수
export function getObjectByArmorType(list: Equipment[], type: string): any {
    const obj = list.find((item) => item.type === type);
    return obj;
}

// JSON 파싱 후 문자열 반환
export function getParsedText(parsedText: string | undefined) {
    if (parsedText) {
        const $ = load(parsedText);
        return $.text();
    }
    return '';
}

// 품질 별 색 반환
export function getColorByQuality(quality: number) {
    if (quality === 100) return 'bg-[#ff8000]'
    if (quality >= 90) return 'bg-[#a335ee]';
    if (quality >= 70) return 'bg-[#0070dd]';
    if (quality >= 40) return 'bg-[#1e8800]';
    if (quality >= 10) return 'bg-[#e23737]';
    return 'bg-[#6f6f6f]';
}

// 품질 별 색 반환
export function getTextColorByQuality(quality: number) {
    if (quality === 100) return 'text-[#ff8000]'
    if (quality >= 90) return 'text-[#a335ee]';
    if (quality >= 70) return 'text-[#0070dd]';
    if (quality >= 40) return 'text-[#1e8800]';
    if (quality >= 10) return 'text-[#e23737]';
    return 'text-[#6f6f6f]';
}

// 장비 종류에 따른 값 반환 함수
export function getListByArmorType(list: any[], type: string): any[] {
    const obj = list.filter((item) => item.Type === type);
    return obj;
}


// 악세 등급 표시
export type ItemGrade = {
    name: string,
    grade: string
}
export function getSmallGradeByAccessory(type: String, item: string) {
    const datas = data.accessory;
    let findItem = null;
    switch(type) {
        case "목걸이":
            findItem = datas.neck.find(dataItem => item.includes(dataItem.name));
            if (findItem) {
                let grade = 'none';
                if (item.includes(findItem.lg)) { grade = 'lg' }
                else if (item.includes(findItem.md)) { grade = 'md' }
                else if (item.includes(findItem.sm)) { grade = 'sm' }
                return {
                    name: findItem.small,
                    grade: grade
                }
            }
        case "귀걸이":
            findItem = datas.ear.find(dataItem => item.includes(dataItem.name) && ((item.includes('%') && dataItem.lg.includes('%')) || (!item.includes("%") && !dataItem.lg.includes('%'))));
            if (findItem) {
                let grade = 'none';
                if (item.includes(findItem.lg)) { grade = 'lg' }
                else if (item.includes(findItem.md)) { grade = 'md' }
                else if (item.includes(findItem.sm)) { grade = 'sm' }
                return {
                    name: findItem.small,
                    grade: grade
                }
            }
        case "반지":
            findItem = datas.pinger.find(dataItem => item.includes(dataItem.name));
            if (findItem) {
                let grade = 'none';
                if (item.includes(findItem.lg)) { grade = 'lg' }
                else if (item.includes(findItem.md)) { grade = 'md' }
                else if (item.includes(findItem.sm)) { grade = 'sm' }
                return {
                    name: findItem.small,
                    grade: grade
                }
            }
    }
    return {
        name: "null",
        grade: "none"
    }
}
function cleanText(text: string): string {
    text = text.replaceAll(/\r\n|\r|\n/g, '').replace(/\s+/g, '').replace(/(\d+\.\d)0%/, '$1%').replaceAll('몬스터', '적');
    text = text.replace(/(\d+\.\d{1,2})%/g, (_, num) => {
        const cleaned = parseFloat(num).toString(); // 숫자로 변환 후 문자열로
        return `${cleaned}%`;
    });
    return text;
}

// 팔찌 등급 표시
export function getSmallGradeByArm(item: string) {
    const datas = data.arms;
    const findItem = datas.find(dataItem => cleanText(item) === cleanText(dataItem.name))
    if (findItem) {
        let grade = 'none';
        switch(findItem.grade) {
            case '하':
                grade = 'sm';
                break;
            case '중':
                grade = 'md';
                break;
            case '상':
                grade = 'lg';
                break;
        }
        return {
            name: findItem.small,
            grade: grade
        }
    }
    return {
        name: "null",
        grade: "none"
    }
}

// 등급 별 문자 반환
export function getTextByGrade(grade: string): string {
    switch(grade) {
        case 'lg': return '상';
        case 'md': return '중';
        case 'sm': return '하';
    }
    return '-';
}

// 등급 별 이미지 SRC 반환
export function getSrcByGrade(grade: string): string {
    switch(grade) {
        case 'lg': return '/lg.png';
        case 'md': return '/md.png';
        case 'sm': return '/sm.png';
    }
    return '/noeffect.png';
}

// 등급 별 배경 색상 반환
export function getBgColorByGrade(grade: string): string {
    switch(grade) {
        case 'lg': return 'bg-[#f7890c]';
        case 'md': return 'bg-[#ae30e9]';
        case 'sm': return 'bg-[#1f88dd]';
    }
    return 'bg-[#808080]';
}

// 등급 별 글자 색상 반환
export function getTextColorByGrade(grade: string): string {
    switch(grade) {
        case 'lg': return 'text-[#f7890c]';
        case 'md': return 'text-[#ae30e9]';
        case 'sm': return 'text-[#1f88dd]';
    }
    return 'fadedtext';
}

// 등급 별 글자 색상 반환
export function getBorderByGrade(grade: string): string {
    switch(grade) {
        case 'lg': return 'border-[#f7890c] bg-[#f7890c]/10';
        case 'md': return 'border-[#ae30e9] bg-[#ae30e9]/10';
        case 'sm': return 'border-[#1f88dd] bg-[#1f88dd]/10';
    }
    return '';
}

//스톤 각인 가져오기
export function getStoneEffectInTooltip(parsed: any): StoneEffect[] {
    for (const key in parsed) {
        const element = parsed[key];
        const value = element?.value;

        const topStr = value?.Element_000?.topStr;
        if (typeof topStr === 'string' && topStr.includes("무작위 각인 효과")) {
            const effects: StoneEffect[] = [];
            const stone1Element = value?.Element_000?.contentStr?.Element_000?.contentStr;
            const stone1 = getParsedText(stone1Element);
            effects.push({
                name: stone1.split('Lv.')[0].replaceAll('[', '').replaceAll(']', ''),
                level: Number(stone1.split('Lv.')[1])
            });
            const stone2Element = value?.Element_000?.contentStr?.Element_001?.contentStr;
            const stone2 = getParsedText(stone2Element);
            effects.push({
                name: stone2.split('Lv.')[0].replaceAll('[', '').replaceAll(']', ''),
                level: Number(stone2.split('Lv.')[1])
            });
            const stone3Element = value?.Element_000?.contentStr?.Element_002?.contentStr;
            const stone3 = getParsedText(stone3Element);
            effects.push({
                name: stone3.split('Lv.')[0].replaceAll('[', '').replaceAll(']', ''),
                level: Number(stone3.split('Lv.')[1])
            });
            return effects;
        }
    }
    return [];
}

// index 기반으로 정해진 slot의 보석 가져오기
export function getGemByIndex(gems: Gem[], index: number): Gem | null {
    const gem = gems.find(gem => gem.slot === index);
    if (gem) {
        return gem;
    } else {
        return null;
    }
}

// 보석 이름 간략히 조절
export function getGemSimpleTailName(gem: Gem | null): string {
    if (gem) {
        const name = typeof gem.name === 'string' ? gem.name : '';
        const tail = (name.split('레벨 ')[1] ?? name).replaceAll('의 보석', '').replaceAll(' (귀속)', '');
        return tail;
    }
    return '';
}

// 겁화/멸화 개수 가져오기
export function getCountAtkGems(gems: Gem[]): number {
    let count = 0;
    for (const gem of gems) {
        if (gem.skillStr.includes('피해') || gem.skillStr.includes('지원')) {
            count++;
        }
    }
    return count;
}

// 겁화/멸화 개수 가져오기
export function getCountDekGems(gems: Gem[]): number {
    let count = 0;
    for (const gem of gems) {
        if (gem.skillStr.includes('재사용 대기시간')) {
            count++;
        }
    }
    return count;
}

// 카드 이미지 안 각성 보석 이미지 반환 함수
export function getUrlGemInImage(count: number): string {
    const urls: string[] = [
        '/character/card/card0.png',
        '/character/card/card1.png',
        '/character/card/card2.png',
        '/character/card/card3.png',
        '/character/card/card4.png',
        '/character/card/card5.png'
    ]
    return urls[count];
}

// index 기반으로 정해진 slot의 보석 가져오기
export function getCardByIndex(cards: CardData[], index: number): CardData | null {
    const card = cards.find(card => card.slot === index);
    if (card) {
        return card;
    } else {
        return null;
    }
}

// 적용된 카드 세트 효과 목록 출력
export function getCardSetNames(cardSet: CardSet[], cards: CardData[]): string {
    let resultStr = "";
    for (const sets of cardSet) {
        let str = '';
        let cardSumGems = 0;
        for (const index of sets.slots) {
            const card = cards.find(item => item.slot === index);
            if (card) {
                cardSumGems += card.count;
            }
        }
        for (const item of sets.items) {
            if (item.isEnable && cardSumGems >= item.enableCount) {
                str = item.name;
            }
        }
        if (resultStr !== '') resultStr += ', ';
        resultStr += str;
    }
    return resultStr;
}

// 적용된 카드 세트의 각성 개수 반환 함수
export function getCardGems(sets: CardSet, cards: CardData[]): number {
    let cardSumGems = 0;
    for (const index of sets.slots) {
        const card = cards.find(item => item.slot === index);
        if (card) {
            cardSumGems += card.count;
        }
    }
    return cardSumGems;
}

// 총 스택 반환 함수 - 공격력, 최생 제외
export function getSumStat(stat: Stat[]): number {
    let sum = 0;
    const filterdStats = stat.filter(item => item.type !== '공격력' && item.type !== '최대 생명력');
    for (const item of filterdStats) {
        sum += item.value;
    }
    return sum;
}

// 원하는 종류의 스택 반환 함수
export function getStatByType(stat: Stat[], type: string): Stat | undefined {
    return stat.find(item => item.type === type);
}

// 악세 기본 효과 문자열에서 힘, 민첩, 지능 수치와 옵션 범위 퍼센트를 계산한다.
export function getAccessoryStatSummary(equip: any, defaultEffectText: string) {
    const statMatch = defaultEffectText.match(/(?:힘|민첩|지능)\s*\+?\s*([\d,]+)/);
    const statValue = statMatch ? Number(statMatch[1].replaceAll(',', '')) : null;

    if (!statValue) {
        return null;
    }

    const accessoryOptionData = data.accessoryOption.find((option) =>
        option.names.some((name) => equip.name.includes(name))
    );
    const optionKey =
        equip.type === '목걸이' ? 'neck' :
        equip.type === '귀걸이' ? 'ear' :
        equip.type === '반지' ? 'ring' :
        null;

    if (!accessoryOptionData || !optionKey) {
        return { statValue, percentValue: null, percentText: null };
    }

    const levelData = accessoryOptionData[optionKey].find((option) => option.level === equip.items.length);

    if (!levelData || levelData.max <= levelData.min) {
        return { statValue, percentValue: null, percentText: null };
    }

    const percent = Math.min(
        100,
        Math.max(0, ((statValue - levelData.min) / (levelData.max - levelData.min)) * 100)
    );

    return {
        statValue,
        percentValue: percent,
        percentText: `${percent.toFixed(2)}%`
    };
}

// 힘, 민첩, 지능 퍼센트 구간에 맞는 글자색 클래스를 반환한다.
export function getAccessoryStatPercentColor(percent: number | null) {
    if (percent === null) return "";
    if (percent >= 100) return "text-orange-600 dark:text-orange-400";
    if (percent >= 90) return "text-violet-700 dark:text-violet-400";
    if (percent >= 70) return "text-blue-700 dark:text-blue-400";
    if (percent >= 40) return "text-green-700 dark:text-green-400";
    if (percent >= 20) return "text-yellow-700 dark:text-yellow-300";
    return "text-red-700 dark:text-red-400";
}

// 특성에 따른 동그라미 색상
export function getBackgroundColorByStat(type: string): string {
    switch(type) {
        case '신속':
            return 'bg-blue-500';
        case '치명':
            return 'bg-red-500';
        case '특화':
            return 'bg-purple-500';
        case '제압':
            return 'bg-neutral-500';
        case '숙련':
            return 'bg-yellow-500';
        case '인내':
            return 'bg-green-500';
        case '기량':
            return 'bg-green-500';
    }
    return 'bg-black';
}

// 특성에 따른 글자 색상
export function getTextColorByStat(type: string): string {
    switch(type) {
        case '신속':
            return 'text-blue-500';
        case '치명':
            return 'text-red-500';
        case '특화':
            return 'text-purple-500';
        case '제압':
            return 'text-neutral-500';
        case '숙련':
            return 'text-yellow-500';
        case '인내':
            return 'text-green-500';
        case '기량':
            return 'text-green-500';
    }
    return 'bg-black';
}

// 특성 위치에 따른 가로길이 반환
export function getWidthByStat(stat: Stat[], index: number): number {
    let sum = getSumStat(stat);
    for (let i = 0; i < index; i++) {
        sum -= stat[i].value;
    }
    return sum;
}

// 아크패시브 별 프로그레스 색상 가져오기
export function getColorProgressArkpassive(type: string): "warning" | "primary" | "success" | "default" {
    switch(type) {
        case '진화': return "warning";
        case '깨달음': return "primary";
        case '도약': return "success";
    }
    return 'default';
}

// 아크패시브 타입 별 글자 색 반환 함수
export function getColorByType(type: string): string {
    switch(type) {
        case '진화':
            return 'text-[#7e733e] dark:text-[#d8c34a]';
        case '깨달음':
            return 'text-[#228a8a] dark:text-[#41d1eb]';
        case '도약':
            return 'text-[#20722b] dark:text-[#41eb58]';
    }   
    return '';
}

// 아크패시브 전투력 관련 딜러인지 폿인지 여부 가져오기
export function getCharacterType(arkpassive: any | null): string {
    if (arkpassive) {
        if (typeof arkpassive.Title === 'string' && data.arkType.includes(arkpassive.Title)) {
            return 'supportor';
        }
        const dataEffects = Array.isArray(arkpassive.Effects) ? arkpassive.Effects : [];
        for (const effect of dataEffects) {
            const description = getParsedText(effect.Description);
            const name = (description.split('티어 ')[1] ?? '').split(' Lv.')[0];
            if (effect.Name === '깨달음') {
                if (data.arkType.includes(name)) {
                    return "supportor";
                }
            }
        }
    }
    return 'attack';
}

// 각인 이미지 링크 가져오기
export function getEngravingSrcByName(name: string): string {
    const obj = data.engravings.find(item => item.name === name);
    if (obj) {
        return obj.url;
    }
    return "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' rx='12' fill='%23e5e7eb'/%3E%3Cpath d='M32 18c-5.5 0-10 3.7-10 8.8h6c0-1.9 1.7-3.4 4-3.4s4 1.4 4 3.2c0 1.7-1 2.7-3.7 4.4-3.5 2.1-6.3 4.5-6.3 9.5v1.5h6v-1c0-2.4 1-3.5 4.1-5.4 3.2-2 5.9-4.4 5.9-9 0-5.4-4.6-8.6-10-8.6Zm-3 29v6h6v-6h-6Z' fill='%236b7280'/%3E%3C/svg%3E";
}

// 각인서 레벨에 따른 보석 반복 메시지 반환
export function printEngravingLevel(level: number): string {
    switch(level) {
        case 1: return '◆◇◇◇';
        case 2: return '◆◆◇◇';
        case 3: return '◆◆◆◇';
        case 4: return '◆◆◆◆';
    }
    return '◇◇◇◇';
}

// 아크패시브 설명 문자열에서 '랭크', '레벨'만 작은 보조 텍스트 스타일로 분리한다.
export function renderArkPassiveDescription(description?: string): ReactNode {
    if (!description) return '미개방';

    return description
        .split(/(랭크|레벨)/)
        .filter(Boolean)
        .map((part, index) =>
            part === '랭크' || part === '레벨'
                ? createElement('span', { key: index, className: "align-baseline text-[10px] leading-none fadedtext" }, part)
                : part
        );
}

// 명예 진행값 반환
export function getProgressValueByHonor(honorPoint: number): number {
    if (honorPoint >= 100 && honorPoint < 300) return honorPoint - 100;
    else if (honorPoint >= 300 && honorPoint < 500) return honorPoint - 300;
    else if (honorPoint >= 500 && honorPoint < 1000) return honorPoint - 500;
    return honorPoint;
}

// 명예 최댓값 반환
export function getProgressMaxByHonor(honorPoint: number): number {
    if (honorPoint < 100) return 100;
    else if (honorPoint >= 100 && honorPoint < 300) return 200;
    else if (honorPoint >= 300 && honorPoint < 500) return 200;
    return 500;
}

// 명예 색상 반환
export function getProgressColorByHonor(honorPoint: number): "default" | "success" | "primary" | "secondary" | "warning" {
    if (honorPoint < 100) return "default";
    else if (honorPoint >= 100 && honorPoint < 300) return "success";
    else if (honorPoint >= 300 && honorPoint < 500) return "primary";
    else if (honorPoint >= 500 && honorPoint < 1000) return "secondary"
    return "warning";
}

// 다음 명예까지 남은 포인트 반환 함수
export function getRemainHonor(honorPoint: number): number {
    if (honorPoint < 100) return 100 - honorPoint;
    else if (honorPoint >= 100 && honorPoint < 300) return 300 - honorPoint;
    else if (honorPoint >= 300 && honorPoint < 500) return 500 - honorPoint;
    else if (honorPoint >= 500 && honorPoint < 1000) return 1000 - honorPoint;
    return 0;
}
