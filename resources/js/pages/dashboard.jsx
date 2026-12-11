import {
    CompareBars,
    DivergingBars,
    Donut,
    Gauge,
    HighlightBars,
    Ring,
    SERIES,
    SmoothLine,
    Sparkline,
    Swatch,
    TrackBars,
} from '@/components/pos/charts';
import { ImportBanner } from '@/components/pos/import-banner';
import AppLayout from '@/layouts/app-layout';
import { toast, useMoney } from '@/lib/pos-store';
import { cn } from '@/lib/utils';
import { Head } from '@inertiajs/react';
import * as Menu from '@radix-ui/react-dropdown-menu';
import {
    ArrowDown,
    ArrowUp,
    Check,
    ChevronDown,
    ChevronUp,
    CircleCheck,
    DollarSign,
    EllipsisVertical,
    FileText,
    MessageSquare,
    Package,
    Receipt,
    RotateCcw,
    ShoppingBag,
    Store,
    TrendingUp,
    UserRound,
    Users,
} from 'lucide-react';
import { useState } from 'react';

/* ------------------------------------------------------------------ demo data (will come from Laravel) */

const thousands = (v) => `${v}k`;

const monthly = [
    { label: 'Jan', current: 8, previous: 5 },
    { label: 'Feb', current: 9, previous: 7 },
    { label: 'Mar', current: 15, previous: 12 },
    { label: 'Apr', current: 20, previous: 17 },
    { label: 'May', current: 14, previous: 9 },
    { label: 'Jun', current: 22, previous: 17 },
    { label: 'Jul', current: 29, previous: 26 },
    { label: 'Aug', current: 27, previous: 21 },
    { label: 'Sep', current: 13, previous: 10 },
];

const onlineTrend = [
    { label: 'Week 1', value: 2100 },
    { label: 'Week 2', value: 7900 },
    { label: 'Week 3', value: 2600 },
    { label: 'Week 4', value: 6100 },
    { label: 'Week 5', value: 2300 },
    { label: 'Week 6', value: 8800 },
    { label: 'Week 7', value: 9400 },
];

const conversion = [12, 22, 33, 31, 5, 8, 23, 26, 18, 32, 9, 22, 34, 20, 11, 7, 9, 18].map((up, i) => ({
    label: `Day ${i + 1}`,
    up,
    down: [16, 8, 9, 18, 5, 7, 10, 9, 11, 13, 9, 14, 8, 10, 12, 11, 9, 8][i],
}));

const channels = [
    { label: 'In-store', value: 82, color: 's1' },
    { label: 'Online', value: 54, color: 's2' },
    { label: 'Phone', value: 34, color: 's3' },
];

const activity = [
    { label: 'Total Sales', value: 2459, pct: 40, icon: Package, color: 's1', tint: 'bg-s1/15 text-s1' },
    { label: 'Income', value: 8478, pct: 80, icon: DollarSign, color: 'success', tint: 'bg-success/15 text-success' },
    { label: 'Expenses', value: 12490, pct: 80, icon: TrendingUp, color: 's3', tint: 'bg-s3/15 text-s3' },
    { label: 'Refunds', value: 184, pct: 25, icon: RotateCcw, color: 'danger', tint: 'bg-destructive/15 text-destructive' },
];

