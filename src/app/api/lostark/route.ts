import { NextRequest, NextResponse } from 'next/server';
import axios from "axios";
import data from './data.json';

const LOSTARK_API_BASE = data.lostarkAPIBase;
const API_KEY = process.env.NEXT_PUBLIC_LOSTARK_API_KEY;

export async function GET(req: NextRequest) {
    const { searchParams } = new URL(req.url);
    const value = searchParams.get('value');
    const code = searchParams.get('code');
    const key = searchParams.get('key');
    let apiKey = API_KEY;

    if (key && key !== 'null'&& key !== 'undefined') {
        apiKey = key;
    }

    if (!value || !code) {
        return NextResponse.json({ error: '값 없음' }, { status: 400 });
      }
    if (typeof value !== 'string' || typeof code !== 'string') {
        return NextResponse.json({ error: '변수의 타입의 문제 발생' }, { status: 400 });
    }
    const codeIndex = Number(code);
    if (!Number.isInteger(codeIndex) || codeIndex < 0 || codeIndex > 5) {
        return NextResponse.json({ error: '인덱스 변수가 숫자가 아님' }, { status: 400 });
    }

    const links = [
        `/characters/${encodeURIComponent(value)}/siblings`, // CHARACTERS - 원정대 캐릭터 정보 (모든 서버 포함)
        `/armories/characters/${encodeURIComponent(value)}/profiles`, // ARMORIES/PROFILES - 캐릭터 프로파일 정보
        `/gamecontents/calendar`, // GAMECONTENTS - 게임 일정 (모험섬, 로웬, 필드보스 등)
        `/news/notices`, // NEWS/NOICES - 게임 공지사항
        `/news/events`, // NEWS/EVENTS - 게임 내 이벤트
        `/armories/characters/${encodeURIComponent(value)}` // ARMORIES - 캐릭터 전체 정보
    ];

    try {
        const result = await axios.get(`${LOSTARK_API_BASE}${links[codeIndex]}`, {
            headers: {
                Authorization: `bearer ${apiKey}`
            }
        });
        return NextResponse.json(result.data);
    } catch(error) {
        const upstreamStatus = axios.isAxiosError(error) ? error.response?.status : undefined;
        if (upstreamStatus === 404) {
            return NextResponse.json({ error: '캐릭터 정보를 찾을 수 없습니다.' }, { status: 404 });
        }
        if (upstreamStatus === 429) {
            return NextResponse.json({ error: '로스트아크 API 요청 한도를 초과했습니다.' }, { status: 429 });
        }
        if (upstreamStatus === 503 || upstreamStatus === 502 || upstreamStatus === 504) {
            return NextResponse.json({ error: '로스트아크 API 점검 또는 일시적인 장애로 조회할 수 없습니다.' }, { status: 503 });
        }
        console.error('Lostark API request failed', { status: upstreamStatus ?? 'unknown' });
        return NextResponse.json({ error: 'Failed load Lostark API.' }, { status: 502 });
    }
}
