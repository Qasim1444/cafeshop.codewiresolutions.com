import { cn } from '@/lib/utils';
import { useId, useState } from 'react';

/*
 * Small dependency-free charts (SVG + Tailwind) for the dashboards.
 * Colours come from the theme: s1 (red-orange), s2 (teal), s3 (amber) — validated colour-blind safe
 * in light and dark mode. Every chart shows a tooltip on hover.
 */

export const SERIES = {
    s1: { stroke: 'var(--s1)', bg: 'bg-s1', text: 'text-s1' },
    s2: { stroke: 'var(--s2)', bg: 'bg-s2', text: 'text-s2' },
    s3: { stroke: 'var(--s3)', bg: 'bg-s3', text: 'text-s3' },
    success: { stroke: 'var(--success)', bg: 'bg-success', text: 'text-success' },
    danger: { stroke: 'var(--destructive)', bg: 'bg-destructive', text: 'text-destructive' },
};

/** Hover bubble. Place inside a `group relative` element. */
export function Tip({ children, className }) {
    return (
        <div
            className={cn(
                'border-border bg-popover text-popover-foreground pointer-events-none absolute bottom-full left-1/2 z-20 mb-2 -translate-x-1/2 rounded-lg border px-2.5 py-1.5 text-xs whitespace-nowrap opacity-0 shadow-xl transition-opacity group-hover:opacity-100',
                className,
            )}
        >
            {children}
        </div>
    );
}

export function Swatch({ color }) {
    return <span className={cn('inline-block size-2.5 shrink-0 rounded-full', SERIES[color].bg)} />;
}

/** Progress ring (0–100). */
export function Ring({ value, color = 's1', size = 44, stroke = 5, title }) {
    const r = (size - stroke) / 2;
    const c = 2 * Math.PI * r;
    return (
        <svg width={size} height={size} className="shrink-0 -rotate-90" role="img" aria-label={title ?? `${value}%`}>
            {title && <title>{title}</title>}
            <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--border)" strokeWidth={stroke} />
            <circle
                cx={size / 2}
                cy={size / 2}
                r={r}
                fill="none"
                stroke={SERIES[color].stroke}
                strokeWidth={stroke}
                strokeLinecap="round"
                strokeDasharray={`${(value / 100) * c} ${c}`}
                className="transition-[stroke-dasharray] duration-700"
            />
        </svg>
    );
}

/** Grouped thin bars (current vs previous) with a y-axis grid. */
export function CompareBars({ data, max, ticks, color = 's1', currentLabel, previousLabel, format = (v) => v }) {
    return (
        <div className="flex h-60 gap-3">
            <div className="text-muted-foreground flex flex-col-reverse justify-between pb-7 text-xs">
                {ticks.map((t) => (
                    <span key={t} className="-mb-2 leading-none">
                        {t}
                    </span>
                ))}
            </div>
            <div className="relative flex-1">
                <div className="absolute inset-x-0 top-0 bottom-7 flex flex-col-reverse justify-between">
                    {ticks.map((t) => (
                        <div key={t} className="bg-border h-px" />
                    ))}
                </div>
                <div className="absolute inset-x-0 top-0 bottom-0 flex">
                    {data.map((d) => (
                        <div key={d.label} className="group relative flex flex-1 flex-col items-center">
                            <div className="group-hover:bg-accent/50 relative flex w-full flex-1 items-end justify-center gap-[2px] rounded-md transition-colors">
                                <div className={cn('w-[6px] rounded-t-[4px]', SERIES[color].bg)} style={{ height: `${(d.current / max) * 100}%` }} />
                                <div
                                    className={cn('w-[6px] rounded-t-[4px] opacity-35', SERIES[color].bg)}
                                    style={{ height: `${(d.previous / max) * 100}%` }}
                                />
                                <Tip className="top-0 bottom-auto mb-0 -translate-y-full">
                                    <p className="mb-1 font-semibold">{d.label}</p>
                                    <p className="flex items-center gap-1.5">
                                        <Swatch color={color} /> {currentLabel}: <b>{format(d.current)}</b>
                                    </p>
                                    <p className="flex items-center gap-1.5">
                                        <span className={cn('inline-block size-2.5 rounded-full opacity-35', SERIES[color].bg)} /> {previousLabel}:{' '}
                                        <b>{format(d.previous)}</b>
                                    </p>
                                </Tip>
                            </div>
                            <span className="text-muted-foreground h-7 pt-2 text-sm">{d.label}</span>
                        </div>
                    ))}
                </div>
            </div>
        </div>
    );
}

/** Catmull-Rom → cubic Bézier for a smooth line through the points. */
function smoothPath(pts) {
    if (pts.length < 2) return '';
    let d = `M ${pts[0][0]} ${pts[0][1]}`;
    for (let i = 0; i < pts.length - 1; i++) {
        const p0 = pts[i - 1] ?? pts[i];
        const p1 = pts[i];
        const p2 = pts[i + 1];
        const p3 = pts[i + 2] ?? p2;
        const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
        const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
        d += ` C ${c1[0]} ${c1[1]}, ${c2[0]} ${c2[1]}, ${p2[0]} ${p2[1]}`;
    }
    return d;
}

