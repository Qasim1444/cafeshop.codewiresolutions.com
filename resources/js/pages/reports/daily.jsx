import AppLayout from '@/layouts/app-layout';
import { useMoney } from '@/lib/pos-store';
import { cn } from '@/lib/utils';
import { Head, Link } from '@inertiajs/react';
import { Download, FileText, Mail, MailX } from 'lucide-react';

/** Daily sales PDFs, generated every night at midnight (Super Admin only). */
export default function DailyReports({ reports }) {
    const money = useMoney();
    const rows = reports.data;
    return (
        <AppLayout>
            <Head title="Daily Reports" />
            <h1 className="text-2xl font-bold tracking-tight">Daily reports</h1>
            <p className="text-muted-foreground mt-1 text-sm">
                A PDF of the previous day's sales is created every night at midnight and emailed to you.
            </p>

            <section className="border-border bg-card mt-6 overflow-hidden rounded-xl border">
                {rows.length ? (
                    <ul className="divide-border divide-y">
                        {rows.map((r) => (
                            <li key={r.id} className="flex flex-wrap items-center gap-4 px-5 py-4">
                                <span className="bg-primary/10 text-primary flex size-10 shrink-0 items-center justify-center rounded-lg">
                                    <FileText className="size-5" />
                                </span>
                                <div className="min-w-0 flex-1">
                                    <p className="font-medium">
                                        {new Date(r.date + 'T00:00:00').toLocaleDateString([], {
                                            weekday: 'long',
                                            day: '2-digit',
                                            month: 'short',
                                            year: 'numeric',
                                        })}
                                    </p>
                                    <p className="text-muted-foreground text-sm">
                                        {r.sales_count} {r.sales_count === 1 ? 'sale' : 'sales'} · {money(r.total, { decimals: 2 })}
                                    </p>
                                </div>
                                <span
                                    className={cn(
                                        'flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium',
                                        r.emailed_at ? 'bg-success/15 text-success' : 'bg-muted text-muted-foreground',
                                    )}
                                >
                                    {r.emailed_at ? <Mail className="size-3.5" /> : <MailX className="size-3.5" />}
                                    {r.emailed_at ? 'Emailed' : 'Not emailed'}
                                </span>
                                {/* Plain link: a file download, not an Inertia page visit */}
                                <a
                                    href={`/reports/daily/${r.id}/download`}
                                    className="border-border hover:bg-accent flex h-9 items-center gap-1.5 rounded-lg border px-3 text-sm font-medium transition"
                                >
                                    <Download className="size-4" /> PDF
                                </a>
                            </li>
                        ))}
                    </ul>
                ) : (
                    <div className="text-muted-foreground flex flex-col items-center gap-2 py-16 text-center text-sm">
                        <FileText className="size-8 opacity-40" />
                        No reports yet. The first one is created tonight at midnight.
                    </div>
                )}
            </section>

            {reports.last_page > 1 && (
                <div className="mt-4 flex justify-center gap-2">
                    {reports.prev_page_url && (
                        <Link href={reports.prev_page_url} className="border-border hover:bg-accent rounded-lg border px-4 py-2 text-sm">
                            Newer
                        </Link>
                    )}
                    {reports.next_page_url && (
                        <Link href={reports.next_page_url} className="border-border hover:bg-accent rounded-lg border px-4 py-2 text-sm">
                            Older
                        </Link>
                    )}
                </div>
            )}
        </AppLayout>
    );
}
