import { PosNavbar } from '@/components/pos/pos-navbar';
import { PosSidebar } from '@/components/pos/pos-sidebar';
import { applyLanguage } from '@/lib/i18n';
import { toast, toastStore, useUi } from '@/lib/pos-store';
import { cn } from '@/lib/utils';
import { usePage } from '@inertiajs/react';
import { CheckCircle2, Info, XCircle } from 'lucide-react';
import { useEffect, useState } from 'react';
/**
 * Main POS shell: sticky navbar on every page. The sidebar menu appears on every page
 * except the POS Terminal, which stays full width.
 * Usage: <PosLayout>...page content...</PosLayout>
 */
export default function PosLayout({ children }) {
    const { language } = useUi();
    const { url, props } = usePage();
    const path = url.split('?')[0];
    // Server flash messages (e.g. "Admin created") show as toasts.
    useEffect(() => {
        if (props.flash?.success) toast(props.flash.success);
        if (props.flash?.error) toast(props.flash.error, 'error');
    }, [props.flash]);
    const withSidebar = path !== '/pos' && !path.startsWith('/pos/');
    const [mobileOpen, setMobileOpen] = useState(false);
    useEffect(() => applyLanguage(language), [language]);
    return (
        <div className="bg-background text-foreground min-h-screen">
            {withSidebar && <PosSidebar mobileOpen={mobileOpen} onClose={() => setMobileOpen(false)} />}
            <div className={cn('flex min-h-screen min-w-0 flex-col', withSidebar && 'lg:ps-64')}>
                <PosNavbar withSidebar={withSidebar} onOpenSidebar={() => setMobileOpen(true)} />
                <main className="min-w-0 flex-1 p-4 sm:p-5 lg:p-6">{children}</main>
            </div>
            <Toaster />
        </div>
    );
}
function Toaster() {
    const { items } = toastStore.use();
    return (
        <div className="pointer-events-none fixed end-4 bottom-4 z-[60] flex flex-col gap-2">
            {items.map((t) => {
                const Icon = t.tone === 'success' ? CheckCircle2 : t.tone === 'error' ? XCircle : Info;
                return (
                    <div
                        key={t.id}
                        className="animate-in border-border bg-popover text-popover-foreground fade-in-0 slide-in-from-bottom-2 pointer-events-auto flex items-center gap-3 rounded-xl border px-4 py-3 text-sm shadow-lg"
                    >
                        <Icon
                            className={cn('size-5', t.tone === 'success' ? 'text-success' : t.tone === 'error' ? 'text-destructive' : 'text-gold')}
                        />
                        {t.message}
                    </div>
                );
            })}
        </div>
    );
}
