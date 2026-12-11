import { btn } from '@/components/pos/kit';
import { api, browserData } from '@/lib/pos-db';
import { toast, useRole } from '@/lib/pos-store';
import { router } from '@inertiajs/react';
import { DatabaseZap } from 'lucide-react';
import { useEffect, useState } from 'react';

/**
 * Super Admin only, shown while the database is still empty: moves the products, sales and
 * other records the old browser-only version saved into MySQL (one time).
 */
export function ImportBanner() {
    const isSuper = useRole() === 'super_admin';
    const [needed, setNeeded] = useState(false);
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        // Ask once per browser session; once the database has data the banner never comes back.
        if (!isSuper || sessionStorage.getItem('pos.importDone')) return;
        api('GET', '/data/import').then(
            (r) => {
                setNeeded(r.needed);
                if (!r.needed) sessionStorage.setItem('pos.importDone', '1');
            },
            () => {},
        );
    }, [isSuper]);

    if (!needed) return null;

    const run = async () => {
        const payload = browserData();
        const count = Object.values(payload.collections).reduce((n, rows) => n + rows.length, 0);
        if (!confirm(`Copy ${count} records saved in this browser into the database? This is done once.`)) return;
        setBusy(true);
        try {
            const res = await api('POST', '/data/import', payload);
            const total = Object.values(res.imported).reduce((a, b) => a + b, 0);
            toast(`Imported ${total} records${res.skipped ? ` (${res.skipped} skipped)` : ''}`);
            setNeeded(false);
            router.reload();
        } catch (e) {
            toast(e.message, 'error');
        } finally {
            setBusy(false);
        }
    };

    return (
        <div className="border-primary/30 bg-primary/5 mb-6 flex flex-wrap items-center gap-4 rounded-xl border p-4">
            <DatabaseZap className="text-primary size-6 shrink-0" />
            <div className="min-w-0 flex-1">
                <p className="font-semibold">Move your data to the database</p>
                <p className="text-muted-foreground text-sm">
                    The database is empty. Import the products, sales, customers and other records saved in this browser, or the starter catalog if
                    there are none.
                </p>
            </div>
            <button type="button" className={btn.primary} onClick={run} disabled={busy}>
                {busy ? 'Importing…' : 'Import now'}
            </button>
        </div>
    );
}
