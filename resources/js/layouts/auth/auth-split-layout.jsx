import AppLogoIcon from '@/components/app/app-logo-icon';
import { useSettings } from '@/lib/pos-store';
import { Link } from '@inertiajs/react';
import { useId } from 'react';

/**
 * Split auth screen: brand hero panel on the left (desktop), form on the right.
 * Name, logo and brand color come from System Settings.
 */
export default function AuthSplitLayout({ children, title, description }) {
    const { storeName } = useSettings();
    return (
        <div className="bg-background text-foreground grid min-h-dvh lg:grid-cols-[minmax(0,1fr)_auto]">
            <aside className="hidden p-3 lg:block">
                <Hero storeName={storeName} />
            </aside>

            <main className="flex flex-col justify-center px-6 py-10 sm:px-10 lg:w-[440px] lg:px-12">
                <div className="mx-auto w-full max-w-sm">
                    <Link href={route('home')} className="mb-8 flex items-center gap-2.5 lg:hidden">
                        <AppLogoIcon className="size-9" />
                        <span className="truncate text-lg font-extrabold tracking-tight uppercase">{storeName}</span>
                    </Link>
                    <h1 className="text-xl font-bold tracking-tight sm:text-2xl">{title}</h1>
                    {description && <p className="text-muted-foreground mt-1.5 text-sm">{description}</p>}
                    <div className="mt-7">{children}</div>
                </div>
            </main>
        </div>
    );
}

function Hero({ storeName }) {
    return (
        <div className="relative flex h-full min-h-[560px] flex-col overflow-hidden rounded-3xl bg-[#07080d] p-10 text-white xl:p-12">
            <Waves />
            <Orb />

            <Link href={route('home')} className="relative flex items-center gap-2.5">
                <AppLogoIcon className="size-8" />
                <span className="truncate text-base font-bold tracking-tight">{storeName}</span>
            </Link>

            <div className="relative mt-14 max-w-md">
                <h2 className="text-3xl leading-tight font-semibold tracking-tight xl:text-[2.6rem]">
                    Every sale, every shelf, every shift — in one place.
                </h2>
                <p className="mt-4 max-w-sm text-sm leading-relaxed text-white/60">
                    Fast billing at the counter, live stock and clear daily reports, built for the way your shop really runs.
                </p>
            </div>

            <p className="relative mt-auto text-xs text-white/45">
                © {new Date().getFullYear()} {storeName}. All rights reserved.
            </p>
        </div>
    );
}

/** Flowing light ribbons drawn in the brand color (and second gradient color, if set). */
function Waves() {
    const id = useId().replace(/:/g, '');
    const c1 = { stopColor: 'var(--primary)' };
    const c2 = { stopColor: 'var(--primary-2, var(--primary))' };
    return (
        <svg
            className="pointer-events-none absolute inset-0 size-full"
            viewBox="0 0 800 1000"
            preserveAspectRatio="xMidYMid slice"
            aria-hidden="true"
        >
            <defs>
                <radialGradient id={`${id}glow`} cx="75%" cy="78%" r="60%">
                    <stop offset="0%" style={c1} stopOpacity="0.55" />
                    <stop offset="100%" style={c1} stopOpacity="0" />
                </radialGradient>
                <linearGradient id={`${id}band`} x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" style={c1} stopOpacity="0" />
                    <stop offset="55%" style={c1} stopOpacity="0.35" />
                    <stop offset="100%" style={c2} stopOpacity="0.75" />
                </linearGradient>
                <linearGradient id={`${id}line`} x1="0" y1="0" x2="1" y2="0">
                    <stop offset="0%" style={c1} stopOpacity="0" />
                    <stop offset="45%" style={c1} stopOpacity="0.9" />
                    <stop offset="100%" style={c2} stopOpacity="1" />
                </linearGradient>
                <filter id={`${id}blur`} x="-20%" y="-20%" width="140%" height="140%">
                    <feGaussianBlur stdDeviation="6" />
                </filter>
            </defs>

            <rect width="800" height="1000" fill={`url(#${id}glow)`} />

            {/* soft filled ribbons */}
            <path d="M-40 1040 C 180 760, 420 690, 860 760 L 860 1040 Z" fill={`url(#${id}band)`} opacity="0.55" />
            <path d="M260 1040 C 400 860, 600 820, 860 860 L 860 1040 Z" fill={`url(#${id}band)`} opacity="0.7" />

            {/* glowing strands */}
            <g fill="none" strokeLinecap="round">
                <path d="M-60 640 C 180 520, 400 800, 880 560" stroke={`url(#${id}line)`} strokeWidth="10" filter={`url(#${id}blur)`} opacity="0.7" />
                <path d="M-60 640 C 180 520, 400 800, 880 560" stroke={`url(#${id}line)`} strokeWidth="1.6" />
                <path d="M-60 700 C 220 600, 430 880, 880 640" stroke={`url(#${id}line)`} strokeWidth="1" opacity="0.6" />
                <path d="M-60 760 C 260 680, 470 940, 880 720" stroke={`url(#${id}line)`} strokeWidth="0.8" opacity="0.35" />
                <path d="M120 1040 C 260 820, 520 760, 880 820" stroke={`url(#${id}line)`} strokeWidth="1.4" opacity="0.8" />
            </g>
        </svg>
    );
}

/** Small glass sphere tinted with the brand colors. */
function Orb() {
    return (
        <div
            aria-hidden="true"
            className="pointer-events-none absolute top-[42%] right-[12%] size-24 rounded-full border border-white/15 shadow-[0_20px_60px_-10px_var(--primary)] xl:size-28"
            style={{
                background:
                    'radial-gradient(circle at 30% 28%, rgba(255,255,255,0.85), rgba(255,255,255,0) 32%),' +
                    'radial-gradient(circle at 70% 78%, var(--primary-2, var(--primary)), transparent 62%),' +
                    'radial-gradient(circle at 50% 50%, color-mix(in oklab, var(--primary) 55%, transparent), rgba(255,255,255,0.06) 75%)',
                backdropFilter: 'blur(6px)',
            }}
        />
    );
}
