import data from "@/data/characters/data.json";

import { ExpeditionCharacterInfo } from "../model/types";

// 캐릭터 검색 함수
export function handleSelectCharacter(nickname: string) {
    const params = new URLSearchParams(window.location.search);
    params.set("nickname", nickname);
    const newUrl = `${window.location.pathname}?${params.toString()}`;
    window.history.pushState({}, "", newUrl);
    window.location.href = newUrl; // 또는
    window.location.reload();
}

// 서버 종류 가져오기
export function getServerNames(expeditions: ExpeditionCharacterInfo[]) {
    const servers: string[] = [];
    for (const character of expeditions) {
        if (!servers.includes(character.server)) {
            servers.push(character.server);
        }
    }
    return servers;
}

// 전투력 구간에 맞는 배경 색상 가져오기
export function getBgColorByLevels(combatPower: number): string {
    for (const item of data.levels) {
        if (combatPower >= item.level) {
            return item.bg;
        }
    }
    return '';
}

// 해당 전투력 구간 캐릭터 수 반환 함수
export function getCountByLevel(combatPower: number, undoCombatPower: number, expeditions: ExpeditionCharacterInfo[]) {
    return expeditions.filter((character) => character.combatPower >= combatPower && character.combatPower < undoCombatPower).length;
}

// 해당 전투력에 맞는 색 반환 함수
export function getBorderColorByLevel(combatPower: number): string {
    for (const item of data.levels) {
        if (combatPower >= item.level) {
            return item.border;
        }
    }
    return '';
}
