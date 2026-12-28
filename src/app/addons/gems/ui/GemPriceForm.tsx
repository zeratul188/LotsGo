'use client';

import dynamic from 'next/dynamic';
import Script from 'next/script';
import {
    Button,
    Link,
    addToast
} from '@heroui/react';
import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useSelector } from 'react-redux';
import { RootState } from '@/app/store/store';
import { getBackgroundByGrade, getColorTextByGrade, useMobileQuery } from '@/utiils/utils';
import { useLoadingTask } from '@/app/components/loading/LoadingProgress';
import clsx from 'clsx';
import {
    GEM_LEVELS,
    GemPrice,
    GemPriceData,
    hasGemPrices,
    normalizeGemPriceData
} from '../model/types';

const PERSONAL_CACHE_MAX_AGE = 2 * 60 * 60 * 1000;
const REFRESH_COOLDOWN = 10 * 1000;
const PERSONAL_CACHE_KEY = 'lotsgo:gem-prices';
const REFRESH_COOLDOWN_KEY = 'lotsgo:gem-prices:refresh-until';
const DESCENDING_GEM_LEVELS = [...GEM_LEVELS].reverse();
const LineAd = dynamic(() => import('@/app/ad/LineAd'), { ssr: false });
const BoxAd = dynamic(() => import('@/app/ad/BoxAd'), { ssr: false });

function formatUpdatedAt(updatedAt: number | null) {
    if (!updatedAt) return '아직 갱신된 데이터가 없습니다.';
    return new Intl.DateTimeFormat('ko-KR', {
        dateStyle: 'medium',
        timeStyle: 'short'
    }).format(new Date(updatedAt));
}
function getCacheKey(userId: string) {
    return `${PERSONAL_CACHE_KEY}:${userId}`;
}

