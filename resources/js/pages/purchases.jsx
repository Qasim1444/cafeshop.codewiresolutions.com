import { Badge, btn, Card, Field, fmtDate, inputCls, Modal, Page, Stats, Table } from '@/components/pos/kit';
import { attempt, db } from '@/lib/pos-db';
import { toast, useCan, useCurrency, useMoney } from '@/lib/pos-store';
import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';

/** Stock bought from suppliers. Saving a purchase adds the quantities to stock and updates cost prices. */
export default function Purchases() {
    const purchases = db.purchases.use();
    const suppliers = db.suppliers.use();
    const money = useMoney();
    const [open, setOpen] = useState(false);
    const can = useCan();
    const m = (v) => money(v, { decimals: 2 });
    const supplierName = (id) => suppliers.find((s) => s.id === id)?.name ?? '—';
    const markPaid = (p) => attempt(() => db.purchases.update(p.id, { paid: true }), 'Marked as paid');
    // Entered by mistake: the server takes the quantities back out of stock (refused if they were already sold).
    const remove = (p) =>
        confirm(`Delete this purchase (${m(p.total)})? Its quantities are taken back out of stock.`) &&
        attempt(() => db.purchases.remove(p.id), 'Purchase deleted · stock taken back out');

    return (
        <Page
            title="Purchases"
            description="Record stock you receive from suppliers."
            actions={
                can('purchases.create') && (
                    <button type="button" className={btn.primary} onClick={() => setOpen(true)}>
                        <Plus className="size-4" /> New purchase
                    </button>
                )
            }
        >
            <Stats
                items={[
                    { label: 'Purchases', value: purchases.length },
                    { label: 'Total bought', value: m(purchases.reduce((t, p) => t + p.total, 0)) },
                    { label: 'Unpaid', value: m(purchases.filter((p) => !p.paid).reduce((t, p) => t + p.total, 0)), tone: 'text-amber-500' },
                    { label: 'Suppliers', value: suppliers.length },
                ]}
            />
            <Card className="mt-5">
                <Table
                    rows={purchases}
                    empty="No purchases yet"
                    columns={[
                        { key: 'date', label: 'Date', render: (p) => fmtDate(p.date) },
                        { key: 'ref', label: 'Supplier invoice', render: (p) => p.ref || '—' },
                        { key: 'supplier', label: 'Supplier', render: (p) => supplierName(p.supplierId) },
                        { key: 'items', label: 'Items', render: (p) => p.items.map((i) => `${i.qty} × ${i.name}`).join(', ') },
                        { key: 'total', label: 'Total', align: 'end', render: (p) => <span className="font-semibold">{m(p.total)}</span> },
                        {
                            key: 'paid',
                            label: 'Payment',
                            align: 'end',
                            render: (p) =>
                                p.paid ? (
                                    <Badge tone="success">paid</Badge>
                                ) : !can('purchases.edit') ? (
                                    <Badge tone="warn">unpaid</Badge>
                                ) : (
                                    <button type="button" onClick={() => markPaid(p)} title="Mark as paid">
                                        <Badge tone="warn">unpaid · mark paid</Badge>
                                    </button>
                                ),
                        },
                        can('purchases.delete') && {
                            key: '_del',
                            label: '',
                            align: 'end',
                            render: (p) => (
                                <button
                                    type="button"
                                    className={btn.danger}
                                    onClick={() => remove(p)}
                                    aria-label="Delete purchase"
                                    title="Delete purchase"
                                >
                                    <Trash2 className="size-4" />
                                </button>
                            ),
                        },
                    ].filter(Boolean)}
                />
            </Card>
            <Modal open={open} onOpenChange={setOpen} title="New purchase" wide>
                {open && <PurchaseForm onDone={() => setOpen(false)} />}
            </Modal>
        </Page>
    );
}

