import { decrypt } from "@/utiils/crypto";
import HomeClient from "./HomeClient";
import { cookies } from 'next/headers';
import { loadEvents, loadNotices } from "./home/lib/calendarServer";
import { loadMajorUpdates } from "./home/lib/majorUpdatesServer";

const secretKey = process.env.NEXT_PUBLIC_SECRET_KEY ? process.env.NEXT_PUBLIC_SECRET_KEY : 'null';

export default async function Home() {
  const cookieStore = cookies();
  const cookieApiKey = (await cookieStore).get('userApiKey')?.value;
  let apiKey = undefined;
  if (cookieApiKey) {
    apiKey = decrypt(cookieApiKey, secretKey);
  }

  const [notices, events, majorUpdates] = await Promise.all([
      loadNotices(apiKey),
      loadEvents(apiKey),
      loadMajorUpdates()
  ]);

  return (
    <HomeClient
      notices={notices}
      events={events}
      majorUpdates={majorUpdates}/>
  )
}
