import type { ReactNode } from "react";

export type SettingMenuIconName = 'expeditions' | 'setting' | 'apikey' | 'history' | 'change-password' | 'exit-site';

const iconPaths: Record<SettingMenuIconName, ReactNode> = {
    expeditions: <><circle cx="9" cy="8" r="3"/><path d="M3 20v-1a6 6 0 0 1 12 0v1M17 5a3 3 0 0 1 0 6M17 14a5 5 0 0 1 4 5v1"/></>,
    setting: <><path d="M4 7h10M18 7h2M4 12h3M11 12h9M4 17h11M19 17h1"/><circle cx="16" cy="7" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="17" r="2"/></>,
    apikey: <><circle cx="8" cy="15" r="4"/><path d="m11 12 9-9 2 2-2 2 1 1-2 2-1-1-3 3M6.5 16.5h.01"/></>,
    history: <><path d="M3 12a9 9 0 1 0 3-6.7M3 4v5h5M12 7v5l3 2"/></>,
    'change-password': <><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3"/></>,
    'exit-site': <><path d="M4 7h16M10 7V5h4v2M6 7l1 14h10l1-14M10 11v6M14 11v6"/></>
};

export function SettingMenuIcon({ name }: { name: SettingMenuIconName }) {
    return <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{iconPaths[name]}</svg>;
}
