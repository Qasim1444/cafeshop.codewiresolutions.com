import AppLayout from '@/layouts/app-layout';
import { useT } from '@/lib/i18n';
import { navForRole } from '@/lib/pos-nav';
import { useRole } from '@/lib/pos-store';
import { Head, Link } from '@inertiajs/react';
import { ChevronRight } from 'lucide-react';

/** Every section of the site in one place (replaces the old sidebar). */
export default function MenuPage() {
    const t = useT();
    const groups = navForRole(useRole());
    return (
        <AppLayout>
            <Head title="Menu" />
            <h1 className="text-2xl font-bold tracking-tight">{t('Menu')}</h1>

            <div className="mt-6 space-y-8">
                {groups.map((group, gi) => (
                    <section key={gi}>
                        {group.title && <h2 className="text-muted-foreground mb-3 text-xs font-medium tracking-wider uppercase">{t(group.title)}</h2>}
                        <div className="grid items-start gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
                            {group.items.map((item) =>
                                item.children ? <GroupCard key={item.title} item={item} /> : <LinkCard key={item.title} item={item} />,
                            )}
                        </div>
                    </section>
                ))}
            </div>
        </AppLayout>
    );
}

function Icon({ icon: I }) {
    return (
        <span className="bg-primary/10 text-primary flex size-10 shrink-0 items-center justify-center rounded-lg">
            <I className="size-5" />
        </span>
    );
}

function LinkCard({ item }) {
    const t = useT();
    return (
        <Link
            href={item.href}
            className="group border-border bg-card hover:border-primary/50 flex items-center gap-3 rounded-xl border p-4 transition-colors"
        >
            <Icon icon={item.icon} />
            <span className="flex-1 font-medium">{t(item.title)}</span>
            <ChevronRight className="text-muted-foreground group-hover:text-primary size-4 transition-colors rtl:rotate-180" />
        </Link>
    );
}

function GroupCard({ item }) {
    const t = useT();
    return (
        <div className="border-border bg-card rounded-xl border p-4">
            <div className="flex items-center gap-3">
                <Icon icon={item.icon} />
                <span className="font-medium">{t(item.title)}</span>
            </div>
            <ul className="mt-3 grid gap-0.5">
                {item.children.map((c) => (
                    <li key={c.href}>
                        <Link
                            href={c.href}
                            className="text-foreground/80 hover:bg-accent hover:text-foreground flex items-center justify-between rounded-lg px-3 py-2 text-sm transition-colors"
                        >
                            {t(c.title)}
                            <ChevronRight className="text-muted-foreground size-3.5 rtl:rotate-180" />
                        </Link>
                    </li>
                ))}
            </ul>
        </div>
    );
}
