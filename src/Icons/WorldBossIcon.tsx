export default function WorldBossIcon({ className = "h-5 w-5" }: { className?: string }) {
    return (
        <svg aria-hidden="true" viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M3 3.5C2 7.5 3.2 11.2 6.8 12.6L8.2 17.3 10.3 19.2 12 18.2 13.7 19.2 15.8 17.3 17.2 12.6C20.8 11.2 22 7.5 21 3.5L18.1 6.8 17.2 9.3C15.7 8.1 14 7.5 12 7.5S8.3 8.1 6.8 9.3L5.9 6.8 3 3.5Z"/>
            <path d="M9.4 12.5 12 14.2l2.6-1.7M12 14.2v4"/>
        </svg>
    );
}
