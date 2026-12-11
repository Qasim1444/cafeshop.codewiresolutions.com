import AppLogoIcon from '@/components/app/app-logo-icon';
import { useT } from '@/lib/i18n';
import { db } from '@/lib/pos-db';
import { navForRole } from '@/lib/pos-nav';
import { useAccess, useRole, useSettings } from '@/lib/pos-store';
import { cn } from '@/lib/utils';
import { Link, usePage } from '@inertiajs/react';
import { ChevronRight, X } from 'lucide-react';
import { useState } from 'react';

/** Site menu as a sidebar — shown on the Dashboard only (fixed on desktop, drawer on mobile). */
export function PosSidebar({ mobileOpen, onClose }) {
    const t = useT();
    const groups = navForRole(useRole(), useAccess());
    const { storeName } = useSettings();
    const path = usePage().url.split('?')[0];
    return (
        <>
            <div
                onClick={onClose}
                className={cn(
                    'fixed inset-0 z-40 bg-black/60 transition-opacity lg:hidden',
                    mobileOpen ? 'opacity-100' : 'pointer-events-none opacity-0',
                )}
            />
            <aside
                className={cn(
                    'border-sidebar-border bg-sidebar fixed inset-y-0 start-0 z-50 flex w-64 flex-col border-e transition-transform duration-300',
                    mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0 rtl:translate-x-full lg:rtl:translate-x-0',
                )}
            >
                <div className="flex h-16 shrink-0 items-center justify-between gap-2 px-5">
                    <Link href="/menu" className="flex min-w-0 items-center gap-2.5">
                        <AppLogoIcon />
                        <span className="truncate text-base font-extrabold tracking-tight uppercase">{storeName}</span>
                    </Link>
                    <button
                        type="button"
                        onClick={onClose}
                        className="hover:bg-sidebar-accent flex size-8 items-center justify-center rounded-full lg:hidden"
                        aria-label="Close menu"
                    >
                        <X className="size-5" />
                    </button>
                </div>
                <nav className="pos-scroll flex-1 overflow-y-auto px-3 pb-4">
                    {groups.map((g, gi) => (
                        <div key={gi} className={cn(gi > 0 && 'mt-4')}>
                            {g.title && (
                                <p className="text-muted-foreground mb-1.5 px-3 text-xs font-medium tracking-wider uppercase">{t(g.title)}</p>
                            )}
                            <ul className="space-y-0.5">
                                {g.items.map((item) => (
                                    <Item key={item.title} item={item} path={path} onNavigate={onClose} />
                                ))}
                            </ul>
                        </div>
                    ))}
                </nav>
            </aside>
        </>
    );
}

function Item({ item, path, onNavigate }) {
    const t = useT();
    const Icon = item.icon;
    const childActive = !!item.children?.some((c) => c.href === path);
    const active = item.href ? path === item.href : childActive;
    const [open, setOpen] = useState(childActive);
    const row = cn(
        'flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
        active ? 'bg-sidebar-accent text-primary' : 'text-sidebar-foreground hover:bg-sidebar-accent',
    );
    if (!item.children) {
        return (
            <li>
                <Link href={item.href} className={row} onClick={onNavigate}>
                    <Icon className="size-[18px] shrink-0" />
                    <span className="flex-1 truncate">{t(item.title)}</span>
                    {item.href === '/approvals' && <PendingBadge />}
                </Link>
            </li>
        );
    }
    return (
        <li>
            <button type="button" className={row} onClick={() => setOpen((o) => !o)} aria-expanded={open}>
                <Icon className="size-[18px] shrink-0" />
                <span className="flex-1 truncate text-start">{t(item.title)}</span>
                <ChevronRight className={cn('size-4 shrink-0 transition-transform rtl:rotate-180', open && 'rotate-90 rtl:rotate-90')} />
            </button>
            {open && (
                <ul className="border-sidebar-border ms-5 mt-0.5 space-y-0.5 border-s ps-3">
                    {item.children.map((c) => (
                        <li key={c.href}>
                            <Link
                                href={c.href}
                                onClick={onNavigate}
                                className={cn(
                                    'block rounded-md px-3 py-1.5 text-sm transition-colors',
                                    path === c.href ? 'text-primary font-medium' : 'text-sidebar-foreground/80 hover:bg-sidebar-accent',
                                )}
                            >
                                {t(c.title)}
                            </Link>
                        </li>
                    ))}
                </ul>
            )}
        </li>
    );
}

/** Pending approval requests, shown to the Super Admin. */
function PendingBadge() {
    const pending = db.approvals.use().filter((a) => a.status === 'pending').length;
    const isSuper = useRole() === 'super_admin';
    return isSuper && pending > 0 ? (
        <span className="bg-primary text-primary-foreground rounded-full px-2 py-0.5 text-xs font-bold">{pending}</span>
    ) : null;
}
