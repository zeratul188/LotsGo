import { useEffect } from "react";
import type { LostarkEvent, Notice } from "../model/types";
import { Button, Card, CardBody, Chip, Link, ScrollShadow } from "@heroui/react";
import type { SetStateFn } from "@/utiils/utils";
import clsx from "clsx";
import dayjs, { Dayjs, isDayjs } from "dayjs";


// 이벤트 컴포넌트
type EventComponentProps = {
    events: LostarkEvent[]
}
function EventComponent({ events }: EventComponentProps) {
    const getStringByDate = (date: Dayjs) => {
        if (!isDayjs(date)) return '';
        return `${date.year()}년 ${date.month()+1}월 ${date.date()}일`;
    };
    return (
        <section className="col-span-1 sm:col-span-2 overflow-hidden rounded-2xl border border-default-200/80 bg-white shadow-sm dark:border-white/10 dark:bg-[#171717] dark:shadow-none">
            <div className="flex items-center gap-3 border-b border-default-200/80 px-4 py-3 dark:border-white/10">
                <div className="min-w-0 grow">
                    <div className="flex items-baseline gap-2">
                        <h2 className="text-lg font-semibold tracking-tight sm:text-xl">로스트아크 이벤트</h2>
                        <span className="shrink-0 text-xs font-medium text-default-500">총 {events.length}개</span>
                    </div>
                    <p className="mt-0.5 text-xs text-default-500">현재 진행 중인 이벤트를 확인해 보세요.</p>
                </div>
                <Button
                    size="sm"
                    radius="sm"
                    variant="bordered"
                    className="shrink-0 border-default-200 bg-white font-medium shadow-none dark:border-white/20 dark:bg-white/5"
                    onPress={() => {
                        const url = "https://lostark.game.onstove.com/News/Event/Now";
                        window.open(url, '_blank');
                    }}>
                    더보기
                </Button>
            </div>
            <ScrollShadow className="h-[600px] w-full p-4 sm:h-[500px]">
                {events.length > 0 ? (
                    <div className="grid w-full grid-cols-1 gap-4 sm:grid-cols-2">
                        {events.map((event, index) => {
                            const isEnded = !dayjs().isBefore(dayjs(event.endDate));
                            const remainingDays = dayjs(event.endDate).startOf('day').diff(dayjs().startOf('day'), 'day');
                            const isEndingSoon = !isEnded && remainingDays >= 0 && remainingDays <= 7;

                            return <Card
                                key={index} 
                                isPressable
                                as={Link}
                                shadow="none"
                                radius="lg"
                                className="group border border-gray-200/80 bg-gray-50/60 shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md dark:border-white/10 dark:bg-white/[0.025]"
                                href={event.link}>
                                <CardBody className="relative overflow-hidden bg-slate-900/5 p-0 dark:bg-white/[0.03]">
                                    <img
                                        alt={event.title}
                                        className="block h-auto w-full rounded-md object-contain transition-transform duration-300 group-hover:scale-[1.02]"
                                        src={event.thumbnail}/>
                                    <Chip
                                        size="sm"
                                        radius="sm"
                                        color={isEnded || isEndingSoon ? "danger" : "primary"}
                                        variant="flat"
                                        className="absolute left-3 top-3 bg-white/90 font-medium dark:bg-black/70">
                                        {isEnded ? "종료" : isEndingSoon ? `D-${remainingDays}` : "진행 중"}
                                    </Chip>
                                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/55 to-transparent px-3 pb-3 pt-10 text-left text-white">
                                        <p className="truncate font-medium drop-shadow-sm">{event.title}</p>
                                        <p className="mt-0.5 truncate text-xs text-white/80">{getStringByDate(dayjs(event.startDate))} ~ {getStringByDate(dayjs(event.endDate))}</p>
                                    </div>
                                </CardBody>
                            </Card>;
                        })}
                    </div>
                ) : (
                    <div className="flex h-[240px] w-full flex-col items-center justify-center">
                        <p className="text-xl fadedtext">이벤트 정보가 없습니다.</p>
                        <p className="mt-2 text-sm fadedtext">로스트아크 점검 시간에는 데이터를 확인할 수 없습니다.</p>
                    </div>
                )}
            </ScrollShadow>
        </section>
    )
}

