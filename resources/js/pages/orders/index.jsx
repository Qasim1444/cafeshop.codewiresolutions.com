import { Badge, btn, Card, fmtDateTime, inputCls, Modal, Page, ReceiptFrame, SearchBox, Stats, Table } from '@/components/pos/kit';
import { dayKey, db, recordReturn } from '@/lib/pos-db';
import { toast, useMoney, useSettings } from '@/lib/pos-store';
import { printReceipt } from '@/lib/receipt';
import { Eye, Printer, RotateCcw } from 'lucide-react';
import { useState } from 'react';

const statusTone = { completed: 'success', refunded: 'danger', 'partly refunded': 'warn' };

export default function Orders() {
    const orders = db.orders.use();
    const settings = useSettings();
    const money = useMoney();
    const [q, setQ] = useState('');
    const [day, setDay] = useState('');
    const [pay, setPay] = useState('');
    const [view, setView] = useState(null);
    const [refund, setRefund] = useState(null);

    const s = q.trim().toLowerCase();
    const rows = orders.filter(
        (o) =>
            (!s || o.invoiceNo.includes(s) || (o.customer ?? '').toLowerCase().includes(s) || (o.cashier ?? '').toLowerCase().includes(s)) &&
            (!day || dayKey(o.createdAt) === day) &&
            (!pay || o.payment === pay),
    );
    const today = dayKey(new Date().toISOString());
    const todays = orders.filter((o) => dayKey(o.createdAt) === today);
    const m = (v) => money(v, { decimals: 2 });

    return (
        <Page title="All Orders" description="Every completed sale from the POS.">
            <Stats
                items={[
                    { label: 'Orders today', value: todays.length },
                    { label: 'Sales today', value: m(todays.reduce((t, o) => t + o.total, 0)) },
                    { label: 'All orders', value: orders.length },
                    { label: 'All-time sales', value: m(orders.reduce((t, o) => t + o.total, 0)) },
                ]}
            />
            <Card className="mt-5">
                <div className="border-border flex flex-wrap gap-2 border-b p-3">
                    <SearchBox value={q} onChange={setQ} placeholder="Invoice, customer or cashier" className="w-full sm:max-w-xs" />
                    <input type="date" className={`${inputCls} w-auto`} value={day} onChange={(e) => setDay(e.target.value)} aria-label="Date" />
                    <select className={`${inputCls} w-auto`} value={pay} onChange={(e) => setPay(e.target.value)} aria-label="Payment">
                        <option value="">All payments</option>
                        <option value="cash">Cash</option>
                        <option value="card">Card</option>
                        <option value="wallet">Wallet</option>
                    </select>
                </div>
                <Table
                    rows={rows}
                    empty="No orders yet — completed POS sales appear here."
                    columns={[
                        { key: 'invoiceNo', label: 'Invoice', render: (o) => <span className="font-mono font-medium">#{o.invoiceNo}</span> },
                        { key: 'createdAt', label: 'Date', render: (o) => fmtDateTime(o.createdAt) },
                        { key: 'customer', label: 'Customer', render: (o) => o.customer || 'Walk-in' },
                        { key: 'cashier', label: 'Cashier', render: (o) => o.cashier || '—' },
                        { key: 'items', label: 'Items', align: 'end', render: (o) => o.items.reduce((n, i) => n + i.qty, 0) },
                        { key: 'payment', label: 'Payment', render: (o) => <span className="capitalize">{o.payment}</span> },
                        { key: 'total', label: 'Total', align: 'end', render: (o) => <span className="font-semibold">{m(o.total)}</span> },
                        { key: 'status', label: 'Status', render: (o) => <Badge tone={statusTone[o.status]}>{o.status}</Badge> },
                        {
                            key: '_a',
                            label: '',
                            align: 'end',
                            render: (o) => (
                                <div className="flex justify-end gap-1">
                                    <button type="button" className={btn.icon} onClick={() => setView(o)} aria-label="View receipt">
                                        <Eye className="size-4" />
                                    </button>
                                    <button type="button" className={btn.icon} onClick={() => printReceipt(o, settings)} aria-label="Print receipt">
                                        <Printer className="size-4" />
                                    </button>
                                    {o.status !== 'refunded' && (
                                        <button type="button" className={btn.icon} onClick={() => setRefund(o)} aria-label="Refund">
                                            <RotateCcw className="size-4" />
                                        </button>
                                    )}
                                </div>
                            ),
                        },
                    ]}
                />
            </Card>

            <Modal open={!!view} onOpenChange={(o) => !o && setView(null)} title={view ? `Receipt #${view.invoiceNo}` : ''}>
                {view && (
                    <>
                        <ReceiptFrame order={view} settings={settings} />
                        <button type="button" className={`${btn.primary} mt-4 w-full`} onClick={() => printReceipt(view, settings)}>
                            <Printer className="size-4" /> Print receipt
                        </button>
                    </>
                )}
            </Modal>
            <Modal open={!!refund} onOpenChange={(o) => !o && setRefund(null)} title={refund ? `Refund #${refund.invoiceNo}` : ''}>
                {refund && <RefundForm order={refund} onDone={() => setRefund(null)} />}
            </Modal>
        </Page>
    );
}

function RefundForm({ order, onDone }) {
    const money = useMoney();
    const left = (i) => i.qty - (order.returned?.[i.productId] ?? 0);
    const [qty, setQty] = useState(() => Object.fromEntries(order.items.map((i) => [i.productId, left(i)])));
    const [reason, setReason] = useState('');
    const items = order.items.filter((i) => qty[i.productId] > 0).map((i) => ({ ...i, qty: qty[i.productId] }));
    const amount = items.reduce((s, i) => s + i.price * i.qty, 0);
    const submit = (e) => {
        e.preventDefault();
        if (!items.length) return toast('Choose at least one item', 'error');
        if (!reason.trim()) return toast('Write a reason for the refund', 'error');
        recordReturn(order, items, reason.trim());
        toast(`Refunded ${money(amount, { decimals: 2 })} · items back in stock`);
        onDone();
    };
    return (
        <form onSubmit={submit} className="space-y-4">
            <ul className="divide-border divide-y rounded-lg border">
                {order.items.map((i) => (
                    <li key={i.productId} className="flex items-center gap-3 px-3 py-2 text-sm">
                        <span className="min-w-0 flex-1 truncate">
                            {i.name} <span className="text-muted-foreground">× {left(i)} left</span>
                        </span>
                        <input
                            type="number"
                            min={0}
                            max={left(i)}
                            aria-label={`Return quantity for ${i.name}`}
                            disabled={left(i) <= 0}
                            className={`${inputCls} h-8 w-20 text-center`}
                            value={qty[i.productId]}
                            onChange={(e) => setQty((x) => ({ ...x, [i.productId]: Math.max(0, Math.min(left(i), Number(e.target.value) || 0)) }))}
                        />
                    </li>
                ))}
            </ul>
            <input
                className={inputCls}
                maxLength={200}
                placeholder="Reason (e.g. damaged, wrong item)"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
            />
            <button type="submit" className={`${btn.primary} w-full`}>
                Refund {money(amount, { decimals: 2 })}
            </button>
        </form>
    );
}
