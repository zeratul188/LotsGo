'use client'
import { useCallback, useEffect, useRef, useState } from "react";
import { LoadingComponent } from "../UtilsCompnents";
import { ArkGridSimple, EngravingComponent, GemComponent, InfomationComponent, NotFoundComponent, StatComponent, useCharacterForm } from "./ui/CharacterForm"
import { ExpeditionComponent, HistoryComponent, RecentCharacterSearchMenu, SearchComponent } from "./ui/CharacterSearchSections"
import { useSearchParams } from "next/navigation";
import { Button, Divider, Input, Tooltip } from "@heroui/react";
import { handleSearch, loadProfile, LoadProfileUI, UpdatePayload, UpdateUI, useClickUpdate } from "./lib/characterFeat";
import { useMobileQuery } from "@/utiils/utils";
import LineAd from "../ad/LineAd";
import BoxAd from "../ad/BoxAd";
import Script from "next/script";
import FixedLineAd from "../ad/FixedLineAd";
import { ArkGridComponent } from "./ui/ArkGridForm";
import { ProfileComponent } from "./ui/CharacterProfile";
import AbilityEquipmentForm from "./ui/AbilityEquipmentForm";
import ArkPassiveSummary from "./ui/ArkPassiveSummary";
import { SkillComponent } from "./ui/SkillForm";
import { PointComponent } from "./ui/PointForm";
import { AvatarComponent } from "./ui/AvatarForm";
import { ExpeditionsComponent } from "./ui/ExpeditionForm";
import { CharacterHistory, getRecentCharacterHistory } from "./lib/history";
import { useLoadingTask } from "../components/loading/LoadingProgress";

function RefreshIcon({ className }: { className?: string }) {
    return (
        <svg
            aria-hidden="true"
            className={className}
            fill="none"
            viewBox="0 0 24 24"
            xmlns="http://www.w3.org/2000/svg">
            <path
                d="M20 11a8.1 8.1 0 0 0-14.9-4.4L3 9"
                stroke="currentColor"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2"/>
            <path
                d="M3 4v5h5M4 13a8.1 8.1 0 0 0 14.9 4.4L21 15"
                stroke="currentColor"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2"/>
            <path
                d="M21 20v-5h-5"
                stroke="currentColor"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2"/>
        </svg>
    );
}

