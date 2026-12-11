import { btn, Card, fmtDateTime, Page, Table } from '@/components/pos/kit';
import { db, useHeldOrders } from '@/lib/pos-db';
import { cart, toast, useCan, useCart, useMoney } from '@/lib/pos-store';
import { router } from '@inertiajs/react';
import { Play, Trash2 } from 'lucide-react';

export default function HeldOrders() {
    const held = useHeldOrders();
    const can = useCan();
    const { items } = useCart();
    const money = useMoney();
    const resume = (o) => {
        if (items.length) return toast('Finish or hold the current sale on the POS first', 'error');
        cart.load(o);
        db.held.remove(o.id).catch(() => {});
        router.visit('/pos');
    };
    const remove = (o) =>
        confirm(`Delete held order #${o.ref}?`) &&
        db.held.remove(o.id).then(
            () => toast('Held order deleted', 'info'),
            (e) => toast(e.message, 'error'),
        );
    return (
        <Page title="Held Orders" description="Sales parked with Hold on the POS. Resume one to finish it.">
            <Card>
                <Table
                    rows={held}
                    rowKey={(o) => o.ref}
                    empty="No orders on hold"
                    columns={[
                        { key: 'ref', label: 'Order', render: (o) => <span className="font-mono font-medium">#{o.ref}</span> },
                        { key: 'heldAt', label: 'Held at', render: (o) => fmtDateTime(o.heldAt) },
                        { key: 'customer', label: 'Customer', render: (o) => o.customer || 'Walk-in' },
                        { key: 'items', label: 'Items', align: 'end', render: (o) => o.items.reduce((n, i) => n + i.qty, 0) },
                        {
                            key: 'total',
                            label: 'Total',
                            align: 'end',
                            render: (o) => <span className="font-semibold">{money(o.total, { decimals: 2 })}</span>,
                        },
                        {
                            key: '_a',
                            label: '',
                            align: 'end',
                            render: (o) => (
                                <div className="flex justify-end gap-1">
                                    {can('pos.view') && (
                                        <button type="button" className={`${btn.outline} h-8 px-3`} onClick={() => resume(o)}>
                                            <Play className="size-3.5" /> Resume
                                        </button>
                                    )}
                                    {can('held_orders.delete') && (
                                        <button type="button" className={btn.danger} onClick={() => remove(o)} aria-label="Delete">
                                            <Trash2 className="size-4" />
                                        </button>
                                    )}
                                </div>
                            ),
                        },
                    ]}
                />
            </Card>
        </Page>
    );
}
