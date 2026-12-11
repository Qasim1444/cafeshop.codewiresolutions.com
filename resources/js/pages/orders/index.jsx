import { Badge, Card, fmtDateTime, inputCls, Page, SearchBox, Stats, Table } from '@/components/pos/kit';
import { SaleActions, statusTone } from '@/components/pos/sale-actions';
import { counted, dayKey, db } from '@/lib/pos-db';
import { useMoney } from '@/lib/pos-store';
import { useState } from 'react';

export default function Orders() {
    const orders = db.orders.use();
    const money = useMoney();
    const [q, setQ] = useState('');
    const [day, setDay] = useState('');
    const [pay, setPay] = useState('');

    const s = q.trim().toLowerCase();
    const rows = orders.filter(
        (o) =>
            (!s || o.invoiceNo.includes(s) || (o.customer ?? '').toLowerCase().includes(s) || (o.cashier ?? '').toLowerCase().includes(s)) &&
            (!day || dayKey(o.createdAt) === day) &&
            (!pay || o.payment === pay),
    );
    const today = dayKey(new Date().toISOString());
    const todays = orders.filter((o) => counted(o) && dayKey(o.createdAt) === today);
    const valid = orders.filter(counted);
    const m = (v) => money(v, { decimals: 2 });

    return (
        <Page title="All Orders" description="Every completed sale from the POS.">
            <Stats
                items={[
                    { label: 'Orders today', value: todays.length },
                    { label: 'Sales today', value: m(todays.reduce((t, o) => t + o.total, 0)) },
                    { label: 'All orders', value: valid.length },
                    { label: 'All-time sales', value: m(valid.reduce((t, o) => t + o.total, 0)) },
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
                        {
                            key: 'total',
                            label: 'Total',
                            align: 'end',
                            render: (o) => (
                                <span className={o.status === 'void' ? 'text-muted-foreground font-semibold line-through' : 'font-semibold'}>
                                    {m(o.total)}
                                </span>
                            ),
                        },
                        {
                            key: 'status',
                            label: 'Status',
                            render: (o) => (
                                <span
                                    title={
                                        o.status === 'void'
                                            ? `Voided by ${o.voidedBy}: ${o.voidReason}`
                                            : o.editedAt
                                              ? `Corrected by ${o.editedBy}, ${fmtDateTime(o.editedAt)}`
                                              : undefined
                                    }
                                >
                                    <Badge tone={statusTone[o.status]}>{o.status}</Badge>
                                    {o.editedAt && o.status !== 'void' && <span className="text-muted-foreground ml-1 text-xs">edited</span>}
                                </span>
                            ),
                        },
                        { key: '_a', label: '', align: 'end', render: (o) => <SaleActions order={o} /> },
                    ]}
                />
            </Card>
        </Page>
    );
}
