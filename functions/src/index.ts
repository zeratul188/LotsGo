import * as functions from 'firebase-functions';
import * as admin from 'firebase-admin';
import axios from 'axios';
import { onRequest } from "firebase-functions/v2/https";
import { onSchedule } from "firebase-functions/v2/scheduler";
import Redis from 'ioredis';

admin.initializeApp();
const firestore = admin.firestore();
const database = admin.database();

type RelicBook = {
  name: string,
  icon: string,
  price: number
}

// 1시간마다 최신 유물 각인서 가격 저장하기
export const updateRelicsBook = onRequest({
    secrets: ['LOSTARK_API_KEY']
}, async (req, res) =>  {
  try {
    const url = "https://developer-lostark.game.onstove.com/markets/items";
    const apiKey = process.env.LOSTARK_API_KEY;

    let page = 1;
    const allItems: RelicBook[] = [];
    const body = {
      Sort: "CURRENTMINPRICE",
      CategoryCode: 40000,
      ItemGrade: "유물",
      SortCondition: "DESC",
    };

    while(true) {
      console.log(`📄 페이지 ${page} 요청 중...`);

      const res = await axios.post(
        url,
        { ...body, PageNo: page },
        {
          headers: {
            Authorization: `Bearer ${apiKey}`,
            "Content-Type": "application/json"
          }
        }
      )

      const items = res.data.Items;
      if (!items || items.length === 0) {
        break;
      }

      for (const item of items) {
        const newItem: RelicBook = {
          name: item.Name.replaceAll('유물 ', ''),
          icon: item.Icon,
          price: item.CurrentMinPrice
        }
        allItems.push(newItem);
      }

      const pageSize = res.data.PageSize;
      if (pageSize) {
        if (items.length < pageSize) {
          break;
        }
      } else {
        break;
      }

      page++;
    }

    if (allItems.length > 0) {
      const relicsRef = database.ref('/relics');
      await relicsRef.set(allItems);
    }

    res.send("✅ 데이터 적용 완료");
  } catch (error) {
    console.error('Reset failed:', error);
    res.status(500).send('Reset failed');
  }
})

type RelicList = {
  year: number,
  month: number,
  day: number,
  price: number
}
type RelicItem = {
  name: string,
  list: RelicList[]
}

// 매일 12시 30분에 유각 시세 기록하기
export const writeRelicsBookPrice = functions.https.onRequest(async (req, res) => {
  try {
    const relicsRef = database.ref('/relics');
    const relicsSnapshot = await relicsRef.once('value');
    const relics = relicsSnapshot.val();
    const relicsArray: RelicBook[] = Object.values(relics);

    const storeRelicsRef = firestore.collection('relics');
    const snapshotRelics = await storeRelicsRef.get();
    const batch = firestore.batch();

    for (const item of relicsArray) {
      let isFound = false;
      snapshotRelics.forEach((doc) => {
        const data = doc.data();
        if (item.name === data.name) {
          let list: RelicList[] = data.list;
          const today = new Date();
          const newList: RelicList = {
            year: today.getFullYear(),
            month: today.getMonth()+1,
            day: today.getDate(),
            price: item.price
          }
          const findIndex = data.list.findIndex((i: any) => i.year === newList.year && i.month === newList.month && i.day === newList.day );
          if (findIndex === -1) {
            list.push(newList);

            //1년이 지난 데이터 삭제
            const now = new Date();
            const oneYearAgo = new Date(now);
            oneYearAgo.setFullYear(now.getFullYear() - 1);
            list = list.filter(item => {
              const itemDate = new Date(item.year, item.month - 1, item.day);
              return itemDate >= oneYearAgo;
            })

            const docRef = storeRelicsRef.doc(doc.id);
            batch.update(docRef, { list: list });
          }
          isFound = true;
        }
      });
      if (!isFound) {
        const list: RelicList[] = [];
        const today = new Date();
        const newList: RelicList = {
          year: today.getFullYear(),
          month: today.getMonth()+1,
          day: today.getDate(),
          price: item.price
        }
        list.push(newList);
        const newItem: RelicItem = {
          name: item.name,
          list: list
        }
        const newDocRef = storeRelicsRef.doc();
        batch.create(newDocRef, newItem);
      }
    }

    await batch.commit();
    res.status(200).send('✅ 데이터 적용 완료');
  } catch (error) {
    console.error('Reset failed:', error);
    res.status(500).send('Reset failed');
  }
})