export default function CharacterClient() {
    const characterForm = useCharacterForm();
    useLoadingTask("전투정보실 정보를 저장하는 중이에요", characterForm.isSavingProfile);
    const searchParams = useSearchParams();
    const nickname = searchParams.get('nickname');
    const isMobile = useMobileQuery();
    const [selectedTab, setSelectedTab] = useState("ability");
    const [tabIndicator, setTabIndicator] = useState({ left: 0, width: 0 });
    const tabListRef = useRef<HTMLDivElement | null>(null);
    const tabButtonRefs = useRef<Record<string, HTMLButtonElement | null>>({});
    const syncTabIndicator = useCallback(() => {
        const activeTab = tabButtonRefs.current[selectedTab];
        if (!activeTab) {
            return;
        }

        setTabIndicator((current) => {
            const next = { left: activeTab.offsetLeft, width: activeTab.offsetWidth };
            return current.left === next.left && current.width === next.width ? current : next;
        });
    }, [selectedTab]);

    useEffect(() => {
        const frame = requestAnimationFrame(syncTabIndicator);
        const resizeObserver = new ResizeObserver(syncTabIndicator);
        const tabList = tabListRef.current;
        const activeTab = tabButtonRefs.current[selectedTab];

        if (tabList) {
            resizeObserver.observe(tabList);
        }
        if (activeTab) {
            resizeObserver.observe(activeTab);
        }

        return () => {
            cancelAnimationFrame(frame);
            resizeObserver.disconnect();
        };
    }, [characterForm.characterInfo, characterForm.isLoading, selectedTab, syncTabIndicator]);

    useEffect(() => {
        if (nickname) {
            characterForm.setSearched(true);
            characterForm.setLoading(true);
            characterForm.setNickname(nickname);
        }
        const storedTime = localStorage.getItem('refreshCooldownTime');
        if (storedTime) {
            const cooldownEnd = parseInt(storedTime, 10);
            const now = Date.now();
            const diff = cooldownEnd - now;
            if (diff > 0) {
                characterForm.setDisable(true);
                const timer = setTimeout(() => {
                    characterForm.setDisable(false);
                }, diff);
                return () => clearTimeout(timer);
            }
        }
    }, []);

    const loadProfileUI: LoadProfileUI = {
        setSearched: characterForm.setSearched,
        setLoading: characterForm.setLoading,
        setNickname: characterForm.setNickname,
        setNothing: characterForm.setNothing,
        setExpeditions: characterForm.setExpeditions,
        setBadge: characterForm.setBadge,
        setSavingProfile: characterForm.setSavingProfile,
        setCharacterInfo: characterForm.setCharacterInfo,
        setTitles: characterForm.setTitles,
        setAttackPieces: characterForm.setAttackPieces,
        setSupporterPieces: characterForm.setSupporterPieces,
    }

    useEffect(() => {
        let isCurrent = true;
        if (characterForm.nickname !== '') {
            document.title = `${characterForm.nickname}님의 전투정보실`
            void loadProfile(characterForm.nickname, loadProfileUI, () => isCurrent);
        } else {
            document.title = `전투정보실 · 로츠고 Lot's Go`
        }
        return () => { isCurrent = false; };
    }, [characterForm.nickname]);

    const [inputSearch, setInputSearch] = useState('');
    const [recentSearches, setRecentSearches] = useState<CharacterHistory[]>([]);
    const [isRecentSearchOpen, setRecentSearchOpen] = useState(false);
    const recentSearchRef = useRef<HTMLDivElement | null>(null);

    useEffect(() => {
        const handlePointerDown = (event: PointerEvent) => {
            if (!recentSearchRef.current?.contains(event.target as Node)) {
                setRecentSearchOpen(false);
            }
        };

        document.addEventListener('pointerdown', handlePointerDown);
        return () => document.removeEventListener('pointerdown', handlePointerDown);
    }, []);

    const openRecentSearches = () => {
        setRecentSearches(getRecentCharacterHistory(5));
        setRecentSearchOpen(true);
    };

    const searchOtherCharacter = (searchValue: string) => {
        const trimmedSearch = searchValue.trim();
        if (!trimmedSearch) {
            return;
        }

        handleSearch(trimmedSearch, characterForm.setSearched, characterForm.setLoading, characterForm.setNickname);
        const params = new URLSearchParams(window.location.search);
        params.set("nickname", trimmedSearch);
        const newUrl = `${window.location.pathname}?${params.toString()}`;
        window.history.pushState({}, "", newUrl);
        setInputSearch('');
        setRecentSearchOpen(false);
    };

    if (!characterForm.isSearched) {
        return (
            <div className="min-h-[calc(100vh-65px)] p-5 w-full max-w-[1280px] mx-auto">
                <SearchComponent 
                    setSearched={characterForm.setSearched} 
                    setLoading={characterForm.setLoading}
                    setNickname={characterForm.setNickname}/>
                <Divider/>
                {isMobile ? (
                    <div className="w-full flex justify-center px-4 overflow-hidden mt-8 mb-8">
                        <div className="w-full max-w-[970px] min-h-[60px] max-h-[80px]">
                            <LineAd isLoaded={true}/>
                        </div>
                    </div>
                ) : (
                    <div className="w-full flex justify-center mt-8 overflow-hidden mb-8">
                        <div className="w-full max-w-[1240px] flex justify-center rounded-2xl bg-[#eeeeee] dark:bg-[#222222] p-4 mx-4">
                            <FixedLineAd isLoaded={true}/>
                        </div>
                    </div>
                )}
                <InfomationComponent/>
                <div className="mx-auto mt-4 grid w-full grid-cols-1 items-start gap-3 sm:grid-cols-2">
                    <HistoryComponent 
                        setSearched={characterForm.setSearched} 
                        setLoading={characterForm.setLoading}
                        setNickname={characterForm.setNickname}/>
                    <ExpeditionComponent 
                        setSearched={characterForm.setSearched} 
                        setLoading={characterForm.setLoading}
                        setNickname={characterForm.setNickname}/>
                </div>
            </div>
        )
    }

    if (characterForm.isLoading) {
        return (
            <>
                <LoadingComponent
                    heightStyle="min-h-[calc(100vh-65px)]"
                    message="전투정보실 데이터를 불러오고 있어요"
                    detail="프로필과 장비, 보석, 아크 패시브 정보를 분석하고 있습니다."/>
                </>
        )
    }

    if (characterForm.isNothing) {
        return <NotFoundComponent
            nickname={characterForm.nickname}
            setSearched={characterForm.setSearched} 
            setLoading={characterForm.setLoading}
            setNickname={characterForm.setNickname}/>
    }

    if (!characterForm.characterInfo) {
        return (
            <LoadingComponent
                heightStyle="min-h-[calc(100vh-65px)]"
                message="캐릭터 정보를 정리하고 있어요"
                detail="불러온 전투 데이터를 화면에 맞게 구성하고 있습니다."/>
        )
    }

    const tabs = [
        { id: 'ability', label: '능력치' },
        { id: 'skill', label: '스킬' },
        { id: 'arkgrid', label: '아크그리드' },
        { id: 'story', label: '수집형 포인트' },
        { id: 'cody', label: '아바타' },
        { id: 'expedition', label: '원정대' }
    ];
    const selectedTabItem = tabs.find((tab) => tab.id === selectedTab) ?? tabs[0];

    const updateUI: UpdateUI = {
        setDisable: characterForm.setDisable,
        setCharacterInfo: characterForm.setCharacterInfo,
        setExpeditions: characterForm.setExpeditions,
        setLoadingUpdate: characterForm.setLoadingUpdate,
        setTitles: characterForm.setTitles,
        setAttackPieces: characterForm.setAttackPieces,
        setSupportorPieces: characterForm.setSupporterPieces,
    }
    const updatePayload: UpdatePayload = {
        nickname: characterForm.nickname,
        expeditions: characterForm.expeditions,
        titles: characterForm.titles,
        attackPieces: characterForm.attackPieces,
        supportorPieces: characterForm.supporterPieces
    }
    const onClickUpdate = useClickUpdate(updateUI, updatePayload);

    return (
        <>
            <div className="w-full">
                <ProfileComponent info={characterForm.characterInfo} isBadge={characterForm.isBadge}/>
                {isMobile ? (
                    <div className="mt-4 flex w-full justify-center overflow-hidden px-4">
                        <div className="min-h-[60px] max-h-[80px] w-full max-w-[970px]">
                            <LineAd isLoaded={true}/>
                        </div>
                    </div>
                ) : (
                    <div className="mt-4 flex w-full justify-center overflow-hidden">
                        <div className="mx-4 flex w-full max-w-[1240px] justify-center rounded-2xl bg-[#eeeeee] p-4 dark:bg-[#222222]">
                            <FixedLineAd isLoaded={true}/>
                        </div>
                    </div>
                )}
                <div className="min-h-[calc(100vh-65px)] p-5 w-full max-w-[1280px] mx-auto">
                    <div className="rounded-2xl border border-default-200 bg-white p-2 shadow-sm dark:border-white/10 dark:bg-[#171717] md960:flex md960:items-center md960:gap-3">
                    <div className="min-w-0 grow overflow-x-auto rounded-xl bg-gradient-to-r from-default-100 via-primary-50/80 to-default-100 scrollbar-hide dark:from-white/[0.05] dark:via-primary/10 dark:to-white/[0.05]">
                        <div ref={tabListRef} role="tablist" aria-label="전투정보실 메뉴" className="relative flex w-max min-w-full gap-1 p-1">
                            <span
                                aria-hidden="true"
                                className={`pointer-events-none absolute inset-y-1 left-0 rounded-lg border border-primary/15 bg-white shadow-[0_3px_12px_rgba(0,111,238,0.14)] transition-[width,transform,opacity] duration-300 ease-out dark:border-primary/30 dark:bg-primary/20 dark:shadow-[0_3px_14px_rgba(0,111,238,0.16)] ${tabIndicator.width > 0 ? "opacity-100" : "opacity-0"}`}
                                style={{
                                    width: tabIndicator.width,
                                    transform: `translateX(${tabIndicator.left}px)`
                                }}/>
                            {tabs.map((tab) => (
                                <button
                                    ref={(element) => {
                                        tabButtonRefs.current[tab.id] = element;
                                    }}
                                    key={tab.id}
                                    type="button"
                                    role="tab"
                                    aria-selected={selectedTab === tab.id}
                                    className={selectedTab === tab.id
                                        ? "relative z-10 h-10 shrink-0 cursor-pointer rounded-lg px-4 text-sm font-bold text-primary outline-none transition-colors duration-300 focus-visible:ring-2 focus-visible:ring-primary/40 focus-visible:ring-inset"
                                        : "relative z-10 h-10 shrink-0 cursor-pointer rounded-lg px-4 text-sm font-semibold text-default-500 outline-none transition-colors duration-300 hover:text-foreground focus-visible:ring-2 focus-visible:ring-primary/40 focus-visible:ring-inset"}
                                    onClick={() => setSelectedTab(tab.id)}>
                                    {tab.label}
                                </button>
                            ))}
                        </div>
                    </div>
                    <div className="mt-2 flex w-full flex-col items-center gap-2 md960:mt-0 md960:w-auto md960:shrink-0 md960:flex-row">
                        <div ref={recentSearchRef} className="relative w-full md960:w-[220px]">
                            <Input
                                radius="lg"
                                variant="bordered"
                                aria-label="다른 캐릭터 검색"
                                placeholder="다른 캐릭터 검색"
                                value={inputSearch}
                                onValueChange={setInputSearch}
                                onFocus={openRecentSearches}
                                maxLength={12}
                                startContent={<span className="text-lg text-default-400">⌕</span>}
                                className="w-full"
                                classNames={{
                                    inputWrapper: "h-10 border-default-200 bg-default-50 shadow-none data-[hover=true]:border-primary/50 dark:border-white/10 dark:bg-white/[0.05]",
                                    input: "text-sm"
                                }}
                                onKeyDown={(event) => {
                                    if (event.key === 'Enter') {
                                        event.preventDefault();
                                        searchOtherCharacter(inputSearch);
                                    } else if (event.key === 'Escape') {
                                        setRecentSearchOpen(false);
                                    }
                                }}/>
                            {isRecentSearchOpen ? (
                                <RecentCharacterSearchMenu
                                    historys={recentSearches}
                                    onSelect={searchOtherCharacter}/>
                            ) : null}
                        </div>
                        <Tooltip showArrow content="해당 캐릭터 접속을 종료하고 갱신해주세요.">
                            <Button
                                radius="lg"
                                color="primary"
                                isDisabled={characterForm.isDisable || characterForm.isLoadingUpdate}
                                className="h-10 w-full min-w-28 font-bold md960:w-auto"
                                onPress={onClickUpdate}>
                                <RefreshIcon className={`h-[18px] w-[18px] ${characterForm.isLoadingUpdate ? "animate-spin [animation-direction:reverse]" : ""}`}/>
                                정보 갱신
                            </Button>
                        </Tooltip>
                    </div>
                    </div>
                    <div className="pt-5">
                        {selectedTabItem.id === 'ability' ? (
                            <>
                                <AbilityEquipmentForm info={characterForm.characterInfo}/>
                                <GemComponent info={characterForm.characterInfo}/>
                                <div className="mt-5 grid grid-cols-1 items-stretch gap-5 lg:grid-cols-3">
                                    <StatComponent info={characterForm.characterInfo} inAbilityGrid/>
                                    <EngravingComponent info={characterForm.characterInfo} inAbilityGrid/>
                                    <ArkGridSimple info={characterForm.characterInfo} inAbilityGrid/>
                                </div>
                                <ArkPassiveSummary info={characterForm.characterInfo}/>
                            </>
                        ) : selectedTabItem.id === 'skill' ? (
                            <SkillComponent info={characterForm.characterInfo}/>
                        ) : selectedTabItem.id === 'story' ? (
                            <PointComponent info={characterForm.characterInfo}/>
                        ) : selectedTabItem.id === 'cody' ? (
                            <AvatarComponent info={characterForm.characterInfo}/>
                        ) : selectedTabItem.id === 'expedition' ? (
                            <ExpeditionsComponent expeditions={characterForm.expeditions}/>
                        ) : selectedTabItem.id === 'arkgrid' ? (
                            <ArkGridComponent info={characterForm.characterInfo}/>
                        ) : (
                            <div role="tabpanel" className="rounded-2xl border border-default-200 bg-content1 px-5 py-16 text-center shadow-sm dark:border-white/10 dark:bg-[#171717]">
                                <p className="text-lg font-semibold text-foreground">{selectedTabItem.label} 재구성 중</p>
                                <p className="mt-2 text-sm text-default-500">2부 업데이트에 맞춰 새 화면을 준비하고 있습니다.</p>
                            </div>
                        )}
                    </div>
                    {isMobile ? (
                        <div className="mt-4 flex w-full justify-center px-4">
                            <div className="min-h-[100px] w-full max-w-[360px]">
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
                </div>
                <Script
                    async
                    src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-1236449818258742"
                    crossOrigin="anonymous"/>
            </div>
        </>
    )
}
