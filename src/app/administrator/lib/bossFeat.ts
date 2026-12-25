import type { SetStateFn } from "@/utiils/utils";
import type { Boss, Difficulty } from "../model/types";
import { addToast } from "@heroui/react";

export type DifficultyMode = 'normal' | 'companion' | 'party';
export const difficultyOptions = ['싱글', '노말', '하드', '마스터', '나이트메어', '더퍼스트'] as const;

async function authorizedBossRequest(method: 'GET' | 'POST', body?: Record<string, unknown>) {
    let token = sessionStorage.getItem('token');
    if (!token) throw new Error('로그인 토큰이 없습니다. 다시 로그인해주세요.');
    const request = (accessToken: string) => fetch(method === 'GET' ? '/api/checklist/boss?view=admin' : '/api/checklist/boss', {
        method,
        headers: { Authorization: `Bearer ${accessToken}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
        credentials: 'include',
        cache: 'no-store',
        ...(body ? { body: JSON.stringify(body) } : {})
    });
    let response = await request(token);
    if (response.status === 401) {
        const refreshed = await fetch('/api/auth/refresh', { method: 'POST', credentials: 'include' });
        const data = await refreshed.json().catch(() => null);
        if (refreshed.ok && typeof data?.accessToken === 'string') {
            const refreshedToken: string = data.accessToken;
            sessionStorage.setItem('token', refreshedToken);
            response = await request(refreshedToken);
        }
    }
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error ?? '콘텐츠 데이터를 처리하지 못했습니다.');
    return result;
}

export async function loadBoss(setLoading: SetStateFn<boolean>, setBoss: SetStateFn<Boss[]>) {
    try {
        const bosses = await authorizedBossRequest('GET') as Boss[];
        setBoss(bosses);
    } catch (error) {
        addToast({ title: '데이터 로딩 오류', description: error instanceof Error ? error.message : '콘텐츠를 불러오지 못했습니다.', color: 'danger' });
    } finally {
        setLoading(false);
    }
}

export async function clearLegacyDifficulties(): Promise<number> {
    const result = await authorizedBossRequest('POST', { type: 'clear-legacy-difficulties' });
    return result.clearedCount;
}

export function makeDifficulty(mode: DifficultyMode): Difficulty {
    return { difficulty: '', stage: 0, level: 0, combatPower: 0, mode, isBiweekly: false, gold: 0, boundGold: 0, bonus: 0, isOnce: false };
}

function validateInputs(inputs: Difficulty[], usesPartyModes: boolean): string | null {
    const modes: DifficultyMode[] = usesPartyModes ? ['companion', 'party'] : ['normal'];
    if (modes.some(mode => !inputs.some(input => (input.mode ?? 'normal') === mode))) return usesPartyModes ? '동료와 파티에 각각 난이도·관문을 하나 이상 추가해주세요.' : '난이도·관문을 하나 이상 추가해주세요.';
    const seen = new Set<string>();
    for (const input of inputs) {
        const mode = input.mode ?? 'normal';
        if (!modes.includes(mode)) return '현재 콘텐츠 모드와 다른 난이도 항목이 있습니다.';
        if (!difficultyOptions.includes(input.difficulty as typeof difficultyOptions[number])) return '난이도를 선택해주세요.';
        const stage = Number(input.stage);
        if (!Number.isFinite(stage) || !Number.isInteger(stage) || stage < 1) return '관문은 1 이상의 정수로 입력해주세요.';
        const condition = mode === 'normal' ? input.level : input.combatPower;
        if (typeof condition !== 'number' || !Number.isFinite(condition) || condition < 0 || (mode === 'normal' ? !Number.isInteger(condition) : Math.abs(condition * 100 - Math.round(condition * 100)) > 1e-8)) return mode === 'normal' ? '입장 가능 레벨을 정수로 입력해주세요.' : '전투력을 소수점 둘째 자리까지 입력해주세요.';
        if ([input.gold, input.boundGold, input.bonus].some(value => !Number.isFinite(value) || value < 0)) return '골드 금액을 0 이상으로 입력해주세요.';
        const key = `${mode}:${input.difficulty}:${stage}`;
        if (seen.has(key)) return '같은 모드·난이도·관문이 중복되었습니다.';
        seen.add(key);
    }
    return null;
}

function normalizeScreenName(value: string): string {
    return value.normalize('NFKC').replace(/[^0-9A-Za-z가-힣]/g, '').toLowerCase();
}

export async function saveBoss(
    fields: { inputName: string, inputSimple: string, inputScreenNames: string, inputMax: number, usesPartyModes: boolean, inputs: Difficulty[] },
    boss: Boss[], setBoss: SetStateFn<Boss[]>, editId?: string
): Promise<boolean> {
    const { inputName, inputSimple, inputScreenNames, inputMax, usesPartyModes, inputs } = fields;
    const screenNames = Array.from(new Set(inputScreenNames.split(/[\n,]/).map(name => name.trim()).filter(Boolean)));
    const error = !inputName.trim() ? '콘텐츠 명을 입력해주세요.' : !Number.isInteger(inputMax) || inputMax < 0 ? '최대 인원을 확인해주세요.' : validateInputs(inputs, usesPartyModes);
    if (error) { addToast({ title: '입력값 확인', description: error, color: 'danger' }); return false; }
    const normalizedNames = screenNames.map(normalizeScreenName);
    if (boss.some(item => item.id !== editId && (item.screenNames ?? []).some(name => normalizedNames.includes(normalizeScreenName(name))))) {
        addToast({ title: '중복된 화면 표시 이름', description: '다른 콘텐츠에서 이미 사용 중인 화면 표시 이름이 있습니다.', color: 'danger' });
        return false;
    }
    try {
        const normalizedInputs = inputs.map(input => ({ ...input, stage: Number(input.stage) }));
        const result = await authorizedBossRequest('POST', { type: editId ? 'edit' : 'add', ...(editId ? { id: editId } : {}), inputName, inputSimple, inputMax, screenNames, usesPartyModes, inputs: normalizedInputs });
        const id = editId ?? result.id;
        if (!id) throw new Error('저장된 콘텐츠 ID를 확인할 수 없습니다.');
        const updated: Boss = { id, name: inputName.trim(), simple: inputSimple.trim(), screenNames, max: inputMax, usesPartyModes, difficulty: normalizedInputs };
        setBoss(previous => editId ? previous.map(item => item.id === editId ? updated : item) : [...previous, updated]);
        addToast({ title: editId ? '데이터 수정 완료' : '데이터 저장 완료', description: `"${inputName}" 콘텐츠를 저장했습니다.`, color: 'success' });
        return true;
    } catch (error) {
        addToast({ title: '데이터 저장 오류', description: error instanceof Error ? error.message : '콘텐츠를 저장하지 못했습니다.', color: 'danger' });
        return false;
    }
}

export async function onClickRemove(id: string, setBoss: SetStateFn<Boss[]>) {
    if (!confirm('데이터를 삭제하면 되돌릴 수 없습니다. 정말 데이터를 삭제하시겠습니까?')) return;
    try {
        await authorizedBossRequest('POST', { type: 'remove', id });
        setBoss(previous => previous.filter(item => item.id !== id));
        addToast({ title: '데이터 삭제 완료', color: 'success' });
    } catch (error) {
        addToast({ title: '데이터 삭제 오류', description: error instanceof Error ? error.message : '콘텐츠를 삭제하지 못했습니다.', color: 'danger' });
    }
}
