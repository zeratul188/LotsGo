'use client'
import { addToast, Button, Card, CardBody, CardFooter, CardHeader, Divider, Input, Modal, ModalBody, ModalContent, ModalFooter, ModalHeader, NumberInput, Select, SelectItem, Switch, Table, TableBody, TableCell, TableColumn, TableHeader, TableRow, Textarea, useDisclosure } from '@heroui/react';
import { useEffect, useState } from 'react';
import { EmptyComponent, LoadingComponent } from '../../UtilsCompnents';
import type { Boss, Difficulty } from '../model/types';
import { clearLegacyDifficulties, difficultyOptions, loadBoss, makeDifficulty, onClickRemove, saveBoss, type DifficultyMode } from '../lib/bossFeat';

const fieldClassNames = {
    inputWrapper: 'border-default-200 bg-default-50 shadow-none data-[hover=true]:border-primary/50 dark:border-white/10 dark:bg-white/[0.04]',
    label: 'font-medium text-default-600'
};
const modalClassNames = {
    backdrop: 'bg-black/60 backdrop-blur-sm',
    base: 'border border-default-200 bg-white shadow-2xl dark:border-white/10 dark:bg-[#171717]',
    header: 'border-b border-default-200 px-5 py-4 dark:border-white/10',
    body: 'gap-4 px-5 py-5',
    footer: 'border-t border-default-200 px-5 py-4 dark:border-white/10'
};
const modeLabel: Record<DifficultyMode, string> = { normal: '일반', companion: '동료', party: '파티' };

