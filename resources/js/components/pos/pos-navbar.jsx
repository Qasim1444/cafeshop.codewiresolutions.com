import AppLogoIcon from '@/components/app/app-logo-icon';
import { useAppearance } from '@/hooks/use-appearance';
import { languages, setLanguage, useT } from '@/lib/i18n';
import { notificationStore, roleLabels, roleStore, toast, useNotifications, useRole, useSettings, useUi } from '@/lib/pos-store';
import { cn } from '@/lib/utils';
import { Link, router, usePage } from '@inertiajs/react';
import * as Menu from '@radix-ui/react-dropdown-menu';
import {
    AlertTriangle,
    Bell,
    Check,
    CircleHelp,
    CreditCard,
    DatabaseBackup,
    Globe,
    LayoutGrid,
    MailOpen,
    Menu as MenuIcon,
    Monitor,
    Moon,
    Power,
    Settings,
    ShieldCheck,
    ShoppingCart,
    Sun,
    User,
    X,
} from 'lucide-react';
const panel =
    'z-50 overflow-hidden rounded-xl border border-border bg-popover text-popover-foreground shadow-lg data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95 data-[state=open]:slide-in-from-top-2 data-[state=closed]:animate-out data-[state=closed]:fade-out-0';
const row =
    'flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-sm text-popover-foreground/80 outline-none transition-colors data-[highlighted]:bg-accent data-[highlighted]:text-popover-foreground';
const iconBtn =
    'relative flex size-9 items-center justify-center rounded-full text-muted-foreground outline-none transition-colors hover:bg-accent hover:text-foreground data-[state=open]:bg-accent data-[state=open]:text-foreground';
