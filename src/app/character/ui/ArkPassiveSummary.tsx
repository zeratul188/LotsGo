'use client'
import { Card, CardBody, Divider, Popover, PopoverContent, PopoverTrigger, Tooltip } from '@heroui/react';
import type { ReactNode } from 'react';
import type { CharacterInfo } from '../model/types';

function PassiveSummaryTooltip({ name, description, children }: { name: string; description?: string; children: ReactNode }) {
    if (!description) return <div>{children}</div>;
    const trigger = () => <button type="button" aria-label={`${name} 설명 보기`} className="cursor-help rounded-lg text-inherit focus-visible:outline-2 focus-visible:outline-primary">{children}</button>;
    const content = <div className="max-w-[320px] p-2 text-left">
        <p className="mb-2 text-sm font-semibold text-foreground">{name}</p>
        <p className="whitespace-pre-line text-sm leading-5 text-foreground">{description}</p>
    </div>;
    return <>
        <div className="sm:hidden"><Popover placement="bottom" showArrow><PopoverTrigger>{trigger()}</PopoverTrigger><PopoverContent>{content}</PopoverContent></Popover></div>
        <div className="hidden sm:block"><Tooltip showArrow content={content}>{trigger()}</Tooltip></div>
    </>;
}

export default function ArkPassiveSummary({ info }: { info: CharacterInfo }) {
    const passive = info.arkpassive;
    const styles = (passive.styles ?? []).filter(style => style.isLearned);
    const statOrder = ['치명', '신속', '특화', '기량'];
    const stats = (passive.combatStats ?? [])
        .filter(stat => stat.point > 0 && statOrder.includes(stat.type))
        .sort((a, b) => statOrder.indexOf(a.type) - statOrder.indexOf(b.type));

    return <Card className="mt-5 min-w-0 border border-default-200 bg-white shadow-sm dark:border-white/10 dark:bg-[#171717]">
        <CardBody className="grid min-w-0 grid-cols-1 gap-4 p-4 sm:p-5 lg:grid-cols-[minmax(0,3fr)_auto_minmax(0,2fr)] lg:gap-5">
            <fieldset className="min-w-0 rounded-xl border border-default-200 px-3 pb-4 pt-2 dark:border-white/10">
                <legend className="px-2 text-xs font-medium text-default-500">아크패시브</legend>
                {styles.length ? <div className="flex flex-wrap justify-center gap-x-8 gap-y-3 sm:gap-x-10">
                    {styles.map((style, index) => <PassiveSummaryTooltip key={`${style.name}-${index}`} name={style.name} description={style.description}>
                        <div className="flex min-w-0 flex-col items-center gap-2 text-center">
                            <div className="flex h-[50px] w-[50px] shrink-0 items-center justify-center overflow-hidden rounded-full border border-primary/20 bg-primary/10 dark:border-primary/30 dark:bg-primary/15">
                                {style.icon ? <img src={style.icon} alt="" className="h-full w-full object-contain"/> : <span className="text-default-400">—</span>}
                            </div>
                            <p className="w-full break-words text-xs font-semibold text-foreground">{style.name}</p>
                        </div>
                    </PassiveSummaryTooltip>)}
                </div> : <p className="py-6 text-center text-sm text-default-500">학습한 아크패시브가 없습니다.</p>}
            </fieldset>
            <Divider orientation="vertical" className="hidden h-full lg:block"/>
            <Divider className="lg:hidden"/>
            <fieldset className="min-w-0 rounded-xl border border-default-200 px-3 pb-4 pt-2 dark:border-white/10">
                <legend className="px-2 text-xs font-medium text-default-500">전투 특성</legend>
                {stats.length ? <div className="flex flex-wrap justify-center gap-x-8 gap-y-3 sm:gap-x-10">
                    {stats.map(stat => <PassiveSummaryTooltip key={stat.type} name={stat.type} description={stat.description}>
                        <div className="flex min-w-0 flex-col items-center gap-1.5 text-center">
                            <div className="flex h-[50px] w-[50px] items-center justify-center overflow-hidden rounded-full border border-default-200 bg-default-100 dark:border-white/10 dark:bg-white/[0.05]">
                                {stat.icon ? <img src={stat.icon} alt="" className="h-full w-full object-contain"/> : <span className="text-default-400">—</span>}
                            </div>
                            <p className="flex items-center gap-1 whitespace-nowrap text-xs font-semibold text-foreground">
                                <span>{stat.type}</span>
                                <span className="font-bold tabular-nums text-orange-600 dark:text-orange-400">{stat.point.toLocaleString()}</span>
                            </p>
                        </div>
                    </PassiveSummaryTooltip>)}
                </div> : <p className="py-6 text-center text-sm text-default-500">등록된 전투 특성이 없습니다.</p>}
            </fieldset>
        </CardBody>
    </Card>;
}