function PurchaseForm({ onDone }) {
    const products = db.products.use();
    const suppliers = db.suppliers.use();
    const money = useMoney();
    const cur = useCurrency(); // costs are typed in the store currency, saved in USD
    const lineFor = (p) => ({ productId: p?.id ?? '', qty: 1, cost: cur.toDisplay(p?.cost ?? 0) });
    const [supplierId, setSupplierId] = useState(suppliers[0]?.id ?? '');
    const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
    const [ref, setRef] = useState('');
    const [paid, setPaid] = useState(true);
    const [lines, setLines] = useState([lineFor(products[0])]);
    const setLine = (i, patch) => setLines((ls) => ls.map((l, j) => (j === i ? { ...l, ...patch } : l)));
    const total = lines.reduce((t, l) => t + Number(l.qty) * cur.toBase(l.cost), 0);

    const [busy, setBusy] = useState(false);
    const submit = async (e) => {
        e.preventDefault();
        if (!suppliers.length) return toast('Add a supplier first', 'error');
        const items = [];
        for (const l of lines) {
            const p = products.find((x) => String(x.id) === String(l.productId));
            if (!p || !(Number(l.qty) > 0) || !(Number(l.cost) >= 0)) return toast('Each line needs a product, quantity above 0 and a cost', 'error');
            items.push({ productId: p.id, name: p.name, qty: Number(l.qty), cost: cur.toBase(l.cost) });
        }
        // The server adds the stock and updates each product's cost in one transaction.
        setBusy(true);
        const ok = await attempt(
            () => db.purchases.add({ supplierId: Number(supplierId), date, ref: ref.trim(), paid, items }),
            'Purchase saved · stock updated',
        );
        setBusy(false);
        if (ok) onDone();
    };

    return (
        <form onSubmit={submit} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-3">
                <Field label="Supplier">
                    <select className={inputCls} value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
                        {suppliers.map((s) => (
                            <option key={s.id} value={s.id}>
                                {s.name}
                            </option>
                        ))}
                    </select>
                </Field>
                <Field label="Date">
                    <input type="date" className={inputCls} value={date} onChange={(e) => setDate(e.target.value)} />
                </Field>
                <Field label="Supplier invoice no.">
                    <input className={inputCls} maxLength={40} value={ref} onChange={(e) => setRef(e.target.value)} />
                </Field>
            </div>
            <div className="space-y-2">
                {lines.map((l, i) => (
                    <div key={i} className="grid grid-cols-[minmax(0,1fr)_80px_100px_32px] items-center gap-2">
                        <select
                            className={inputCls}
                            aria-label="Product"
                            value={l.productId}
                            onChange={(e) =>
                                setLine(i, {
                                    productId: e.target.value,
                                    cost: cur.toDisplay(products.find((p) => String(p.id) === e.target.value)?.cost ?? 0),
                                })
                            }
                        >
                            {products.map((p) => (
                                <option key={p.id} value={p.id}>
                                    {p.name}
                                </option>
                            ))}
                        </select>
                        <input
                            type="number"
                            min={0}
                            aria-label="Quantity"
                            className={inputCls}
                            value={l.qty}
                            onChange={(e) => setLine(i, { qty: e.target.value })}
                        />
                        <input
                            type="number"
                            min={0}
                            step="0.01"
                            aria-label={`Unit cost (${cur.code})`}
                            className={inputCls}
                            value={l.cost}
                            onChange={(e) => setLine(i, { cost: e.target.value })}
                        />
                        <button
                            type="button"
                            className={btn.danger}
                            disabled={lines.length === 1}
                            onClick={() => setLines((ls) => ls.filter((_, j) => j !== i))}
                            aria-label="Remove line"
                        >
                            <Trash2 className="size-4" />
                        </button>
                    </div>
                ))}
                <button type="button" className={`${btn.outline} h-9`} onClick={() => setLines((ls) => [...ls, lineFor(products[0])])}>
                    <Plus className="size-4" /> Add line
                </button>
            </div>
            <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={paid} onChange={(e) => setPaid(e.target.checked)} /> Already paid
            </label>
            <div className="flex items-center justify-between border-t pt-4">
                <span className="text-lg font-bold">{money(total, { decimals: 2 })}</span>
                <button type="submit" className={btn.primary} disabled={busy}>
                    Save purchase
                </button>
            </div>
        </form>
    );
}