export default function Checklist() {
    const [isLoading, setLoading] = useState(true);
    const [boss, setBoss] = useState<Boss[]>([]);
    const { isOpen, onOpen, onOpenChange } = useDisclosure();
    const [editId, setEditId] = useState<string | undefined>();
    const [inputName, setInputName] = useState('');
    const [inputSimple, setInputSimple] = useState('');
    const [inputScreenNames, setInputScreenNames] = useState('');
    const [inputMax, setInputMax] = useState(0);
    const [usesPartyModes, setUsesPartyModes] = useState(false);
    const [inputs, setInputs] = useState<Difficulty[]>([]);
    const [isSaving, setSaving] = useState(false);
    const [isClearingLegacy, setClearingLegacy] = useState(false);
    const legacyCount = boss.filter(item => item.hasLegacyDifficulty).length;

    useEffect(() => { void loadBoss(setLoading, setBoss); }, []);
    const reset = () => {
        setEditId(undefined); setInputName(''); setInputSimple(''); setInputScreenNames('');
        setInputMax(0); setUsesPartyModes(false); setInputs([]);
    };
    const edit = (item: Boss) => {
        setEditId(item.id); setInputName(item.name); setInputSimple(item.simple);
        setInputScreenNames((item.screenNames ?? []).join('\n')); setInputMax(item.max);
        setUsesPartyModes(item.usesPartyModes === true);
        setInputs((item.difficulty ?? []).map(row => ({ ...row, mode: row.mode ?? 'normal' })));
        onOpen();
    };
    const setMode = (enabled: boolean) => {
        setUsesPartyModes(enabled);
        setInputs([]);
    };
    const addRow = (mode: DifficultyMode) => setInputs(previous => [...previous, makeDifficulty(mode)]);
    const updateRow = (index: number, change: Partial<Difficulty>) => setInputs(previous => previous.map((row, i) => i === index ? { ...row, ...change } : row));
    const moveRow = (index: number, direction: -1 | 1) => {
        const mode = inputs[index].mode ?? 'normal';
        const modeIndices = inputs.flatMap((row, rowIndex) => (row.mode ?? 'normal') === mode ? [rowIndex] : []);
        const position = modeIndices.indexOf(index);
        const target = modeIndices[position + direction];
        if (target === undefined) return;
        setInputs(previous => {
            const next = [...previous];
            [next[index], next[target]] = [next[target], next[index]];
            return next;
        });
    };
    const submit = async (close: () => void) => {
        setSaving(true);
        try {
            const saved = await saveBoss({ inputName, inputSimple, inputScreenNames, inputMax, usesPartyModes, inputs }, boss, setBoss, editId);
            if (saved) close();
        } finally { setSaving(false); }
    };
    const clearLegacy = async () => {
        if (!confirm(`기존 난이도가 남은 콘텐츠 ${legacyCount}개의 난이도 배열을 비우시겠습니까? 콘텐츠 이름·화면 인식 이름·최대 인원은 유지됩니다. 기존 난이도 데이터는 서버에 백업되지만, 화면에서는 되돌릴 수 없습니다.`)) return;
        setClearingLegacy(true);
        try {
            const clearedCount = await clearLegacyDifficulties();
            addToast({ title: '기존 난이도 정리 완료', description: `${clearedCount}개 콘텐츠의 난이도를 비웠습니다.`, color: 'success' });
        } catch (error) {
            addToast({ title: '기존 난이도 정리 오류', description: `일부 콘텐츠가 정리되었을 수 있어 목록을 새로 불러옵니다. ${error instanceof Error ? error.message : '다시 시도해주세요.'}`, color: 'danger' });
        } finally {
            setLoading(true);
            await loadBoss(setLoading, setBoss);
            setClearingLegacy(false);
        }
    };
    const renderRows = (mode: DifficultyMode) => {
        const rows = inputs.map((row, index) => ({ row, index })).filter(({ row }) => (row.mode ?? 'normal') === mode);
        return <section key={mode} className="space-y-3" aria-label={`${modeLabel[mode]} 난이도`}>
            <div className="flex items-center justify-between gap-2">
                <div><h3 className="font-bold">{usesPartyModes ? modeLabel[mode] : '난이도 및 보상'}</h3><p className="text-xs text-default-500">난이도와 관문별 입장 조건·보상을 입력하세요.</p></div>
                <Button size="sm" color="primary" variant="flat" radius="lg" onPress={() => addRow(mode)}>난이도 추가</Button>
            </div>
            {rows.length === 0 && <p className="rounded-xl border border-dashed border-default-300 p-4 text-sm text-default-500 dark:border-white/20">등록된 난이도가 없습니다.</p>}
            {rows.map(({ row, index }, position) => <div key={index} className="rounded-2xl border border-default-200 bg-white p-4 dark:border-white/10 dark:bg-white/[0.03]">
                <div className="flex flex-wrap items-center gap-2">
                    <span className="grow text-sm font-bold">{modeLabel[mode]} 난이도 {position + 1}</span>
                    <Button size="sm" variant="flat" isDisabled={position === 0} aria-label={`${modeLabel[mode]} ${position + 1}번 항목 위로 이동`} onPress={() => moveRow(index, -1)}>↑ 위로</Button>
                    <Button size="sm" variant="flat" isDisabled={position === rows.length - 1} aria-label={`${modeLabel[mode]} ${position + 1}번 항목 아래로 이동`} onPress={() => moveRow(index, 1)}>↓ 아래로</Button>
                    <Button size="sm" color="danger" variant="light" onPress={() => setInputs(previous => previous.filter((_, i) => i !== index))}>항목 삭제</Button>
                </div>
                <div className="mt-3 grid grid-cols-1 items-end gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    <Select label="난이도" labelPlacement="outside" selectedKeys={row.difficulty ? [row.difficulty] : []} variant="bordered" classNames={fieldClassNames} onSelectionChange={keys => updateRow(index, { difficulty: String(Array.from(keys)[0] ?? '') })}>
                        {difficultyOptions.map(value => <SelectItem key={value}>{value}</SelectItem>)}
                    </Select>
                    {mode === 'normal' ? <NumberInput label="입장 가능 레벨" labelPlacement="outside" minValue={0} step={1} value={row.level} variant="bordered" classNames={fieldClassNames} onValueChange={value => updateRow(index, { level: value })}/> : <NumberInput label="입장 전투력" labelPlacement="outside" minValue={0} step={0.01} value={row.combatPower ?? 0} variant="bordered" classNames={fieldClassNames} onValueChange={value => updateRow(index, { combatPower: value })}/>}
                    <Input label="관문" labelPlacement="outside" type="number" min={1} max={20} step={1} value={String(row.stage || '')} variant="bordered" classNames={fieldClassNames} onValueChange={value => updateRow(index, { stage: value === '' ? 0 : Number(value) })}/>
                    <NumberInput label="획득 골드" labelPlacement="outside" minValue={0} step={1} value={row.gold} variant="bordered" classNames={fieldClassNames} onValueChange={value => updateRow(index, { gold: value })}/>
                    <NumberInput label="귀속 골드" labelPlacement="outside" minValue={0} step={1} value={row.boundGold} variant="bordered" classNames={fieldClassNames} onValueChange={value => updateRow(index, { boundGold: value })}/>
                    <NumberInput label="더보기 골드" labelPlacement="outside" minValue={0} step={1} value={row.bonus} variant="bordered" classNames={fieldClassNames} onValueChange={value => updateRow(index, { bonus: value })}/>
                    <div className="flex flex-wrap gap-5 rounded-xl bg-default-50 px-3 py-3 dark:bg-white/[0.04] sm:col-span-2 lg:col-span-3">
                        <Switch size="sm" color="primary" isSelected={row.isBiweekly} onValueChange={value => updateRow(index, { isBiweekly: value })}>격주 콘텐츠</Switch>
                        <Switch size="sm" color="primary" isSelected={row.isOnce} onValueChange={value => updateRow(index, { isOnce: value })}>원정대 1회</Switch>
                    </div>
                </div>
            </div>)}
        </section>;
    };

    return <>
        <div className="w-full">
            {isLoading ? <LoadingComponent heightStyle="h-[calc(100vh-105px)]"/> : <div className="min-h-[calc(100vh-180px)] w-full">
                <div className="mb-5 flex flex-col gap-4 rounded-2xl border border-default-200 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-[#171717] sm:flex-row sm:items-center">
                    <div className="grow"><h2 className="text-xl font-bold">레이드 콘텐츠</h2><p className="mt-1 text-sm text-default-500">체크리스트에서 사용하는 난이도, 관문, 골드 보상을 관리합니다.</p></div>
                    <div className="flex flex-wrap items-center gap-3"><span className="rounded-full bg-primary/10 px-3 py-1.5 text-sm font-bold text-primary">총 {boss.length}개</span>{legacyCount > 0 && <Button color="warning" variant="flat" radius="lg" isLoading={isClearingLegacy} onPress={() => void clearLegacy()}>기존 난이도 비우기 ({legacyCount}개)</Button>}<Button color="primary" radius="lg" className="min-w-28 font-bold" onPress={() => { reset(); onOpen(); }}>콘텐츠 추가</Button></div>
                </div>
                {boss.length ? boss.map(item => <Card key={item.id} radius="lg" className="mb-5 border border-default-200 bg-white shadow-sm dark:border-white/10 dark:bg-[#171717]">
                    <CardHeader className="flex-col items-start gap-2 px-5 py-4 sm:flex-row sm:items-center"><div className="grow"><h2 className="text-lg font-bold sm:text-xl">{item.name}</h2><p className="mt-1 text-sm text-default-500">화면 인식 이름: {(item.screenNames ?? []).length ? item.screenNames?.join(', ') : '등록되지 않음'}</p></div><div className="flex shrink-0 gap-2"><span className="rounded-full bg-default-100 px-3 py-1 text-xs font-semibold dark:bg-white/[0.06]">{item.usesPartyModes ? '동료/파티' : '일반'}</span><span className="rounded-full bg-default-100 px-3 py-1 text-xs font-semibold dark:bg-white/[0.06]">{item.max}인</span><span className="rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">{item.simple}</span></div></CardHeader>
                    <Divider/>
                    <CardBody className="px-3 py-3 sm:px-5">{item.difficulty.length ? <div className="w-full overflow-x-auto scrollbar-hide"><Table removeWrapper aria-label={`${item.name} 난이도 목록`} className="min-w-[860px]" classNames={{ th: 'bg-default-100 text-xs font-bold text-default-500 dark:bg-white/[0.06]', td: 'border-b border-default-100 py-3 text-sm dark:border-white/[0.06]' }}><TableHeader><TableColumn>모드</TableColumn><TableColumn>난이도</TableColumn><TableColumn>관문</TableColumn><TableColumn>입장 조건</TableColumn><TableColumn>획득 골드</TableColumn><TableColumn>귀속 골드</TableColumn><TableColumn>더보기 골드</TableColumn><TableColumn>격주</TableColumn><TableColumn>원정대 1회</TableColumn></TableHeader><TableBody>{item.difficulty.map((row, index) => <TableRow key={index}><TableCell>{modeLabel[row.mode ?? 'normal']}</TableCell><TableCell>{row.difficulty}</TableCell><TableCell>{row.stage}</TableCell><TableCell>{(row.mode ?? 'normal') === 'normal' ? `아이템 레벨 ${row.level.toLocaleString()}` : `전투력 ${(row.combatPower ?? 0).toLocaleString(undefined, { maximumFractionDigits: 2 })}`}</TableCell><TableCell>{row.gold.toLocaleString()}</TableCell><TableCell>{row.boundGold.toLocaleString()}</TableCell><TableCell>{row.bonus.toLocaleString()}</TableCell><TableCell>{row.isBiweekly ? '적용' : '—'}</TableCell><TableCell>{row.isOnce ? '적용' : '—'}</TableCell></TableRow>)}</TableBody></Table></div> : <p className="py-4 text-center text-sm text-default-500">등록된 난이도가 없습니다. 수정에서 새 난이도를 추가해주세요.</p>}</CardBody>
                    <Divider/><CardFooter className="justify-end gap-2 px-5 py-3"><Button radius="lg" color="danger" variant="flat" onPress={() => void onClickRemove(item.id, setBoss)}>삭제</Button><Button radius="lg" color="primary" variant="flat" onPress={() => edit(item)}>수정</Button></CardFooter>
                </Card>) : <EmptyComponent heightStyle="h-[calc(100vh-200px)]"/>}
            </div>}
        </div>
        <Modal isOpen={isOpen} isDismissable={false} scrollBehavior="inside" backdrop="blur" size="4xl" radius="lg" classNames={modalClassNames} onOpenChange={onOpenChange} onClose={reset}>
            <ModalContent>{close => <><ModalHeader className="flex flex-col items-start gap-1"><h2 className="text-xl font-bold">{editId ? '콘텐츠 수정' : '콘텐츠 추가'}</h2><p className="text-sm font-normal text-default-500">콘텐츠 기본 정보와 모드별 보상을 입력하세요.</p></ModalHeader>
                <ModalBody>
                    <section className="rounded-2xl border border-default-200 bg-default-50/60 p-4 dark:border-white/10 dark:bg-white/[0.03]"><h3 className="mb-4 text-sm font-bold">기본 정보</h3>
                        <Input label="콘텐츠 명" labelPlacement="outside" value={inputName} variant="bordered" classNames={fieldClassNames} onValueChange={setInputName}/>
                        <div className="mt-4 grid gap-3 sm:grid-cols-[2fr_1fr]"><Input label="간단 콘텐츠 명" labelPlacement="outside" value={inputSimple} variant="bordered" classNames={fieldClassNames} onValueChange={setInputSimple}/><NumberInput label="최대 인원" labelPlacement="outside" minValue={0} maxValue={99} step={1} value={inputMax} variant="bordered" classNames={fieldClassNames} onValueChange={setInputMax}/></div>
                        <Textarea className="mt-4" label="게임 화면 표시 이름" labelPlacement="outside" description="화면에 표시되는 이름을 줄바꿈 또는 쉼표로 구분해 입력하세요." value={inputScreenNames} variant="bordered" classNames={fieldClassNames} onValueChange={setInputScreenNames}/>
                    </section>
                    <section className="rounded-2xl border border-default-200 bg-default-50/60 p-4 dark:border-white/10 dark:bg-white/[0.03]"><Switch color="primary" isSelected={usesPartyModes} onValueChange={setMode}>동료/파티 시스템 적용</Switch><p className="mt-2 text-xs text-default-500">전환하면 입력 중인 난이도 항목이 초기화됩니다. 동료와 파티의 난이도를 각각 등록해주세요.</p></section>
                    {usesPartyModes ? <>{renderRows('companion')}{renderRows('party')}</> : renderRows('normal')}
                </ModalBody>
                <ModalFooter><Button radius="lg" variant="flat" onPress={close}>취소</Button><Button radius="lg" color="primary" className="min-w-24 font-bold" isLoading={isSaving} onPress={() => void submit(close)}>{editId ? '수정 저장' : '콘텐츠 추가'}</Button></ModalFooter>
            </>}</ModalContent>
        </Modal>
    </>;
}