/** Smooth single-series line with end marker and hover crosshair. */
export function SmoothLine({ data, color = 's2', height = 150, format = (v) => v }) {
    const [hover, setHover] = useState(null);
    const W = 300;
    const pad = 12;
    const values = data.map((d) => d.value);
    const min = Math.min(...values);
    const max = Math.max(...values);
    const pts = data.map((d, i) => [
        pad + (i / (data.length - 1)) * (W - pad * 2),
        pad + (1 - (d.value - min) / (max - min || 1)) * (height - pad * 2),
    ]);
    const last = pts[pts.length - 1];
    const active = hover !== null ? pts[hover] : null;

    const onMove = (e) => {
        const box = e.currentTarget.getBoundingClientRect();
        const x = ((e.clientX - box.left) / box.width) * W;
        let best = 0;
        pts.forEach((p, i) => Math.abs(p[0] - x) < Math.abs(pts[best][0] - x) && (best = i));
        setHover(best);
    };

    return (
        <div className="relative">
            <svg
                viewBox={`0 0 ${W} ${height}`}
                className="w-full overflow-visible"
                onMouseMove={onMove}
                onMouseLeave={() => setHover(null)}
                role="img"
                aria-label="Trend line"
            >
                <path d={smoothPath(pts)} fill="none" stroke={SERIES[color].stroke} strokeWidth="3" strokeLinecap="round" />
                <circle cx={last[0]} cy={last[1]} r="7" fill="var(--card)" stroke={SERIES[color].stroke} strokeWidth="3" />
                {active && (
                    <>
                        <line
                            x1={active[0]}
                            x2={active[0]}
                            y1="0"
                            y2={height}
                            stroke="var(--muted-foreground)"
                            strokeOpacity=".35"
                            strokeDasharray="3 3"
                        />
                        <circle cx={active[0]} cy={active[1]} r="5" fill={SERIES[color].stroke} stroke="var(--card)" strokeWidth="2" />
                    </>
                )}
                <rect width={W} height={height} fill="transparent" />
            </svg>
            {active && (
                <div
                    className="border-border bg-popover pointer-events-none absolute z-20 -translate-x-1/2 -translate-y-full rounded-lg border px-2.5 py-1.5 text-xs whitespace-nowrap shadow-xl"
                    style={{ left: `${(active[0] / W) * 100}%`, top: `${(active[1] / height) * 100}%`, marginTop: -10 }}
                >
                    <span className="text-muted-foreground">{data[hover].label}</span> <b>{format(data[hover].value)}</b>
                </div>
            )}
        </div>
    );
}

/** Bars going up (series A) and down (series B) from a centre line. */
export function DivergingBars({ data, up = 's2', down = 's3', upLabel, downLabel, height = 150 }) {
    const max = Math.max(...data.flatMap((d) => [d.up, d.down]));
    return (
        <div className="flex items-center gap-[3px]" style={{ height }}>
            {data.map((d) => (
                <div key={d.label} className="group relative flex h-full flex-1 flex-col items-center">
                    <div className="flex flex-1 items-end">
                        <div className={cn('w-[4px] rounded-t-[4px]', SERIES[up].bg)} style={{ height: `${(d.up / max) * 100}%` }} />
                    </div>
                    <div className="h-[2px]" />
                    <div className="flex flex-1 items-start">
                        <div className={cn('w-[4px] rounded-b-[4px]', SERIES[down].bg)} style={{ height: `${(d.down / max) * 100}%` }} />
                    </div>
                    <Tip>
                        <p className="mb-1 font-semibold">{d.label}</p>
                        <p className="flex items-center gap-1.5">
                            <Swatch color={up} /> {upLabel}: <b>{d.up}</b>
                        </p>
                        <p className="flex items-center gap-1.5">
                            <Swatch color={down} /> {downLabel}: <b>{d.down}</b>
                        </p>
                    </Tip>
                </div>
            ))}
        </div>
    );
}