// 공지사항 컴포넌트
type NoticeComponentProps = {
    notices: Notice[]
}
function NoticeComponent({ notices }: NoticeComponentProps) {
    const getStringByDate = (date: Dayjs) => {
        if (!isDayjs(date)) return '';
        return `${date.year()}년 ${date.month()+1}월 ${date.date()}일`;
    };
    const getNoticeChipColor = (type?: string): "default" | "primary" | "secondary" | "success" | "warning" | "danger" => {
        if (type?.includes('점검')) return 'danger';
        if (type?.includes('이벤트')) return 'success';
        if (type?.includes('상점')) return 'warning';
        if (type?.includes('공지')) return 'primary';
        return 'secondary';
    };
    return (
        <section className="overflow-hidden rounded-2xl border border-default-200/80 bg-white shadow-sm dark:border-white/10 dark:bg-[#171717] dark:shadow-none">
            <div className="flex items-center gap-3 border-b border-default-200/80 px-4 py-3 dark:border-white/10">
                <div className="min-w-0 grow">
                    <h2 className="text-lg font-semibold tracking-tight sm:text-xl">로스트아크 공지사항</h2>
                    <p className="mt-0.5 text-xs text-default-500">중요한 소식과 점검 일정을 확인해 보세요.</p>
                </div>
                <Button
                    size="sm"
                    radius="sm"
                    variant="bordered"
                    className="shrink-0 border-default-200 bg-white font-medium shadow-none dark:border-white/20 dark:bg-white/5"
                    onPress={() => {
                        const url = "https://lostark.game.onstove.com/News/Notice/List";
                        window.open(url, '_blank');
                    }}>
                    더보기
                </Button>
            </div>
            {notices.length > 0 ? (
                <ScrollShadow className="h-[500px] w-full p-3">
                    {notices.map((notice, index) => (
                        <a href={notice.link} key={index} target="_blank" rel="noopener noreferrer">
                            <div className={clsx(
                                "flex w-full items-center gap-3 rounded-lg px-2 py-2.5 transition-colors hover:bg-gray-100 dark:hover:bg-white/[0.05]",
                                index !== 0 ? "border-t border-gray-200/80 dark:border-white/10" : ""
                            )}>
                                <Chip
                                    size="sm"
                                    radius="sm"
                                    variant="flat"
                                    color={getNoticeChipColor(notice.type)}
                                    classNames={{
                                        base: "min-w-[52px] shrink-0",
                                        content: "w-full text-center"
                                    }}>
                                    {notice.type ?? '공지'}
                                </Chip>
                                <div className="min-w-0 grow">
                                    <p className="truncate text-[11px] fadedtext">{getStringByDate(dayjs(notice.date))}</p>
                                    <p className="mt-0.5 truncate text-sm font-medium">{notice.title}</p>
                                </div>
                            </div>
                        </a>
                    ))}
                </ScrollShadow>
            ) : (
                <div className="flex h-[240px] w-full flex-col items-center justify-center">
                    <p className="text-xl fadedtext">공지사항 정보가 없습니다.</p>
                    <p className="mt-2 text-sm fadedtext">로스트아크 점검 시간에는 데이터를 확인할 수 없습니다.</p>
                </div>
            )}
        </section>
    )
}

type NewsFormProps = { notices: Notice[], events: LostarkEvent[], setLoaded: SetStateFn<boolean>, setShowAd: SetStateFn<boolean> };
export default function NewsForm({ notices, events, setLoaded, setShowAd }: NewsFormProps) {
    useEffect(() => {
        const hasNews = notices.length > 0 || events.length > 0;
        setLoaded(hasNews);
        setShowAd(hasNews);
    }, [notices, events, setLoaded, setShowAd]);
    return <div className="mt-10 grid grid-cols-1 gap-5 sm:grid-cols-3">
        <NoticeComponent notices={notices}/>
        <EventComponent events={events}/>
    </div>;
}
