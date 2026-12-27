'use client'

import { Tooltip } from "@heroui/react";
import clsx from "clsx";
import VegaIcon from "@/Icons/VegaIcon";
import AttackIcon from "@/Icons/AttackIcon";
import SupportorIcon from "@/Icons/SupportorIcon";
import type { CharacterInfo } from "../model/types";
import { getParsedText } from "../lib/characterFeat";
import { TitleIcon } from "./TitleIcon";
import '../css/effects.css';

const upperClass = ['도화가', '기상술사', '환수사'];

function Nickname({ name, badge }: { name: string; badge: boolean }) {
    if (!badge) return <h1 className="text-2xl font-bold text-white">{name}</h1>;
    return <div className="flex items-center gap-2">
        <div className="tag-container"><div className="flex"><span className="battletag">{name}</span><div className="empty-box"/></div><span className="tail-wrapper"><span className="tail-box"/></span></div>
        <Tooltip showArrow content="후원자 뱃지"><div className="supporter-badge-emblem" aria-label="후원자 뱃지"><VegaIcon className="supporter-badge-icon"/></div></Tooltip>
    </div>;
}

function LevelPill({ label, value, color }: { label: string; value: string; color: string }) {
    return <div className="flex w-fit max-w-full items-center overflow-hidden rounded-full bg-white/10 text-xs text-white shadow-sm">
        <span className={clsx("shrink-0 px-2 py-1 font-semibold", color)}>{label}</span>
        <span className="truncate px-2 py-1">{value}</span>
    </div>;
}

function CombatPower({ info }: { info: CharacterInfo }) {
    const support = info.profile.characterType === 'supportor';
    return <div className={clsx("w-fit max-w-full rounded-2xl px-4 py-2.5 text-left shadow-[inset_0_0_0_1px_rgba(255,255,255,0.12)] lg:ml-auto lg:text-right", support
        ? "bg-gradient-to-br from-emerald-950/80 via-[#18181b] to-emerald-950/30"
        : "bg-gradient-to-br from-rose-950/80 via-[#18181b] to-rose-950/30")}>
        <p className="text-xs font-medium text-white/65">현재 전투력</p>
        <div className="mt-1 flex items-end justify-start gap-2 lg:justify-end">
            <span className={clsx("text-2xl font-black leading-none tabular-nums sm:text-3xl", support ? "text-emerald-300" : "text-rose-300")}>
                {info.profile.combatPower.toLocaleString(undefined, { maximumFractionDigits: 2 })}
            </span>
            <span className={clsx("mb-0.5", support ? "text-emerald-300" : "text-rose-300")}>{support ? <SupportorIcon size={16}/> : <AttackIcon size={16}/>}</span>
        </div>
    </div>;
}

export function ProfileComponent({ info, isBadge }: { info: CharacterInfo; isBadge: boolean }) {
    const title = info.profile.title ? getParsedText(info.profile.title) : '';
    const details = [
        { label: '서버', value: info.profile.server },
        { label: '직업', value: info.profile.className },
        ...(info.profile.arkpassiveTitle && info.profile.arkpassiveTitle !== '-' ? [{ label: '전투 스타일', value: info.profile.arkpassiveTitle }] : [])
    ];

    return <section className="w-full border-b border-[#333333] bg-[#15171c] text-white">
        <div className="relative mx-auto max-w-[1280px] overflow-hidden bg-[#15171c] px-4 sm:px-5 lg:h-[300px]">
            <div className="pointer-events-none absolute inset-0 overflow-hidden lg:inset-y-0 lg:left-1/2 lg:right-auto lg:w-[440px] lg:-translate-x-1/2 lg:[mask-image:linear-gradient(to_right,transparent,black_7%,black_93%,transparent)]">
                <img src={info.profile.characterImageUrl} alt={`${info.nickname} 캐릭터 이미지`}
                    className={clsx("h-auto w-full object-contain object-top opacity-55 lg:h-[500px] lg:origin-top lg:scale-125 lg:object-cover lg:opacity-100", upperClass.includes(info.profile.className) ? "lg:-translate-y-[28%]" : "lg:-translate-y-[13%]")}/>
            </div>
            <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#15171c] via-[#15171c]/20 to-[#15171c] lg:via-transparent"/>
            <div className="relative z-10 grid grid-cols-1 gap-4 py-4 lg:h-full lg:grid-cols-[minmax(0,1fr)_minmax(300px,440px)_minmax(0,1fr)] lg:gap-3 lg:py-5">
                <div className="flex min-w-0 flex-col items-start">
                    <div className="flex flex-wrap gap-x-3 gap-y-1 text-sm">{details.map(({ label, value }) => <div key={label} className="flex items-center gap-1.5 whitespace-nowrap"><span className="text-white/50">{label}</span><span className="font-semibold text-white">{value}</span></div>)}</div>
                    <p className="mt-2 flex items-center gap-1 text-base text-white"><TitleIcon title={title} className="mr-1 h-[1em] w-[1em] scale-[1.75]"/><span><span className="font-bold">{title || '-'}</span>{info.profile.guildName !== '-' ? ` · ${info.profile.guildName} 길드` : ''}</span></p>
                    <div className="mt-2"><Nickname name={info.nickname} badge={isBadge}/></div>
                    <div className="mt-4 flex max-w-full flex-col items-start gap-1.5 lg:mt-auto lg:pt-4">
                        <LevelPill label="전투 레벨" value={info.profile.characterLevel.toLocaleString()} color="bg-gradient-to-r from-orange-500 to-red-500"/>
                        <LevelPill label="원정대 레벨" value={info.profile.expeditionLevel.toLocaleString()} color="bg-gradient-to-r from-pink-500 to-purple-500"/>
                        <LevelPill label="영지" value={`Lv.${info.profile.townLevel} ${info.profile.townName}`} color="bg-gradient-to-r from-sky-500 to-blue-500"/>
                    </div>
                </div>
                <div className="hidden lg:block"/>
                <div className="flex min-w-0 flex-col items-start text-left lg:items-end lg:text-right">
                    <p className="text-sm text-white/65">아이템 레벨</p>
                    <p className="mt-1 whitespace-nowrap leading-none text-white"><span className="mr-1 text-xl font-normal">Lv.</span><span className="text-2xl font-black tabular-nums sm:text-4xl">{info.profile.itemLevel.toFixed(2)}</span></p>
                    <div className="mt-3 flex flex-wrap justify-start gap-2 lg:justify-end">{info.profile.emblems.map((emblem, index) => <img key={`${emblem}-${index}`} src={emblem} alt={`캐릭터 휘장 ${index + 1}`} className="h-8 w-8 object-contain sm:h-10 sm:w-10"/>)}</div>
                    <div className="mt-4 w-full lg:mt-auto lg:pt-4"><CombatPower info={info}/></div>
                </div>
            </div>
        </div>
    </section>;
}