/** withSidebar: Dashboard (sidebar holds the logo; ☰ opens it on mobile). The Menu button shows on every page except the Dashboard. */
export function PosNavbar({ withSidebar = false, onOpenSidebar }) {
    const t = useT();
    const isSuper = useRole() === 'super_admin';
    const { storeName } = useSettings();
    const onMenuPage = usePage().url.split('?')[0] === '/menu';
    return (
        <header className="border-border bg-background/85 sticky top-0 z-30 flex h-16 items-center gap-3 border-b px-4 backdrop-blur-md sm:px-6">
            {withSidebar && (
                <button type="button" onClick={onOpenSidebar} className={cn(iconBtn, 'lg:hidden')} aria-label="Open menu">
                    <MenuIcon className="size-5" />
                </button>
            )}
            <Link href="/dashboard" className={cn('flex min-w-0 items-center gap-2.5', withSidebar && 'lg:hidden')}>
                <AppLogoIcon />
                <span className="hidden truncate text-base font-extrabold tracking-tight uppercase sm:block">{storeName}</span>
            </Link>
            {!withSidebar && (
                <Link
                    href="/menu"
                    className={cn(
                        'ms-1 flex h-9 items-center gap-2 rounded-lg border px-3 text-sm font-medium transition-colors sm:ms-3',
                        onMenuPage ? 'border-primary bg-primary text-primary-foreground' : 'border-border text-foreground hover:bg-accent',
                    )}
                >
                    <LayoutGrid className="size-4" />
                    {t('Menu')}
                </Link>
            )}

            <div className="ms-auto flex items-center gap-1 sm:gap-1.5">
                <LanguageMenu />
                <ThemeMenu />
                {isSuper && (
                    <Link href="/system-settings" className={iconBtn} title={t('Settings')} aria-label={t('Settings')}>
                        <Settings className="size-5" />
                    </Link>
                )}
                <NotificationMenu />
                <UserMenu />
            </div>
        </header>
    );
}
/* ------------------------------------------------------------- Language */
function LanguageMenu() {
    const t = useT();
    const { language } = useUi();
    return (
        <Menu.Root modal={false}>
            <Menu.Trigger className={iconBtn} aria-label="Language">
                <Globe className="size-5" />
            </Menu.Trigger>
            <Menu.Portal>
                <Menu.Content align="end" sideOffset={10} className={cn(panel, 'w-56 p-2')}>
                    {languages.map((l) => (
                        <Menu.Item
                            key={l.code}
                            onSelect={() => setLanguage(l.code)}
                            className={cn(row, language === l.code && 'bg-accent text-primary data-[highlighted]:text-primary font-medium')}
                        >
                            <span className="flex-1">{t(l.label)}</span>
                            {language === l.code && <Check className="size-4" />}
                        </Menu.Item>
                    ))}
                </Menu.Content>
            </Menu.Portal>
        </Menu.Root>
    );
}
/* ------------------------------------------------------------- Theme */
function ThemeMenu() {
    const t = useT();
    const { appearance, updateAppearance } = useAppearance();
    const options = [
        { value: 'light', label: 'Light', icon: Sun },
        { value: 'dark', label: 'Dark', icon: Moon },
        { value: 'system', label: 'System', icon: Monitor },
    ];
    const Current = appearance === 'light' ? Sun : appearance === 'dark' ? Moon : Monitor;
    return (
        <Menu.Root modal={false}>
            <Menu.Trigger className={iconBtn} aria-label="Theme">
                <Current className="size-5" />
            </Menu.Trigger>
            <Menu.Portal>
                <Menu.Content align="end" sideOffset={10} className={cn(panel, 'w-56 p-2')}>
                    {options.map(({ value, label, icon: Icon }) => (
                        <Menu.Item
                            key={value}
                            onSelect={() => updateAppearance(value)}
                            className={cn(row, appearance === value && 'bg-accent text-primary data-[highlighted]:text-primary font-medium')}
                        >
                            <Icon className="size-5" />
                            <span className="flex-1">{t(label)}</span>
                            {appearance === value && <Check className="size-4" />}
                        </Menu.Item>
                    ))}
                </Menu.Content>
            </Menu.Portal>
        </Menu.Root>
    );
}
/* ------------------------------------------------------------- Notifications */
const kindStyle = {
    order: { icon: ShoppingCart, cls: 'bg-success/15 text-success' },
    stock: { icon: AlertTriangle, cls: 'bg-gold/15 text-gold' },
    user: { icon: User, cls: 'bg-primary/15 text-primary' },
    payment: { icon: CreditCard, cls: 'bg-chart-3/20 text-chart-3' },
    system: { icon: DatabaseBackup, cls: 'bg-chart-5/20 text-chart-5' },
};
function NotificationMenu() {
    const t = useT();
    const items = useNotifications();
    const unread = items.filter((n) => n.unread).length;
    const update = (fn) => notificationStore.set((s) => ({ items: fn(s.items) }));
    const markAll = () => {
        update((l) => l.map((n) => ({ ...n, unread: false })));
        toast('All notifications marked as read');
    };
    return (
        <Menu.Root modal={false}>
            <Menu.Trigger className={iconBtn} aria-label="Notifications">
                <Bell className="size-5" />
                {unread > 0 && (
                    <span className="border-background bg-destructive absolute -end-0.5 -top-0.5 flex min-w-5 items-center justify-center rounded-full border-2 px-1 text-[11px] leading-4 font-bold text-white">
                        {unread}
                    </span>
                )}
            </Menu.Trigger>
            <Menu.Portal>
                <Menu.Content align="end" sideOffset={10} className={cn(panel, 'w-[min(400px,calc(100vw-24px))]')}>
                    <div className="border-border flex items-center justify-between border-b px-5 py-4">
                        <div className="flex items-center gap-2">
                            <h3 className="text-lg font-semibold">{t('Notification')}</h3>
                            {unread > 0 && (
                                <span className="bg-primary/15 text-primary rounded-full px-2 py-0.5 text-xs font-semibold">{unread} new</span>
                            )}
                        </div>
                        <button
                            onClick={markAll}
                            disabled={unread === 0}
                            title={t('Mark all as read')}
                            className="text-muted-foreground hover:bg-accent hover:text-foreground flex size-9 items-center justify-center rounded-full transition disabled:opacity-40"
                        >
                            <MailOpen className="size-5" />
                        </button>
                    </div>

                    <div className="pos-scroll max-h-[420px] overflow-y-auto">
                        {items.length === 0 && <p className="text-muted-foreground px-5 py-10 text-center text-sm">You're all caught up.</p>}
                        {items.map((n) => {
                            const k = kindStyle[n.kind];
                            const Icon = k.icon;
                            return (
                                <Menu.Item
                                    key={n.id}
                                    onSelect={(e) => {
                                        e.preventDefault();
                                        update((l) => l.map((x) => (x.id === n.id ? { ...x, unread: !x.unread } : x)));
                                    }}
                                    className="group border-border data-[highlighted]:bg-accent/60 flex cursor-pointer gap-4 border-b px-5 py-4 outline-none last:border-0"
                                >
                                    <span
                                        className={cn('flex size-11 shrink-0 items-center justify-center rounded-full text-sm font-semibold', k.cls)}
                                    >
                                        {n.initials ?? <Icon className="size-5" />}
                                    </span>
                                    <div className="min-w-0 flex-1">
                                        <p
                                            className={cn(
                                                'text-[15px]',
                                                n.unread ? 'text-foreground font-semibold' : 'text-foreground/80 font-medium',
                                            )}
                                        >
                                            {n.title}
                                        </p>
                                        <p className="text-muted-foreground mt-0.5 text-sm">{n.body}</p>
                                        <p className="text-muted-foreground/80 mt-1 text-xs">{n.time}</p>
                                    </div>
                                    <div className="flex flex-col items-center gap-2">
                                        <span className={cn('mt-1.5 size-2.5 rounded-full', n.unread ? 'bg-primary' : 'bg-transparent')} />
                                        <button
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                update((l) => l.filter((x) => x.id !== n.id));
                                            }}
                                            className="text-muted-foreground hover:bg-background hover:text-foreground rounded-full p-1 opacity-0 transition group-hover:opacity-100"
                                            title="Dismiss"
                                        >
                                            <X className="size-3.5" />
                                        </button>
                                    </div>
                                </Menu.Item>
                            );
                        })}
                    </div>

                    <div className="border-border border-t p-3">
                        <Menu.Item asChild>
                            <Link
                                href="/notifications"
                                className="bg-primary text-primary-foreground hover:bg-primary/90 data-[highlighted]:bg-primary/90 block rounded-lg py-2.5 text-center text-sm font-semibold transition outline-none"
                            >
                                {t('View all notifications')}
                            </Link>
                        </Menu.Item>
                    </div>
                </Menu.Content>
            </Menu.Portal>
        </Menu.Root>
    );
}
/* ------------------------------------------------------------- User */
export function UserAvatar({ name, size = 'md' }) {
    const initials = name
        .split(' ')
        .map((p) => p[0])
        .join('')
        .slice(0, 2)
        .toUpperCase();
    return (
        <span className={cn('relative inline-flex shrink-0', size === 'md' ? 'size-9' : 'size-11')}>
            <span className="bg-primary text-primary-foreground flex size-full items-center justify-center rounded-full text-sm font-semibold">
                {initials}
            </span>
            <span className="border-popover bg-success absolute end-0 bottom-0 size-3 rounded-full border-2" />
        </span>
    );
}
function UserMenu() {
    const t = useT();
    const role = useRole();
    const { auth } = usePage().props;
    const name = auth?.user?.name ?? 'Guest';
    const switchRole = (r) => {
        roleStore.set({ role: r });
        toast(`Now viewing as ${roleLabels[r]}`, 'info');
    };
    const Item = ({ icon: Icon, children, href, onSelect, badge }) => {
        const content = (
            <>
                <Icon className="size-5" />
                <span className="flex-1">{children}</span>
                {badge && (
                    <span className="bg-destructive flex size-6 items-center justify-center rounded-full text-xs font-bold text-white">{badge}</span>
                )}
            </>
        );
        return href ? (
            <Menu.Item asChild className={row}>
                <Link href={href}>{content}</Link>
            </Menu.Item>
        ) : (
            <Menu.Item className={row} onSelect={onSelect}>
                {content}
            </Menu.Item>
        );
    };
    return (
        <Menu.Root modal={false}>
            <Menu.Trigger className="focus-visible:ring-ring ms-1 rounded-full outline-none focus-visible:ring-2" aria-label="Account">
                <UserAvatar name={name} />
            </Menu.Trigger>
            <Menu.Portal>
                <Menu.Content align="end" sideOffset={10} className={cn(panel, 'w-72')}>
                    <div className="flex items-center gap-3 px-5 py-4">
                        <UserAvatar name={name} size="lg" />
                        <div className="min-w-0">
                            <p className="truncate font-semibold">{name}</p>
                            <p className="text-muted-foreground text-sm">{t(roleLabels[role])}</p>
                        </div>
                    </div>
                    <Menu.Separator className="bg-border h-px" />
                    <div className="p-2">
                        <Item icon={User} href="/settings/profile">
                            {t('My Profile')}
                        </Item>
                        {role === 'super_admin' && (
                            <Item icon={Settings} href="/system-settings">
                                {t('Settings')}
                            </Item>
                        )}
                    </div>
                    <Menu.Separator className="bg-border h-px" />
                    <div className="p-2">
                        <Item icon={CircleHelp} href="/faq">
                            {t('FAQ')}
                        </Item>
                    </div>
                    <Menu.Separator className="bg-border h-px" />
                    {/* Demo helper to preview both roles; hidden once a real user (with a role from Laravel) is logged in. */}
                    {!auth?.user && (
                        <div className="p-2">
                            <p className="text-muted-foreground px-3 pt-1 pb-1.5 text-xs font-medium tracking-wider uppercase">
                                {t('Switch role')} (demo)
                            </p>
                            {['super_admin', 'admin'].map((r) => (
                                <Menu.Item
                                    key={r}
                                    className={cn(row, role === r && 'text-primary data-[highlighted]:text-primary')}
                                    onSelect={() => switchRole(r)}
                                >
                                    <ShieldCheck className="size-5" />
                                    <span className="flex-1">{t(roleLabels[r])}</span>
                                    {role === r && <Check className="size-4" />}
                                </Menu.Item>
                            ))}
                        </div>
                    )}
                    {!auth?.user && <Menu.Separator className="bg-border h-px" />}
                    <div className="p-2">
                        <Menu.Item className={row} onSelect={() => router.post('/logout')}>
                            <Power className="size-5" />
                            <span className="flex-1">{t('Log Out')}</span>
                        </Menu.Item>
                    </div>
                </Menu.Content>
            </Menu.Portal>
        </Menu.Root>
    );
}