/** Donut with 2px gaps between segments; hover a segment to see its value. */
export function Donut({ segments, size = 136, stroke = 11, center, centerLabel }) {
    const [hover, setHover] = useState(null);
    const total = segments.reduce((s, x) => s + x.value, 0);
    const r = (size - stroke) / 2;
    const c = 2 * Math.PI * r;
    const gap = 3;
    let offset = 0;
    const h = hover !== null ? segments[hover] : null;

    return (
        <div className="relative aspect-square w-full" style={{ maxWidth: size }}>
            <svg viewBox={`0 0 ${size} ${size}`} className="size-full -rotate-90" role="img" aria-label={`${center} ${centerLabel}`}>
                {segments.map((s, i) => {
                    const len = (s.value / total) * c;
                    const el = (
                        <circle
                            key={s.label}
                            cx={size / 2}
                            cy={size / 2}
                            r={r}
                            fill="none"
                            stroke={SERIES[s.color].stroke}
                            strokeWidth={hover === i ? stroke + 4 : stroke}
                            strokeDasharray={`${Math.max(len - gap, 0)} ${c}`}
                            strokeDashoffset={-offset}
                            onMouseEnter={() => setHover(i)}
                            onMouseLeave={() => setHover(null)}
                            className="cursor-pointer transition-[stroke-width]"
                        />
                    );
                    offset += len;
                    return el;
                })}
            </svg>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="text-foreground text-2xl font-bold">{h ? h.value : center}</span>
                <span className="text-muted-foreground text-sm">{h ? h.label : centerLabel}</span>
            </div>
        </div>
    );
}

/** Tiny trend line for stat tiles. */
export function Sparkline({ values, color = 's1', width = 36, height = 40 }) {
    const id = useId();
    const min = Math.min(...values);
    const max = Math.max(...values);
    const pts = values.map((v, i) => [2 + (i / (values.length - 1)) * (width - 4), 2 + (1 - (v - min) / (max - min || 1)) * (height - 4)]);
    return (
        <svg width={width} height={height} aria-hidden>
            <defs>
                <linearGradient id={id} x1="0" x2="1">
                    <stop offset="0" stopColor={SERIES[color].stroke} stopOpacity=".25" />
                    <stop offset="1" stopColor={SERIES[color].stroke} />
                </linearGradient>
            </defs>
            <path d={smoothPath(pts)} fill="none" stroke={`url(#${id})`} strokeWidth="2" strokeLinecap="round" />
        </svg>
    );
}

/** Rounded track bars (value inside a full-height track), e.g. last 7 days. */
export function TrackBars({ data, color = 's1', format = (v) => v }) {
    const max = Math.max(...data.map((d) => d.value));
    return (
        <div className="flex justify-between gap-3">
            {data.map((d, i) => (
                <div key={i} className="group relative flex flex-1 flex-col items-center gap-3">
                    <div className="bg-accent flex h-24 w-full max-w-6 items-end overflow-hidden rounded-md">
                        <div
                            className={cn('w-full rounded-md transition-all group-hover:brightness-110', SERIES[color].bg)}
                            style={{ height: `${(d.value / max) * 92}%` }}
                        />
                    </div>
                    <span className="text-muted-foreground text-sm">{d.label}</span>
                    <Tip>
                        {d.full ?? d.label}: <b>{format(d.value)}</b>
                    </Tip>
                </div>
            ))}
        </div>
    );
}

/** Simple bars with one highlighted bar (e.g. this month). */
export function HighlightBars({ data, highlight, color = 's3', format = (v) => v, height = 120 }) {
    const max = Math.max(...data.map((d) => d.value));
    return (
        <div className="flex items-end gap-[6px]" style={{ height }}>
            {data.map((d, i) => (
                <div key={d.label} className="group relative flex h-full w-4 items-end">
                    <div
                        className={cn(
                            'w-full rounded-t-[4px] transition',
                            i === highlight ? SERIES[color].bg : 'bg-muted-foreground/25 group-hover:bg-muted-foreground/40',
                        )}
                        style={{ height: `${(d.value / max) * 100}%` }}
                    />
                    <Tip>
                        {d.label}: <b>{format(d.value)}</b>
                    </Tip>
                </div>
            ))}
        </div>
    );
}

/** Segmented semi-circular gauge with an amber → red-orange gradient. */
export function Gauge({ value, label }) {
    const segs = 40;
    const lit = Math.round((value / 100) * segs);
    const cx = 92;
    const cy = 92;
    const start = 210; // degrees, sweep 240° clockwise
    const sweep = 240;
    return (
        <div className="relative" style={{ width: 184, height: 170 }}>
            <svg width="184" height="170" role="img" aria-label={`${value}% ${label}`}>
                {Array.from({ length: segs }, (_, i) => {
                    const a = ((start - (i / (segs - 1)) * sweep) * Math.PI) / 180;
                    const t = i / (segs - 1);
                    const color = `color-mix(in oklab, var(--s3) ${Math.round((1 - t) * 100)}%, var(--s1))`;
                    return (
                        <line
                            key={i}
                            x1={cx + Math.cos(a) * 60}
                            y1={cy - Math.sin(a) * 60}
                            x2={cx + Math.cos(a) * 80}
                            y2={cy - Math.sin(a) * 80}
                            stroke={i < lit ? color : 'var(--border)'}
                            strokeWidth="3.5"
                            strokeLinecap="round"
                            className="transition-[stroke] duration-500"
                        />
                    );
                })}
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center pb-4">
                <span className="text-foreground text-3xl font-bold">{value}%</span>
                <span className="text-muted-foreground">{label}</span>
            </div>
        </div>
    );
}
