"use client";

import { Suspense } from "react";
import DiscordComponent from "@/app/setting/ui/DiscordForm";
import DiscordServerSection from "./DiscordServerSection";

export default function DiscordClient() {
    return <main className="mx-auto min-h-[calc(100vh-65px)] w-full max-w-[1240px] px-4 py-8 sm:px-6 sm:py-10">
        <Suspense fallback={<div className="min-h-40 rounded-2xl bg-default-100"/>}>
            <DiscordComponent standalone/>
            <DiscordServerSection/>
        </Suspense>
    </main>;
}