function koreaDailyResetKey(now = new Date()): string {
  // UTC + 9 hours (KST), then move the 06:00 reset boundary back to midnight.
  return new Date(now.getTime() + 3 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

function koreaWeeklyResetKey(now = new Date()): string {
  const cycleDate = new Date(now.getTime() + 3 * 60 * 60 * 1000);
  const daysSinceWednesday = (cycleDate.getUTCDay() - 3 + 7) % 7;
  cycleDate.setUTCDate(cycleDate.getUTCDate() - daysSinceWednesday);
  return cycleDate.toISOString().slice(0, 10);
}

async function resetMembers(
  docs: admin.firestore.QueryDocumentSnapshot[],
  marker: 'lastDayChecklistResetKey' | 'lastWeekChecklistResetKey',
  cycleKey: string,
  transform: (checklist: any[], member: FirebaseFirestore.DocumentData) => any[],
  extraFields: Record<string, unknown> = {}
): Promise<void> {
  for (let index = 0; index < docs.length; index += 20) {
    await Promise.all(docs.slice(index, index + 20).map((doc) =>
      firestore.runTransaction(async (transaction) => {
        const current = await transaction.get(doc.ref);
        const data = current.data();
        if (!data || !Array.isArray(data.checklist) || data[marker] >= cycleKey) return;
        transaction.update(doc.ref, {
          checklist: transform(data.checklist, data),
          [marker]: cycleKey,
          ...extraFields
        });
      })
    ));
  }
}

// 매주 6시에 주간 숙제 초기화 함수
export const resetWeekChecklist = onRequest({
  timeoutSeconds: 300, // 5분
  memory: "512MiB",    // 메모리
  region: "asia-northeast3" // 리전
}, async (req, res) => {
  try {
    functions.logger.info("ENTER resetWeekChecklist");
    const cycleKey = koreaWeeklyResetKey();
    const biweeklyRef = database.ref('/checklist/biweekly');
    const stateRef = database.ref('/checklist/weeklyResetState');
    const previous = Number((await biweeklyRef.once('value')).val());
    const previousCount = Number.isInteger(previous) && previous >= 0 ? previous : 0;
    const stateResult = await stateRef.transaction((state: any) => {
      if (typeof state?.key === 'string' && state.key >= cycleKey) return;
      const stateCount = Number(state?.count);
      const base = Number.isInteger(stateCount) && stateCount >= 0
        ? Math.max(previousCount, stateCount) : previousCount;
      return { key: cycleKey, count: base + 1 };
    });
    const weeklyState = stateResult.snapshot.val();
    if (weeklyState?.key > cycleKey) {
      res.status(200).send('Newer weekly reset already started');
      return;
    }
    const biweekly = Number(weeklyState?.count);
    if (!Number.isInteger(biweekly)) throw new Error('Invalid weekly reset counter');
    await biweeklyRef.transaction((current: any) => {
      const value = Number(current);
      return Number.isInteger(value) && value > biweekly ? value : biweekly;
    });
    const membersRef = firestore.collection('members');
    const snapshot = await membersRef.get();
    await resetMembers(snapshot.docs, 'lastWeekChecklistResetKey', cycleKey, (checklist) =>
      checklist.map((section) => {
        if (!section || typeof section !== 'object') return section;
        return {
          ...section,
          checklist: (Array.isArray(section.checklist) ? section.checklist : []).map((item: any) => {
            if (!item || typeof item !== 'object') return item;
            return {
              ...item,
              items: (Array.isArray(item.items) ? item.items : []).map((it: any) => {
                if (!it || typeof it !== 'object') return it;
                let isDisable = it.isDisable === true;
                if (biweekly % 2 === 1 && !isDisable && it.isCheck && it.isBiweekly) isDisable = true;
                if (biweekly % 2 === 0) isDisable = false;
                return { ...it, isCheck: false, isDisable };
              })
            };
          }),
          otherGold: 0,
          otherGoldRecords: [],
          paradiseCheck: false,
          weeklist: (Array.isArray(section.weeklist) ? section.weeklist : []).map((item: any) =>
            item && typeof item === 'object' ? { ...item, isCheck: false } : item)
        };
      }));

    functions.logger.info('resetWeekChecklist success');
    res.status(200).send('Weekly reset complete');
  } catch (error) {
    console.error('Reset failed:', error);
    functions.logger.error('resetWeekChecklist failed', error as any);
    res.status(500).send('Reset failed');
  }
});

// 매일 6시에 일일 숙제 초기화 함수
export const resetDayChecklist = onRequest({
  timeoutSeconds: 300, // 5분
  memory: "512MiB",    // 메모리
  region: "asia-northeast3" // 리전
}, async (req, res) => {
  try {
    functions.logger.info("ENTER resetDayChecklist");
    const cycleKey = koreaDailyResetKey();
    const membersRef = firestore.collection('members');
    const snapshot = await membersRef.get();
    await resetMembers(snapshot.docs, 'lastDayChecklistResetKey', cycleKey, (checklist, member) =>
      checklist.map(section => {
            if (!section || typeof section !== 'object') return section;
            const day = section.day && typeof section.day === 'object' ? section.day : {};
            const daylist = Array.isArray(section.daylist) ? section.daylist : [];
            const adventure = Number.isInteger(day.adventure) ? Math.min(5, Math.max(0, day.adventure)) : 0;
            const previousRest = typeof day.adventureRest === 'number' && Number.isFinite(day.adventureRest)
                ? Math.min(10, Math.max(0, Math.round(day.adventureRest * 2) / 2)) : 0;
            const isLegacyDaySchema = Number(member.daySchemaVersion ?? 1) < 2;
            const newAdventureRest = isLegacyDaySchema ? 0 : Math.min(10, previousRest + (5 - adventure) * 0.5);
            const quest = Number.isInteger(day.quest) ? Math.min(3, Math.max(0, day.quest)) : 0;
            const currentQuestBonus = typeof day.questBonus === 'number' && Number.isFinite(day.questBonus)
                ? Math.min(100, Math.max(0, day.questBonus)) : 0;
            const newQuestBonus = Math.min(100, currentQuestBonus + (3 - quest) * 10);
            const updatedSection = {
                ...section,
                day: {
                    adventure: 0,
                    adventureRest: newAdventureRest,
                    adventureUsing: 0,
                    adventureRestUses: [],
                    quest: 0,
                    questBonus: newQuestBonus,
                    questUsing: 0
                },
                daylist: daylist.map((item: any) => item && typeof item === 'object'
                    ? { ...item, isCheck: false } : item)
            }
            return updatedSection;
        }), { daySchemaVersion: 2 });

    functions.logger.info('resetDayChecklist success');
    res.status(200).send('Daily reset complete');
  } catch (error) {
    console.error('Reset failed:', error);
    functions.logger.error('resetDayChecklist failed', error as any);
    res.status(500).send('Reset failed');
  }
});

// 매주 수요일 오전 10시 5분(한국 시간)에 공지·이벤트 캐시 삭제
export const removeCacheCalendarData = onSchedule({
  schedule: '5 10 * * 3',
  timeZone: 'Asia/Seoul',
  secrets: ['REDIS_URL']
}, async () => {
  const redisUrl = process.env.REDIS_URL;

  try {
    if (!redisUrl) {
      throw new Error('REDIS_URL is undefined');
    }

    const redis = new Redis(redisUrl, {
      lazyConnect: true,
      maxRetriesPerRequest: 1,
      connectTimeout: 5000,
      tls: {}
    });

    await redis.connect();
    const deletedKeys = await redis.del('calendar', 'events', 'notices:v2');
    await redis.quit();

    functions.logger.info('Scheduled cache reset complete', {
      deletedKeys,
      schedule: 'Wednesday 10:05 Asia/Seoul'
    });
  } catch (error) {
    functions.logger.error('Scheduled cache reset failed', error as any);
    throw error;
  }
});

type GemPriceValue = {
  price: number | null,
  icon: string | null,
  grade: string | null,
  name: string | null
}

type GemAuctionItem = {
  Name?: string,
  Icon?: string,
  Grade?: string,
  AuctionInfo?: {
    BuyPrice?: number
  }
}

type GemAuctionResponse = {
  Items?: GemAuctionItem[]
}

const GEM_LEVELS = [5, 6, 7, 8, 9, 10];
const GEM_CATEGORY_CODE = 210000;

function createEmptyGemPrice(): GemPriceValue {
  return { price: null, icon: null, grade: null, name: null };
}

function selectLowerGemPrice(current: GemPriceValue, item: GemAuctionItem): GemPriceValue {
  const price = Number(item.AuctionInfo?.BuyPrice);
  if (!Number.isFinite(price) || price <= 0) return current;
  if (current.price !== null && current.price <= price) return current;

  return {
    price,
    icon: typeof item.Icon === 'string' ? item.Icon : null,
    grade: typeof item.Grade === 'string' ? item.Grade : null,
    name: typeof item.Name === 'string' ? item.Name : null
  };
}

async function loadScheduledGemAuctionPrice(apiKey: string, level: number, kind: '겁화' | '작열'): Promise<GemPriceValue> {
  const response = await axios.post<GemAuctionResponse>(
    'https://developer-lostark.game.onstove.com/auctions/items',
    {
      Sort: 'BUY_PRICE',
      CategoryCode: GEM_CATEGORY_CODE,
      CharacterClass: null,
      ItemTier: 4,
      ItemGrade: null,
      ItemLevel: null,
      ItemName: `${level}레벨 ${kind}의 보석`,
      PageNo: 0,
      SortCondition: 'ASC'
    },
    {
      headers: {
        Authorization: `Bearer ${apiKey}`,
        Accept: 'application/json',
        'Content-Type': 'application/json'
      },
      timeout: 15000
    }
  );

  let result = createEmptyGemPrice();

  for (const item of response.data.Items ?? []) {
    result = selectLowerGemPrice(result, item);
  }

  return result;
}

// 한국 시간 기준 00·03·06·09·12·15·18·21시에 공용 보석 시세 갱신
export const updateGemPrices = onSchedule({
  schedule: '0 */3 * * *',
  timeZone: 'Asia/Seoul',
  region: 'asia-northeast3',
  timeoutSeconds: 120,
  secrets: ['LOSTARK_API_KEY']
}, async () => {
  const apiKey = process.env.LOSTARK_API_KEY;
  if (!apiKey) throw new Error('LOSTARK_API_KEY is undefined');

  const entries = await Promise.all(
    GEM_LEVELS.map(async (level) => {
      const [damage, cooldown] = await Promise.all([
        loadScheduledGemAuctionPrice(apiKey, level, '겁화'),
        loadScheduledGemAuctionPrice(apiKey, level, '작열')
      ]);
      const prices = [damage.price, cooldown.price]
        .filter((price): price is number => price !== null);
      return [String(level), {
        lowestPrice: prices.length > 0 ? Math.min(...prices) : null,
        damage,
        cooldown
      }] as const;
    })
  );
  const levels = Object.fromEntries(entries);

  await database.ref('/gem-prices/current').set({
    version: 1,
    updatedAt: Date.now(),
    levels
  });

  functions.logger.info('Gem price snapshot updated', {
    levels: GEM_LEVELS.length,
    schedule: 'Every 3 hours Asia/Seoul'
  });
});

type HoningMarketItem = {
  Name?: string,
  Icon?: string,
  Grade?: string,
  BundleCount?: number,
  CurrentMinPrice?: number
}

type HoningMarketResponse = {
  Items?: HoningMarketItem[]
}

const HONING_MARKET_MATERIALS = [
  { key: 'destiny-shard-pouch-large', name: '운명의 파편 주머니(대)' },
  { key: 'destiny-destruction-stone', name: '운명의 파괴석' },
  { key: 'destiny-destruction-crystal', name: '운명의 파괴석 결정' },
  { key: 'destiny-guardian-stone', name: '운명의 수호석' },
  { key: 'destiny-guardian-crystal', name: '운명의 수호석 결정' },
  { key: 'destiny-leapstone', name: '운명의 돌파석' },
  { key: 'great-destiny-leapstone', name: '위대한 운명의 돌파석' },
  { key: 'abidos-fusion-material', name: '아비도스 융화 재료' },
  { key: 'superior-abidos-fusion-material', name: '상급 아비도스 융화 재료' },
  { key: 'lava-breath', name: '용암의 숨결' },
  { key: 'glacier-breath', name: '빙하의 숨결' },
  { key: 'tailoring-upheaval-11-14', name: '재봉술 : 업화 [11-14]' },
  { key: 'tailoring-upheaval-15-18', name: '재봉술 : 업화 [15-18]' },
  { key: 'tailoring-upheaval-19-20', name: '재봉술 : 업화 [19-20]' },
  { key: 'metallurgy-upheaval-11-14', name: '야금술 : 업화 [11-14]' },
  { key: 'metallurgy-upheaval-15-18', name: '야금술 : 업화 [15-18]' },
  { key: 'metallurgy-upheaval-19-20', name: '야금술 : 업화 [19-20]' },
  { key: 'tailoring-thrill-12-15', name: '재봉술 : 전율 [12-15]' },
  { key: 'tailoring-thrill-16-19', name: '재봉술 : 전율 [16-19]' },
  { key: 'metallurgy-thrill-12-15', name: '야금술 : 전율 [12-15]' },
  { key: 'metallurgy-thrill-16-19', name: '야금술 : 전율 [16-19]' }
] as const;

async function loadScheduledHoningMaterialPrice(apiKey: string, material: typeof HONING_MARKET_MATERIALS[number]) {
  const response = await axios.post<HoningMarketResponse>(
    'https://developer-lostark.game.onstove.com/markets/items',
    {
      Sort: 'CURRENT_MIN_PRICE',
      CategoryCode: 50000,
      CharacterClass: null,
      ItemTier: 4,
      ItemGrade: null,
      ItemName: material.name,
      PageNo: 1,
      SortCondition: 'ASC'
    },
    {
      headers: {
        Authorization: `Bearer ${apiKey}`,
        Accept: 'application/json',
        'Content-Type': 'application/json'
      },
      timeout: 15000
    }
  );

  const matchingItems = (response.data.Items ?? [])
    .filter((item) => item.Name === material.name)
    .filter((item) => Number.isFinite(Number(item.CurrentMinPrice)) && Number(item.CurrentMinPrice) > 0);
  const lowest = matchingItems.reduce<HoningMarketItem | null>((current, item) => {
    if (!current || Number(item.CurrentMinPrice) < Number(current.CurrentMinPrice)) return item;
    return current;
  }, null);

  return {
    name: material.name,
    price: lowest ? Number(lowest.CurrentMinPrice) : null,
    bundleCount: lowest && Number(lowest.BundleCount) > 0 ? Number(lowest.BundleCount) : 1,
    icon: typeof lowest?.Icon === 'string' ? lowest.Icon : null,
    grade: typeof lowest?.Grade === 'string' ? lowest.Grade : null
  };
}

// 한국 시간 기준 00·03·06·09·12·15·18·21시에 공용 재련 재료 시세 갱신
export const updateHoningMaterialPrices = onSchedule({
  schedule: '0 */3 * * *',
  timeZone: 'Asia/Seoul',
  region: 'asia-northeast3',
  timeoutSeconds: 120,
  secrets: ['LOSTARK_API_KEY']
}, async () => {
  const apiKey = process.env.LOSTARK_API_KEY;
  if (!apiKey) throw new Error('LOSTARK_API_KEY is undefined');

  const entries = await Promise.all(HONING_MARKET_MATERIALS.map(async (material) => {
    const price = await loadScheduledHoningMaterialPrice(apiKey, material);
    return [material.key, price] as const;
  }));

  await database.ref('/honing-material-prices/current').set({
    version: 1,
    updatedAt: Date.now(),
    items: Object.fromEntries(entries)
  });

  functions.logger.info('Honing material price snapshot updated', {
    items: HONING_MARKET_MATERIALS.length,
    schedule: 'Every 3 hours Asia/Seoul'
  });
});

// firebase functions:secrets:set LOSTARK_API_KEY
// firebase deploy --only functions:resetWeekChecklist
