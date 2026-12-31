'use client'
import { Card, CardBody, CardHeader, Popover, PopoverContent, PopoverTrigger, Tooltip } from '@heroui/react';
import clsx from 'clsx';
import { getBackgroundByGrade, getColorTextByGrade } from '@/utiils/utils';
import type { AbilityEffectColor, AbilityItem, CharacterInfo } from '../model/types';
import '../css/effects.css';

const equipmentSlots = ['무기', '완갑', '투구', '견갑', '상의', '허리띠', '하의', '장갑'] as const;
const accessorySlots = ['성물', '인장', '목걸이', '귀걸이1', '귀걸이2', '반지1', '반지2', '팔찌'] as const;
const effectColorClass: Record<AbilityEffectColor, string> = {
    white: 'text-gray-800 dark:text-white',
    green: 'text-green-700 dark:text-green-300',
    blue: 'text-blue-700 dark:text-blue-300',
    purple: 'text-purple-700 dark:text-purple-300',
    orange: 'text-orange-700 dark:text-orange-300'
};
const effectDotClass: Record<AbilityEffectColor, string> = {
    white: 'bg-gray-500 dark:bg-white',
    green: 'bg-green-500',
    blue: 'bg-blue-500',
    purple: 'bg-purple-500',
    orange: 'bg-orange-500'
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

function RefinementDots({ slot, effects, colors }: { slot: string; effects: string[], colors?: (AbilityEffectColor | null)[] }) {
    const dots = Array.from({ length: 5 }, (_, index) => <span key={index} aria-hidden="true" className={clsx('h-1.5 w-1.5 shrink-0 rounded-full', index < effects.length && colors?.[index] ? effectDotClass[colors[index]!] : 'bg-gray-500 dark:bg-gray-400')}/>);
    if (effects.length === 0) return <div className="flex min-h-12 w-4 flex-col items-center justify-center gap-1 sm:min-h-14">{dots}</div>;
    const content = <div className="w-full px-2 py-1 text-left">
        <p className="mb-2 text-xs font-semibold text-foreground">{slot} 연마 효과</p>
        <EffectLines effects={effects} colors={colors}/>
    </div>;
    const trigger = () =>
        <button type="button" aria-label={`${slot} 연마 효과 보기`} className="flex h-fit min-h-12 w-4 cursor-pointer flex-col items-center justify-center gap-1 rounded-md focus-visible:outline-2 focus-visible:outline-primary sm:min-h-14">
            {dots}
        </button>;
    return <>
        <div className="sm:hidden"><Popover placement="bottom" showArrow><PopoverTrigger>{trigger()}</PopoverTrigger><PopoverContent>{content}</PopoverContent></Popover></div>
        <div className="hidden sm:block"><Tooltip showArrow content={content}>{trigger()}</Tooltip></div>
    </>;
}

function AbilityItemIcon({ slot, item }: { slot: string; item: AbilityItem }) {
    const icon = () => <div className={clsx('relative flex h-full w-full items-center justify-center overflow-hidden rounded-lg', getBackgroundByGrade(item.grade))}>
        {item.icon ? <img src={item.icon} alt="" className="h-full w-full object-contain"/> : <span className="text-default-400">—</span>}
    </div>;
    const iconClass = 'relative h-[43px] w-[43px] shrink-0 sm:h-[50px] sm:w-[50px]';
    if (!item.bonusEffectPercent) return <div className={clsx(iconClass, 'self-center')}>{icon()}</div>;

    const effectLabel = `장비 기본 효과 +${item.bonusEffectPercent}%`;
    const trigger = () => <button type="button" aria-label={`${slot} ${effectLabel} 보기`}
        data-bonus-effect={item.bonusEffectPercent}
        className={clsx(iconClass, 'ability-bonus-glow cursor-help rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary')}>
        {icon()}
    </button>;
    return <>
        <div className="self-center sm:hidden">
            <Popover placement="bottom" showArrow><PopoverTrigger>{trigger()}</PopoverTrigger>
                <PopoverContent className="border border-default-200 bg-content1 px-3 py-2 text-sm font-semibold text-foreground shadow-lg dark:border-white/10">{effectLabel}</PopoverContent>
            </Popover>
        </div>
        <div className="hidden self-center sm:block"><Tooltip showArrow content={effectLabel}>{trigger()}</Tooltip></div>
    </>;
}

function AbilitySlot({ slot, item, accessory }: { slot: string; item?: AbilityItem; accessory: boolean }) {
    if (!item) return <div className="flex items-center gap-3 rounded-xl border border-dashed border-default-200 bg-default-50/50 p-3 dark:border-white/10 dark:bg-white/[0.02]">
        <div className="flex h-[43px] w-[43px] shrink-0 items-center justify-center rounded-lg border border-default-200 bg-default-100 text-default-400 sm:h-[50px] sm:w-[50px] dark:border-white/10 dark:bg-white/[0.05]">—</div>
        <div><p className="text-xs font-semibold text-default-500">{slot}</p><p className="mt-1 text-xs text-default-400">장착 정보 없음</p></div>
    </div>;

    const refinement = Array.isArray(item.refinementEffects) ? item.refinementEffects : [];
    const refinementColors = item.refinementEffectColors;
    const magic = Array.isArray(item.magicEffects) ? item.magicEffects : [];
    const infusionStage = accessory ? item.magicInfusionStage?.match(/(\d+)\s*단계/)?.[1] : null;
    return <div className={clsx('grid min-w-0 content-start items-start gap-2 rounded-xl border border-default-200 bg-default-50/50 p-2.5 dark:border-white/10 dark:bg-white/[0.025] sm:gap-3 sm:p-3', accessory
        ? 'grid-cols-[43px_minmax(0,1fr)_16px_minmax(0,1.1fr)] sm:grid-cols-[50px_minmax(0,1fr)_16px_minmax(0,1.1fr)]'
        : 'grid-cols-[43px_minmax(0,1fr)_16px] sm:grid-cols-[50px_minmax(0,1fr)_16px]')}>
        <AbilityItemIcon slot={slot} item={item}/>
        <div className="min-w-0">
            <p className="flex flex-wrap items-center gap-x-1.5 text-[11px] font-semibold text-default-500 dark:text-white">
                <span>{slot}</span>
                {item.refinementStage !== undefined && <span className="font-normal text-orange-700 dark:text-orange-400">연마 <strong className="font-bold">{item.refinementStage}</strong>단계</span>}
            </p>
            <p title={item.name} className={clsx('mt-0.5 truncate text-xs font-bold leading-4 sm:text-sm', getColorTextByGrade(item.grade))}>{item.name}</p>
            <div className="mt-1 flex flex-wrap items-center gap-x-2 text-xs tabular-nums">
                {item.itemLevel !== null && <span className="font-semibold text-default-700 dark:text-white">Lv.{item.itemLevel.toLocaleString()}</span>}
                {item.honingLevel !== null && <span className="font-bold text-amber-700 dark:text-amber-300">+{item.honingLevel}</span>}
                {infusionStage && <span aria-label={`위상 ${infusionStage}단계`} className="font-bold text-orange-700 dark:text-orange-400">위상 {infusionStage}</span>}
            </div>
        </div>
        <RefinementDots slot={slot} effects={refinement} colors={refinementColors}/>
        {accessory && <EffectLines effects={magic} colors={item.magicEffectColors}/>}
    </div>;
}

function OrbSummary({ orb }: { orb: NonNullable<CharacterInfo['equipment']['orb']> }) {
    return <div className="flex min-w-0 items-center gap-2.5">
        <div className={clsx('flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-lg p-0.5 shadow-sm', getBackgroundByGrade(orb.grade))}>
            <img src={orb.icon} alt="보주" className="h-full w-full object-contain"/>
        </div>
        <div className="min-w-0">
            <p className={clsx('truncate text-sm font-semibold', getColorTextByGrade(orb.grade))}>{orb.name}</p>
            <p className="text-xs font-normal text-default-600 dark:text-white">낙원력 <span className="font-semibold tabular-nums">{orb.score.toLocaleString()}</span></p>
        </div>
    </div>;
}

export default function AbilityEquipmentForm({ info }: { info: CharacterInfo }) {
    const items = info.equipment.abilityItems ?? [];
    const orb = info.equipment.orb;
    const findSlot = (slot: string) => items.find(item => item.slot === slot || (slot === '견갑' && item.slot === '어깨'));
    return <div className="grid min-w-0 gap-4 lg:grid-cols-[2fr_3fr]">
        <Card className="min-w-0 border border-default-200 bg-white shadow-sm dark:border-white/10 dark:bg-[#171717]">
            <CardHeader className="border-b border-default-200 px-4 py-3 text-lg font-bold lg:min-h-[65px] dark:border-white/10">장비</CardHeader>
            <CardBody className="grid min-w-0 grid-cols-1 items-start gap-2 p-3 sm:grid-cols-2 sm:p-4">
                {equipmentSlots.map(slot => <AbilitySlot key={slot} slot={slot} item={findSlot(slot)} accessory={false}/>)}
            </CardBody>
        </Card>
        <Card className="min-w-0 border border-default-200 bg-white shadow-sm dark:border-white/10 dark:bg-[#171717]">
            <CardHeader className="flex items-center justify-between gap-3 border-b border-default-200 px-4 py-3 text-lg font-bold dark:border-white/10">
                <span>장신구</span>
                {orb && <div className="hidden min-w-0 lg:block"><OrbSummary orb={orb}/></div>}
            </CardHeader>
            <CardBody className="grid min-w-0 grid-cols-1 items-start gap-2 p-3 sm:grid-cols-2 sm:p-4">
                {accessorySlots.map(slot => <AbilitySlot key={slot} slot={slot} item={findSlot(slot)} accessory/>)}
                {orb && <div className="min-w-0 rounded-xl border border-default-200 bg-default-50/50 p-2.5 dark:border-white/10 dark:bg-white/[0.025] sm:col-span-2 lg:hidden"><OrbSummary orb={orb}/></div>}
            </CardBody>
        </Card>
    </div>;
}
