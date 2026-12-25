import redis from "@/lib/redis";
import dayjs from "dayjs";
import utc from 'dayjs/plugin/utc';
import timezone from 'dayjs/plugin/timezone';
import type { LostarkEvent, Notice } from "../model/types";

dayjs.extend(utc)
dayjs.extend(timezone)

// 로스트아크 API로부터 이벤트 정보 가져오는 함수
export async function loadEvents(apikey: string | undefined): Promise<LostarkEvent[]> {
    const cached = await redis.get('events');
    if (cached) {
        const data: LostarkEvent[] = JSON.parse(cached);
        return data.filter(isActiveEvent);
    }

    let eventLostarkRes = null;
    if (apikey) {
        eventLostarkRes = await fetch(`https://www.lotsgo.kr/api/lostark?value=null&code=4&key=${apikey}`);
    } else {
        eventLostarkRes = await fetch(`https://www.lotsgo.kr/api/lostark?value=null&code=4`);
    }
    if (eventLostarkRes.ok) {
        const events: LostarkEvent[] = [];
        const data = await eventLostarkRes.json();
        for (const event of data) {
            const startKstDayjs = dayjs.tz(event.StartDate, 'YYYY-MM-DDTHH:mm:ss', 'Asia/Seoul');
            const endKstDayjs = dayjs.tz(event.EndDate, 'YYYY-MM-DDTHH:mm:ss', 'Asia/Seoul');
            const newEvent: LostarkEvent = {
                title: event.Title,
                thumbnail: event.Thumbnail,
                link: event.Link,
                startDate: startKstDayjs.format(),
                endDate: endKstDayjs.format()
            }
            events.push(newEvent);
        }

        const activeEvents = events.filter(isActiveEvent);
        const TTL_TIME = 24 * 60 * 60; // 24시간 유효시간
        await redis.set('events', JSON.stringify(activeEvents), "EX", TTL_TIME);
        return activeEvents;
    }
    return [];
}

function isActiveEvent(event: LostarkEvent): boolean {
    return dayjs(event.endDate).isAfter(dayjs());
}

// 로스트아크 API로부터 공지사항 데이터를 가져오는 함수
export async function loadNotices(apikey: string | undefined): Promise<Notice[]> {
    const cacheKey = 'notices:v2';
    const cached = await redis.get(cacheKey);
    if (cached) {
        const data: Notice[] = JSON.parse(cached);
        return data;
    }

    let noticeLostarkRes = null;
    if (apikey) {
        noticeLostarkRes = await fetch(`https://www.lotsgo.kr/api/lostark?value=null&code=3&key=${apikey}`);
    } else {
        noticeLostarkRes = await fetch(`https://www.lotsgo.kr/api/lostark?value=null&code=3`);
    }
    if (noticeLostarkRes.ok) {
        const notices: Notice[] = [];
        const data = await noticeLostarkRes.json();
        const slicedData = data.slice(0, 20);
        for (const notice of slicedData) {
            const eventDate = dayjs.tz(notice.Date, 'YYYY-MM-DDTHH:mm:ss', 'Asia/Seoul');
            const newNotice: Notice = {
                title: notice.Title,
                date: eventDate.format(),
                link: notice.Link,
                type: notice.Type ?? '공지'
            }
            notices.push(newNotice);
        }

        const TTL_TIME = 24 * 60 * 60; // 24시간 유효시간
        await redis.set(cacheKey, JSON.stringify(notices), "EX", TTL_TIME);
        return notices;
    }
    return [];
}
