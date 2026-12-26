'use client'
import { Card, CardBody, CardHeader } from '@heroui/react';
import clsx from 'clsx';
import { getBackgroundByGrade, getColorTextByGrade } from '@/utiils/utils';
import type { AbilityEffectColor, AbilityItem, CharacterInfo } from '../model/types';

const equipmentSlots = ['무기', '완갑', '투구', '견갑', '상의', '허리띠', '하의', '장갑'] as const;
const accessorySlots = ['성물', '인장', '목걸이', '귀걸이1', '귀걸이2', '반지1', '반지2', '팔찌'] as const;
const effectColorClass: Record<AbilityEffectColor, string> = {
    white: 'text-gray-800 dark:text-white',
    green: 'text-green-700 dark:text-green-300',
    blue: 'text-blue-700 dark:text-blue-300',
    purple: 'text-purple-700 dark:text-purple-300',
    orange: 'text-orange-700 dark:text-orange-300'
};

function EffectLines({ effects, colors }: { effects: string[], colors?: (AbilityEffectColor | null)[] }) {
    return <div className="min-w-0 space-y-1 text-[11px] leading-4 text-default-600 dark:text-white">
        {effects.slice(0, 5).map((effect, index) => {
            const color = colors?.[index];
            const match = color && /^(.*?)(\+\s*\d[\d,.]*(?:%)?)(\s*)$/.exec(effect);
            return <p key={`${effect}-${index}`} className="break-words">{match ? <>{match[1]}<span className={effectColorClass[color]}>{match[2]}</span>{match[3]}</> : effect}</p>;
        })}
    </div>;
}

function MagicEffectLines({ item }: { item: AbilityItem }) {
    const effects = Array.isArray(item.magicEffects) ? item.magicEffects : [];
    return <div className="min-w-0">
        {item.magicInfusionStage && effects.length > 0 ? <p className="mb-1 text-[11px] font-semibold text-amber-700 dark:text-amber-300">{item.magicInfusionStage}</p> : null}
        <EffectLines effects={effects} colors={item.magicEffectColors}/>
    </div>;
}

function AbilitySlot({ slot, item, accessory }: { slot: string; item?: AbilityItem; accessory: boolean }) {
    if (!item) return <div className="flex min-h-[96px] items-center gap-3 rounded-xl border border-dashed border-default-200 bg-default-50/50 p-3 dark:border-white/10 dark:bg-white/[0.02]">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border border-default-200 bg-default-100 text-default-400 dark:border-white/10 dark:bg-white/[0.05]">—</div>
        <div><p className="text-xs font-semibold text-default-500">{slot}</p><p className="mt-1 text-xs text-default-400">장착 정보 없음</p></div>
    </div>;

    const refinement = Array.isArray(item.refinementEffects) ? item.refinementEffects : [];
    const refinementColors = item.refinementEffectColors;
    return <div className="grid min-h-[96px] min-w-0 content-start grid-cols-[48px_minmax(0,0.9fr)_minmax(0,1.1fr)] gap-2 rounded-xl border border-default-200 bg-default-50/50 p-2.5 dark:border-white/10 dark:bg-white/[0.025] sm:grid-cols-[56px_minmax(0,1fr)] sm:gap-3 sm:p-3">
        <div className={clsx('flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-lg sm:h-14 sm:w-14', getBackgroundByGrade(item.grade))}>
            {item.icon ? <img src={item.icon} alt="" className="h-full w-full object-contain"/> : <span className="text-default-400">—</span>}
        </div>
        <div className="min-w-0">
            <p className="text-[11px] font-semibold text-default-500 dark:text-white">{slot}</p>
            <p className={clsx('mt-0.5 break-words text-xs font-bold leading-4 sm:text-sm', getColorTextByGrade(item.grade))}>{item.name}</p>
            <div className="mt-1 flex flex-wrap items-center gap-x-2 text-xs tabular-nums">
                {item.itemLevel !== null && <span className="font-semibold text-default-700 dark:text-white">Lv.{item.itemLevel.toLocaleString()}</span>}
                {item.honingLevel !== null && <span className="font-bold text-amber-700 dark:text-amber-300">+{item.honingLevel}</span>}
            </div>
        </div>
        <div className="min-w-0 border-l border-default-200 pl-2 dark:border-white/10 sm:col-span-2 sm:border-l-0 sm:border-t sm:pl-0 sm:pt-2">
            {accessory ? <div className="grid min-w-0 grid-cols-1 gap-1 sm:grid-cols-2 sm:gap-2">
                <div className="space-y-2 sm:hidden"><EffectLines effects={refinement} colors={refinementColors}/><MagicEffectLines item={item}/></div>
                <div className="hidden sm:block"><EffectLines effects={refinement} colors={refinementColors}/></div>
                <div className="hidden min-w-0 sm:block"><MagicEffectLines item={item}/></div>
            </div> : <EffectLines effects={refinement} colors={refinementColors}/>}
        </div>
    </div>;
}

export default function AbilityEquipmentForm({ info }: { info: CharacterInfo }) {
    const items = info.equipment.abilityItems ?? [];
    const findSlot = (slot: string) => items.find(item => item.slot === slot || (slot === '견갑' && item.slot === '어깨'));
    return <div className="grid min-w-0 gap-4 lg:grid-cols-[2fr_3fr]">
        <Card className="min-w-0 border border-default-200 bg-white shadow-sm dark:border-white/10 dark:bg-[#171717]">
            <CardHeader className="border-b border-default-200 px-4 py-3 text-lg font-bold dark:border-white/10">장비</CardHeader>
            <CardBody className="grid min-w-0 grid-cols-1 gap-2 p-3 sm:grid-cols-2 sm:p-4">
                {equipmentSlots.map(slot => <AbilitySlot key={slot} slot={slot} item={findSlot(slot)} accessory={false}/>)}
            </CardBody>
        </Card>
        <Card className="min-w-0 border border-default-200 bg-white shadow-sm dark:border-white/10 dark:bg-[#171717]">
            <CardHeader className="border-b border-default-200 px-4 py-3 text-lg font-bold dark:border-white/10">장신구</CardHeader>
            <CardBody className="grid min-w-0 grid-cols-1 gap-2 p-3 sm:grid-cols-2 sm:p-4">
                {accessorySlots.map(slot => <AbilitySlot key={slot} slot={slot} item={findSlot(slot)} accessory/>)}
            </CardBody>
        </Card>
    </div>;
}