const newCustomers = [3.1, 5.2, 4.4, 7.8, 6.1, 4.9, 5.8].map((value, i) => ({ label: ['Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][i], value }));

const week = [
    { label: 'S', full: 'Sunday', value: 18.2 },
    { label: 'M', full: 'Monday', value: 11.4 },
    { label: 'T', full: 'Tuesday', value: 8.6 },
    { label: 'W', full: 'Wednesday', value: 22.1 },
    { label: 'T', full: 'Thursday', value: 7.9 },
    { label: 'F', full: 'Friday', value: 13.5 },
    { label: 'S', full: 'Saturday', value: 28.6 },
];

const growthByYear = { 2026: { gauge: 78, note: 62 }, 2025: { gauge: 64, note: 48 }, 2024: { gauge: 41, note: 29 } };

const staff = ['Ali Raza', 'Sara Khan', 'Omar Farooq', 'Hina Malik', 'Bilal Ahmed'];

/* ------------------------------------------------------------------ shared pieces */

function Card({ className, children }) {
    return <div className={cn('border-border bg-card @container min-w-0 rounded-xl border p-5', className)}>{children}</div>;
}

function CardMenu() {
    const act = (msg) => () => toast(msg, 'info');
    const item = 'flex cursor-pointer items-center rounded-lg px-3 py-2 text-sm outline-none data-[highlighted]:bg-accent';
    return (
        <Menu.Root modal={false}>
            <Menu.Trigger className="text-muted-foreground hover:bg-accent hover:text-foreground data-[state=open]:bg-accent -me-2 flex size-8 items-center justify-center rounded-full outline-none">
                <EllipsisVertical className="size-5" />
            </Menu.Trigger>
            <Menu.Portal>
                <Menu.Content
                    align="end"
                    sideOffset={6}
                    className="border-border bg-popover text-popover-foreground z-50 w-44 rounded-xl border p-1.5 shadow-lg"
                >
                    <Menu.Item className={item} onSelect={act('Data refreshed')}>
                        Refresh
                    </Menu.Item>
                    <Menu.Item className={item} onSelect={act('Export started')}>
                        Export CSV
                    </Menu.Item>
                    <Menu.Item className={item} onSelect={act('Opening full report…')}>
                        View report
                    </Menu.Item>
                </Menu.Content>
            </Menu.Portal>
        </Menu.Root>
    );
}

function Initials({ name, className }) {
    const tones = ['bg-s1/20 text-s1', 'bg-s2/20 text-s2', 'bg-s3/20 text-s3', 'bg-success/20 text-success'];
    const tone = tones[name.length % tones.length];
    return (
        <span
            title={name}
            className={cn(
                'border-card flex size-8 shrink-0 items-center justify-center rounded-full border-2 text-[10px] font-bold',
                tone,
                className,
            )}
        >
            {name
                .split(' ')
                .map((p) => p[0])
                .join('')}
        </span>
    );
}

/* ------------------------------------------------------------------ page */

export default function Dashboard() {
    const money = useMoney();
    return (
        <AppLayout>
            <Head title="Dashboard" />
            <ImportBanner />
            <div className="@container">
                {/* Row 1 — image 1 */}
                <div className="grid gap-5 @xl:grid-cols-2 @[45rem]:grid-cols-12">
                    <SalesAnalytics className="@xl:col-span-2 @[45rem]:col-span-6" />
                    <div className="grid min-w-0 content-start gap-5 @[45rem]:col-span-3">
                        <OnlineSales />
                        <OrdersByChannel />
                    </div>
                    <div className="grid min-w-0 content-start gap-5 @[45rem]:col-span-3">
                        <ConversionCard />
                        <StatTile
                            icon={UserRound}
                            tint="bg-s2/15 text-s2"
                            value={money(38566)}
                            label="Avg. basket"
                            spark={[3, 7, 2, 9, 4, 8]}
                            color="s2"
                        />
                        <StatTile
                            icon={DollarSign}
                            tint="bg-s3/15 text-s3"
                            value={money(53659)}
                            label="Income"
                            spark={[4, 2, 8, 3, 9, 5]}
                            color="s3"
                        />
                    </div>
                </div>

                {/* Row 2 — image 2 */}
                <div className="mt-5 grid gap-5 @[45rem]:grid-cols-2">
                    <Activity />
                    <div className="grid min-w-0 gap-5">
                        <ProfitReport />
                        <NewCustomers />
                    </div>
                </div>

                {/* Row 3 — image 3 */}
                <div className="mt-5 grid gap-5 @[45rem]:grid-cols-2">
                    <WeeklySales />
                    <Growth />
                </div>

                {/* Row 4 — image 4 */}
                <div className="mt-5 grid gap-5 @[45rem]:grid-cols-12">
                    <BranchReport className="@[45rem]:col-span-7" />
                    <ActivityTimeline className="@[45rem]:col-span-5" />
                </div>
            </div>
        </AppLayout>
    );
}

/* ------------------------------------------------------------------ row 1 */

function SalesAnalytics({ className }) {
    const metrics = [
        { icon: Users, label: 'Customers', value: '61K', pct: 35, color: 'success' },
        { icon: ShoppingBag, label: 'Orders', value: '92K', pct: 85, color: 's3' },
        { icon: RotateCcw, label: 'Return Rate', value: '7.2%', pct: 72, color: 's1' },
    ];
    return (
        <Card className={className}>
            <div className="flex items-start justify-between">
                <h2 className="text-base font-semibold">Sales Analytics</h2>
                <CardMenu />
            </div>
            <div className="mt-5 grid grid-cols-3 gap-2 @sm:gap-4">
                {metrics.map(({ icon: Icon, label, value, pct, color }) => (
                    <div key={label} className="flex flex-col items-center gap-3">
                        <p className="text-muted-foreground flex items-center gap-1.5 text-xs whitespace-nowrap @sm:gap-2 @sm:text-sm">
                            <Icon className="size-4" /> {label}
                        </p>
                        <div className="flex flex-col items-center gap-2 @md:flex-row @md:gap-3">
                            <Ring value={pct} color={color} size={34} title={`${label}: ${pct}% of target`} />
                            <span className="text-xl font-bold @lg:text-2xl">{value}</span>
                        </div>
                    </div>
                ))}
            </div>
            <div className="text-muted-foreground mt-6 flex items-center justify-end gap-4 text-xs">
                <span className="flex items-center gap-1.5">
                    <Swatch color="s1" /> This year
                </span>
                <span className="flex items-center gap-1.5">
                    <span className="bg-s1 inline-block size-2.5 rounded-full opacity-35" /> Last year
                </span>
            </div>
            <div className="mt-3">
                <CompareBars data={monthly} max={30} ticks={[0, 10, 20, 30]} currentLabel="This year" previousLabel="Last year" format={thousands} />
            </div>
        </Card>
    );
}

function OnlineSales() {
    const money = useMoney();
    return (
        <Card className="flex flex-col items-center text-center">
            <p className="text-2xl font-bold @[13rem]:text-3xl">{money(32690)}</p>
            <p className="text-muted-foreground mt-1">Online orders 40%</p>
            <div className="mt-4 w-full">
                <SmoothLine data={onlineTrend} color="s2" height={120} format={money} />
            </div>
        </Card>
    );
}

function OrdersByChannel() {
    return (
        <Card className="flex flex-col items-center">
            <Donut segments={channels} center="170" centerLabel="Orders" />
            <div className="text-muted-foreground mt-5 flex flex-wrap justify-center gap-x-4 gap-y-2 text-sm">
                {channels.map((c) => (
                    <span key={c.label} className="flex items-center gap-1.5">
                        <Swatch color={c.color} /> {c.label}
                    </span>
                ))}
            </div>
        </Card>
    );
}

function ConversionCard() {
    return (
        <Card>
            <div className="flex flex-wrap items-start justify-between gap-x-3">
                <div>
                    <h3 className="text-base font-semibold">Conversion</h3>
                    <p className="text-muted-foreground mt-1 flex items-center gap-1">
                        60% <ChevronUp className="text-success size-4" />
                    </p>
                </div>
                <p className="text-2xl font-bold @[13rem]:text-3xl">89k</p>
            </div>
            <div className="mt-4">
                <DivergingBars data={conversion} upLabel="Visitors" downLabel="Buyers" height={110} />
            </div>
            <div className="text-muted-foreground mt-3 flex gap-4 text-xs">
                <span className="flex items-center gap-1.5">
                    <Swatch color="s2" /> Visitors
                </span>
                <span className="flex items-center gap-1.5">
                    <Swatch color="s3" /> Buyers
                </span>
            </div>
        </Card>
    );
}

function StatTile({ icon: Icon, tint, value, label, spark, color }) {
    return (
        <Card className="flex items-center gap-4">
            <span className={cn('hidden size-11 shrink-0 items-center justify-center rounded-full @[9.5rem]:flex', tint)}>
                <Icon className="size-5" />
            </span>
            <div className="min-w-0 flex-1">
                <p className="text-xl font-bold">{value}</p>
                <p className="text-muted-foreground text-sm">{label}</p>
            </div>
            <span className="hidden shrink-0 @[15rem]:block">
                <Sparkline values={spark} color={color} />
            </span>
        </Card>
    );
}

/* ------------------------------------------------------------------ row 2 */

function Activity() {
    const money = useMoney();
    return (
        <Card>
            <h2 className="text-base font-semibold">Activity</h2>
            <ul className="mt-5 space-y-5">
                {activity.map(({ label, value, pct, icon: Icon, color, tint }) => (
                    <li key={label} className="group flex items-center gap-5">
                        <span className={cn('flex size-10 shrink-0 items-center justify-center rounded-full', tint)}>
                            <Icon className="size-5" />
                        </span>
                        <div className="flex-1">
                            <div className="flex justify-between gap-2 text-sm">
                                <span className="text-foreground/85">{label}</span>
                                <span className="text-muted-foreground">{money(value)}</span>
                            </div>
                            <div className="bg-accent mt-2 h-2 overflow-hidden rounded-full" title={`${pct}% of monthly target`}>
                                <div
                                    className={cn('h-full rounded-full transition-all duration-700', SERIES[color].bg)}
                                    style={{ width: `${pct}%` }}
                                />
                            </div>
                        </div>
                    </li>
                ))}
            </ul>
        </Card>
    );
}

function ProfitReport() {
    const money = useMoney();
    const years = [
        { value: money(12000, { compact: true }), year: '2025', pct: 30, color: 's1' },
        { value: money(64000, { compact: true }), year: '2026', pct: 55, color: 's2' },
    ];
    return (
        <Card>
            <h2 className="text-base font-semibold">Profit Report</h2>
            <div className="mt-5 flex flex-wrap justify-between gap-6">
                {years.map((y) => (
                    <div key={y.year} className="flex items-center gap-4">
                        <Ring value={y.pct} color={y.color} size={40} title={`${y.year}: ${y.pct}% of goal`} />
                        <div>
                            <p className="text-base font-semibold">{y.value}</p>
                            <p className="text-muted-foreground text-sm">{y.year}</p>
                        </div>
                    </div>
                ))}
            </div>
        </Card>
    );
}

function NewCustomers() {
    return (
        <Card className="flex items-end justify-between gap-6">
            <div className="self-stretch">
                <h2 className="text-base font-semibold whitespace-nowrap">New Customers</h2>
                <div className="mt-8">
                    <p className="flex items-center gap-1 text-xl font-bold">
                        58.4k <ChevronUp className="text-success size-5" />
                    </p>
                    <p className="text-success mt-1 text-sm">12.8%</p>
                </div>
            </div>
            <HighlightBars data={newCustomers} highlight={4} color="s3" format={thousands} />
        </Card>
    );
}

/* ------------------------------------------------------------------ row 3 */

function WeeklySales() {
    return (
        <Card>
            <div className="flex items-start justify-between">
                <div>
                    <h2 className="text-base font-semibold">Sales</h2>
                    <p className="text-muted-foreground mt-1 text-sm">Calculated in last 7 days</p>
                </div>
                <CardMenu />
            </div>
            <div className="mt-6">
                <TrackBars data={week} color="s1" format={thousands} />
            </div>
            <ul className="mt-6 space-y-4">
                <li className="flex items-center gap-4">
                    <ArrowUp className="text-success size-5" />
                    <div className="flex-1">
                        <p className="font-semibold">Best Selling</p>
                        <p className="text-muted-foreground text-sm">Saturday</p>
                    </div>
                    <span className="text-muted-foreground">28.6k</span>
                </li>
                <li className="flex items-center gap-4">
                    <ArrowDown className="text-muted-foreground size-5" />
                    <div className="flex-1">
                        <p className="font-semibold">Lowest Selling</p>
                        <p className="text-muted-foreground text-sm">Thursday</p>
                    </div>
                    <span className="text-muted-foreground">7.9k</span>
                </li>
            </ul>
        </Card>
    );
}

function Growth() {
    const [year, setYear] = useState('2026');
    const g = growthByYear[year];
    return (
        <Card className="flex flex-col items-center">
            <Menu.Root modal={false}>
                <Menu.Trigger className="border-border text-muted-foreground hover:bg-accent data-[state=open]:border-primary flex items-center gap-2 rounded-lg border px-4 py-1.5 text-sm outline-none">
                    {year} <ChevronDown className="size-4" />
                </Menu.Trigger>
                <Menu.Portal>
                    <Menu.Content
                        sideOffset={6}
                        className="border-border bg-popover text-popover-foreground z-50 w-32 rounded-xl border p-1.5 shadow-lg"
                    >
                        {Object.keys(growthByYear)
                            .sort()
                            .reverse()
                            .map((y) => (
                                <Menu.Item
                                    key={y}
                                    onSelect={() => setYear(y)}
                                    className={cn(
                                        'data-[highlighted]:bg-accent flex cursor-pointer items-center justify-between rounded-lg px-3 py-2 text-sm outline-none',
                                        y === year && 'text-primary',
                                    )}
                                >
                                    {y} {y === year && <Check className="size-4" />}
                                </Menu.Item>
                            ))}
                    </Menu.Content>
                </Menu.Portal>
            </Menu.Root>
            <div className="mt-4">
                <Gauge value={g.gauge} label="Growth" />
            </div>
            <p className="mt-2 font-semibold">
                {g.note}% Growth in {year}
            </p>
        </Card>
    );
}

/* ------------------------------------------------------------------ row 4 */

function BranchReport({ className }) {
    const money = useMoney();
    return (
        <Card className={cn('p-0', className)}>
            <div className="p-6">
                <div className="flex items-start gap-4">
                    <span className="bg-primary text-primary-foreground flex size-11 shrink-0 items-center justify-center rounded-full">
                        <Store className="size-5" />
                    </span>
                    <div className="flex-1">
                        <h2 className="text-base font-semibold">Financial Report for Downtown Branch</h2>
                        <p className="text-muted-foreground text-sm">Main store · Register #1 & #2</p>
                    </div>
                    <CardMenu />
                </div>

                <div className="mt-6 grid grid-cols-2 gap-5 @lg:grid-cols-4">
                    <div>
                        <p className="font-semibold">Start Date</p>
                        <span className="bg-success/15 text-success mt-3 inline-block rounded-md px-3 py-1 text-sm font-semibold">01 DEC 26</span>
                    </div>
                    <div>
                        <p className="font-semibold">End Date</p>
                        <span className="bg-destructive/15 text-destructive mt-3 inline-block rounded-md px-3 py-1 text-sm font-semibold">
                            31 DEC 26
                        </span>
                    </div>
                    <div>
                        <p className="font-semibold">Staff</p>
                        <div className="mt-2 flex -space-x-2 rtl:space-x-reverse">
                            {staff.map((n) => (
                                <Initials key={n} name={n} />
                            ))}
                        </div>
                    </div>
                    <div>
                        <p className="font-semibold">Budget</p>
                        <p className="text-muted-foreground mt-3">{money(249000, { compact: true })}</p>
                    </div>
                    <div>
                        <p className="font-semibold">Expenses</p>
                        <p className="text-muted-foreground mt-3">{money(82000, { compact: true })}</p>
                    </div>
                </div>

                <div className="mt-8">
                    <div className="text-muted-foreground flex justify-between text-sm">
                        <span>Monthly sales target</span>
                        <span>78%</span>
                    </div>
                    <div className="bg-accent mt-2 h-2.5 overflow-hidden rounded-full">
                        <div className="bg-primary h-full rounded-full" style={{ width: '78%' }} />
                    </div>
                    <p className="text-muted-foreground mt-4">
                        Sales are ahead of last month. Weekends bring the most customers, while Thursday stays the slowest day — consider a mid-week
                        offer.
                    </p>
                </div>
            </div>
            <div className="border-border text-muted-foreground flex gap-6 border-t px-6 py-4">
                <span className="flex items-center gap-2">
                    <Receipt className="size-4" /> 742 Orders
                </span>
                <span className="flex items-center gap-2">
                    <MessageSquare className="size-4" /> 68 Reviews
                </span>
            </div>
        </Card>
    );
}

function ActivityTimeline({ className }) {
    return (
        <Card className={className}>
            <div className="flex items-start justify-between">
                <h2 className="text-base font-semibold">Activity Timeline</h2>
                <CardMenu />
            </div>
            <ol className="border-border relative ms-2 mt-6 border-s">
                <TimelineItem dot="bg-s1" title="12 Invoices have been paid" time="12 min ago">
                    <p>Supplier invoices have been paid</p>
                    <button
                        onClick={() => toast('Downloading invoices.pdf…', 'info')}
                        className="text-foreground/85 hover:text-primary mt-3 flex items-center gap-2 rounded-lg font-semibold"
                    >
                        <FileText className="text-destructive size-6" /> invoices.pdf
                    </button>
                </TimelineItem>
                <TimelineItem dot="bg-s3" title="Supplier Meeting" time="45 min ago">
                    <p>Stock order meeting with FreshCo @10:15am</p>
                    <div className="mt-3 flex items-center gap-3">
                        <Initials name="Imran Sheikh" className="size-11 text-sm" />
                        <div>
                            <p className="text-foreground font-semibold">Imran Sheikh (Supplier)</p>
                            <p className="text-sm">Sales manager at FreshCo</p>
                        </div>
                    </div>
                </TimelineItem>
                <TimelineItem dot="bg-s2" title="New branch staff added" time="2 days ago">
                    <p>5 cashiers assigned to Downtown branch</p>
                    <div className="mt-3 flex -space-x-2 rtl:space-x-reverse">
                        {staff.map((n) => (
                            <Initials key={n} name={n} />
                        ))}
                    </div>
                </TimelineItem>
                <li className="-ms-[13px] pt-1">
                    <CircleCheck className="bg-card text-muted-foreground size-6" />
                </li>
            </ol>
        </Card>
    );
}

function TimelineItem({ dot, title, time, children }) {
    return (
        <li className="relative ms-7 pb-7">
            <span className={cn('ring-card absolute -start-[37px] top-1 size-4 rounded-full ring-4', dot)}>
                <span className={cn('absolute inset-0 rounded-full opacity-30 blur-[3px]', dot)} />
            </span>
            <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                <p className="font-semibold">{title}</p>
                <span className="text-muted-foreground text-sm">{time}</span>
            </div>
            <div className="text-muted-foreground mt-1">{children}</div>
        </li>
    );
}
