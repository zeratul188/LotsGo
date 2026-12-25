import Link from 'next/link';

type MaintenanceNoticeProps = {
    feature: string;
};

export default function MaintenanceNotice({ feature }: MaintenanceNoticeProps) {
    return (
        <main className="flex min-h-[70vh] items-center justify-center px-4 py-16">
            <section className="w-full max-w-lg rounded-2xl border border-zinc-200 bg-white px-6 py-12 text-center shadow-sm dark:border-zinc-800 dark:bg-zinc-900 sm:px-10">
                <div className="mx-auto mb-6 flex size-20 items-center justify-center rounded-2xl bg-amber-50 text-amber-500 dark:bg-amber-500/10 dark:text-amber-400">
                    <svg aria-hidden="true" viewBox="0 0 64 64" fill="none" className="size-12" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M12 51h40M17 51 29 15h6l12 36M22 36h20M26 25h12" />
                        <path d="M17 44h30" />
                    </svg>
                </div>
                <p className="mb-2 text-sm font-semibold text-amber-600 dark:text-amber-400">{feature}</p>
                <h1 className="text-2xl font-bold text-zinc-900 dark:text-zinc-50 sm:text-3xl">2부 업데이트로 내부 공사 중입니다</h1>
                <p className="mt-4 text-sm leading-6 text-zinc-600 dark:text-zinc-400">
                    새로 바뀐 로스트아크에 맞춰 {feature} 기능을 정비하고 있습니다.<br />
                    준비가 끝나면 다시 이용하실 수 있습니다.
                </p>
                <Link href="/" className="mt-8 inline-flex min-h-10 items-center justify-center rounded-lg bg-amber-500 px-5 text-sm font-semibold text-white transition-colors hover:bg-amber-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-500">
                    메인으로 돌아가기
                </Link>
            </section>
        </main>
    );
}