function GemPriceCards({ data }: { data: GemPriceData | null }) {
    return <div className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 sm:p-5">
        {DESCENDING_GEM_LEVELS.map(level => {
            const value = data?.levels[String(level)] as GemPrice | undefined;
            const name = value?.name ?? `${level}레벨 ${level <= 10 ? '광휘의 보석' : '성휘의 보석'}`;
            return <article key={level} className="flex min-w-0 items-center gap-3 rounded-xl border border-default-200 bg-default-50/50 p-3 dark:border-white/10 dark:bg-white/[0.03]">
                <div className={clsx('flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-lg border p-[2px]', value?.grade ? getBackgroundByGrade(value.grade) : 'border-default-200 bg-default-100 dark:border-white/10 dark:bg-white/[0.06]')}>
                    {value?.icon ? <img src={value.icon} alt="" className="h-full w-full rounded-md object-contain"/> : <span className="text-default-400">—</span>}
                </div>
                <div className="min-w-0 grow">
                    <p className={clsx('truncate text-sm font-semibold', value?.grade ? getColorTextByGrade(value.grade) : 'text-default-500')} title={name}>{name}</p>
                    <p className="mt-1 flex items-center gap-1.5 text-sm font-bold tabular-nums text-amber-700 dark:text-amber-300">
                        {value?.price !== null && value?.price !== undefined ? <><img src="/icons/gold.png" alt="골드" className="h-4 w-4 shrink-0"/>{value.price.toLocaleString()}</> : <span className="text-default-400">가격 없음</span>}
                    </p>
                </div>
            </article>;
        })}
    </div>;
}
export default function GemPriceForm() {
    const isMobile = useMobileQuery();
    const router = useRouter();
    const isCheckedToken = useSelector((state: RootState) => state.login.isCheckedToken);
    const isLogined = useSelector((state: RootState) => state.login.isLogined);
    const userId = useSelector((state: RootState) => state.login.user.id);
    const hasApiKey = Boolean(useSelector((state: RootState) => state.login.user.apiKey));
    const [data, setData] = useState<GemPriceData | null>(null);
    const [dataSource, setDataSource] = useState<'shared' | 'personal'>('shared');
    const [loadError, setLoadError] = useState<string | null>(null);
    const [isLoadingPrices, setIsLoadingPrices] = useState(true);
    const [isRefreshing, setIsRefreshing] = useState(false);
    const [cooldownUntil, setCooldownUntil] = useState(0);
    const [now, setNow] = useState(() => Date.now());

    useLoadingTask('보석 시세를 불러오는 중이에요', isLoadingPrices || isRefreshing);

    useEffect(() => {
        let cancelled = false;

        const loadPrices = async () => {
            setIsLoadingPrices(true);
            if (userId) {
                const raw = localStorage.getItem(getCacheKey(userId));
                if (raw) {
                    try {
                        const cached = JSON.parse(raw) as { data?: unknown; expiresAt?: number };
                        if (typeof cached.expiresAt === 'number' && cached.expiresAt > Date.now()) {
                            const normalized = normalizeGemPriceData(cached.data);
                            if (hasGemPrices(normalized)) {
                                if (!cancelled) {
                                    setData(normalized);
                                    setDataSource('personal');
                                    setLoadError(null);
                                    setIsLoadingPrices(false);
                                }
                                return;
                            }
                        }
                    } catch {
                        // 잘못된 개인 캐시는 아래에서 제거합니다.
                    }

                    localStorage.removeItem(getCacheKey(userId));
                }
            }

            try {
                const response = await fetch('/api/addons/gems/refresh', { cache: 'no-store' });
                const body = await response.json().catch(() => ({}));
                const normalized = normalizeGemPriceData(body.data);
                if (!response.ok || !hasGemPrices(normalized)) throw new Error(body.error ?? '공용 보석 시세를 불러오지 못했습니다.');
                if (!cancelled) {
                    setData(normalized);
                    setDataSource('shared');
                    setLoadError(null);
                }
            } catch (error) {
                if (!cancelled) {
                    setData(null);
                    setDataSource('shared');
                    setLoadError(error instanceof Error ? error.message : '공용 보석 시세를 불러오지 못했습니다.');
                }
                console.error('Failed to load shared gem prices', error);
            } finally {
                if (!cancelled) setIsLoadingPrices(false);
            }
        };

        loadPrices();
        return () => {
            cancelled = true;
        };
    }, [userId]);

    useEffect(() => {
        const storedCooldown = Number(localStorage.getItem(REFRESH_COOLDOWN_KEY));
        if (Number.isFinite(storedCooldown) && storedCooldown > Date.now()) {
            setCooldownUntil(storedCooldown);
        }

        const interval = window.setInterval(() => {
            const current = Date.now();
            setNow(current);
            if (cooldownUntil > 0 && cooldownUntil <= current) {
                setCooldownUntil(0);
                localStorage.removeItem(REFRESH_COOLDOWN_KEY);
            }
        }, 1000);

        return () => window.clearInterval(interval);
    }, [cooldownUntil]);

    const cooldownSeconds = Math.max(0, Math.ceil((cooldownUntil - now) / 1000));
    const actionPath = '/addons/gems';
    const canRefresh = isCheckedToken && isLogined && hasApiKey && !isRefreshing && cooldownSeconds === 0;
    const sourceLabel = dataSource === 'personal' ? '내 API 키로 갱신한 시세' : '공용 시세';
    const updatedLabel = useMemo(() => formatUpdatedAt(data?.updatedAt ?? null), [data?.updatedAt]);

    const refreshPrices = async () => {
        if (!isCheckedToken || !isLogined) {
            router.push(`/login?returnTo=${encodeURIComponent(actionPath)}`);
            return;
        }
        if (!hasApiKey) {
            router.push(`/setting?tab=apikey&returnTo=${encodeURIComponent(actionPath)}`);
            return;
        }
        if (!canRefresh) return;

        const nextCooldown = Date.now() + REFRESH_COOLDOWN;
        setCooldownUntil(nextCooldown);
        localStorage.setItem(REFRESH_COOLDOWN_KEY, String(nextCooldown));
        setIsRefreshing(true);

        try {
            const token = sessionStorage.getItem('token');
            const response = await fetch('/api/addons/gems/refresh', {
                method: 'POST',
                headers: token ? { authorization: `Bearer ${token}` } : undefined
            });
            const body = await response.json().catch(() => ({}));
            if (!response.ok) {
                if (body.code === 'UNAUTHORIZED') {
                    router.push(`/login?returnTo=${encodeURIComponent(actionPath)}`);
                    return;
                }
                if (body.code === 'API_KEY_REQUIRED') {
                    router.push(`/setting?tab=apikey&returnTo=${encodeURIComponent(actionPath)}`);
                    return;
                }
                throw new Error(body.error ?? '보석 시세 갱신에 실패했습니다.');
            }

            const normalized = normalizeGemPriceData(body.data);
            if (!hasGemPrices(normalized) || !userId) throw new Error('보석 시세 응답을 해석하지 못했습니다.');

            setData(normalized);
            setDataSource('personal');
            setLoadError(null);
            localStorage.setItem(getCacheKey(userId), JSON.stringify({
                data: normalized,
                expiresAt: normalized.updatedAt + PERSONAL_CACHE_MAX_AGE
            }));
            addToast({ title: '갱신 완료', description: '현재 API 키 기준 보석 시세를 가져왔습니다.', color: 'success' });
        } catch (error) {
            addToast({
                title: '갱신 실패',
                description: error instanceof Error ? error.message : '보석 시세를 가져오지 못했습니다.',
                color: 'danger'
            });
        } finally {
            setIsRefreshing(false);
        }
    };

    return (
        <div className="w-full">
            <section className="overflow-hidden rounded-2xl border border-default-200/80 bg-content1 shadow-sm dark:border-white/10 dark:bg-[#18181b]">
                <div className="border-b border-default-200/80 px-4 py-4 dark:border-white/10 sm:px-5">
                    <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                        <div>
                            <h1 className="text-xl font-bold">보석 시세</h1>
                            <p className="mt-1 text-sm text-default-500">광휘와 성휘 보석의 거래소 최저가를 확인할 수 있습니다.</p>
                        </div>
                        <div className="flex flex-col items-end gap-1.5">
                            <div className="flex flex-wrap items-center justify-end gap-2">
                                <Button
                                    radius="lg"
                                    color="primary"
                                    isLoading={isRefreshing}
                                    isDisabled={!isCheckedToken || !isLogined || !hasApiKey || (hasApiKey && !canRefresh)}
                                    onPress={refreshPrices}
                                    className="font-semibold">
                                    {cooldownSeconds > 0 ? `${cooldownSeconds}초 후 갱신 가능` : '현재 가격 갱신'}
                                </Button>
                                {!isCheckedToken ? null : !isLogined ? (
                                    <Button as={Link} href={`/login?returnTo=${encodeURIComponent(actionPath)}`} radius="lg" variant="flat" color="secondary" className="font-semibold">
                                        로그인하기
                                    </Button>
                                ) : !hasApiKey ? (
                                    <Button as={Link} href={`/setting?tab=apikey&returnTo=${encodeURIComponent(actionPath)}`} radius="lg" variant="flat" color="secondary" className="font-semibold">
                                        API 키 등록하기
                                    </Button>
                                ) : null}
                            </div>
                            {!isCheckedToken ? null : !isLogined ? (
                                <p className="text-right text-xs text-default-500">로그인해야 현재 가격 갱신을 이용할 수 있습니다.</p>
                            ) : !hasApiKey ? (
                                <p className="text-right text-xs text-default-500">API 키를 등록해야 현재 가격 갱신을 이용할 수 있습니다.</p>
                            ) : null}
                        </div>
                    </div>
                </div>

                {loadError && <p role="alert" className="mx-4 mt-4 rounded-lg bg-danger-50 p-3 text-sm text-danger dark:bg-danger-900/20 sm:mx-5">{loadError}</p>}
                {(data || !loadError) && <GemPriceCards data={data}/>}

                {data && <div className="flex flex-col gap-1 border-t border-default-100 bg-default-50/70 px-4 py-3 text-xs dark:border-white/[0.06] dark:bg-white/[0.02] sm:flex-row sm:items-center sm:justify-between sm:px-5">
                    <p className="text-default-500">마지막 갱신 {updatedLabel}</p>
                    <p className="font-medium text-secondary-600 dark:text-secondary-400">{sourceLabel}</p>
                </div>}
            </section>
            {isMobile ? (
                <div className="flex w-full justify-center px-4">
                    <div className="mt-4 min-h-[100px] w-full max-w-[360px]">
                        <BoxAd isLoaded={true}/>
                    </div>
                </div>
            ) : (
                <div className="mt-8 flex w-full justify-center overflow-hidden px-4">
                    <div className="flex w-full max-w-[1240px] justify-center rounded-2xl bg-[#eeeeee] p-8 dark:bg-[#222222]">
                        <div className="min-h-[60px] max-h-[80px] w-full max-w-[970px]">
                            <LineAd isLoaded={true}/>
                        </div>
                    </div>
                </div>
            )}
            <Script
                async
                src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-1236449818258742"
                crossOrigin="anonymous"/>
        </div>
    );
}
