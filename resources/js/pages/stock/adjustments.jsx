import { Badge, btn, Card, Field, fmtDateTime, inputCls, Page, Table } from '@/components/pos/kit';
import { changeStock, db, logActivity } from '@/lib/pos-db';
import { roleLabels, toast, useRole } from '@/lib/pos-store';
import { usePage } from '@inertiajs/react';
import { useState } from 'react';

const reasons = ['Damaged', 'Expired', 'Lost / stolen', 'Counted (stock-take)', 'Found extra', 'Other'];

export default function Adjustments() {
    const products = db.products.use();
    const history = db.adjustments.use();
    const role = useRole();
    const user = usePage().props.auth?.user?.name ?? roleLabels[role];
    const [d, setD] = useState({ productId: products[0]?.id ?? '', direction: 'remove', qty: '', reason: reasons[0], note: '' });
    const set = (k, v) => setD((x) => ({ ...x, [k]: v }));
    const product = products.find((p) => String(p.id) === String(d.productId));

    const submit = (e) => {
        e.preventDefault();
        const qty = Number(d.qty);
        if (!product) return toast('Pick a product', 'error');
        if (!(qty > 0)) return toast('Quantity must be more than 0', 'error');
        const delta = d.direction === 'add' ? qty : -qty;
        changeStock(product.id, delta);
        db.adjustments.add({
            productId: product.id,
            name: product.name,
            delta,
            reason: d.reason,
            note: d.note.trim(),
            by: user,
            after: product.stock + delta,
        });
        logActivity(`Stock ${delta > 0 ? '+' : ''}${delta} ${product.name} (${d.reason})`, 'stock');
        toast(`${product.name}: stock is now ${product.stock + delta}`);
        setD((x) => ({ ...x, qty: '', note: '' }));
    };

    return (
        <Page title="Stock Adjustments" description="Correct stock for damage, expiry, theft or a stock-take. Every change is recorded.">
            <div className="grid gap-5 lg:grid-cols-[340px_minmax(0,1fr)]">
                <Card className="h-fit p-5">
                    <form onSubmit={submit} className="space-y-4">
                        <Field label="Product">
                            <select className={inputCls} value={d.productId} onChange={(e) => set('productId', e.target.value)}>
                                {products.map((p) => (
                                    <option key={p.id} value={p.id}>
                                        {p.name} (stock {p.stock})
                                    </option>
                                ))}
                            </select>
                        </Field>
                        <div className="grid grid-cols-2 gap-3">
                            <Field label="Change">
                                <select className={inputCls} value={d.direction} onChange={(e) => set('direction', e.target.value)}>
                                    <option value="remove">Remove</option>
                                    <option value="add">Add</option>
                                </select>
                            </Field>
                            <Field label="Quantity">
                                <input
                                    type="number"
                                    min={0}
                                    step="any"
                                    className={inputCls}
                                    value={d.qty}
                                    onChange={(e) => set('qty', e.target.value)}
                                />
                            </Field>
                        </div>
                        <Field label="Reason">
                            <select className={inputCls} value={d.reason} onChange={(e) => set('reason', e.target.value)}>
                                {reasons.map((r) => (
                                    <option key={r}>{r}</option>
                                ))}
                            </select>
                        </Field>
                        <Field label="Note">
                            <input className={inputCls} maxLength={200} value={d.note} onChange={(e) => set('note', e.target.value)} />
                        </Field>
                        <button type="submit" className={`${btn.primary} w-full`}>
                            Save adjustment
                        </button>
                    </form>
                </Card>
                <Card>
                    <Table
                        rows={history}
                        empty="No adjustments yet"
                        columns={[
                            { key: 'createdAt', label: 'Date', render: (r) => fmtDateTime(r.createdAt) },
                            { key: 'name', label: 'Product', render: (r) => <span className="font-medium">{r.name}</span> },
                            {
                                key: 'delta',
                                label: 'Change',
                                align: 'end',
                                render: (r) => <Badge tone={r.delta > 0 ? 'success' : 'danger'}>{r.delta > 0 ? `+${r.delta}` : r.delta}</Badge>,
                            },
                            { key: 'after', label: 'New stock', align: 'end' },
                            { key: 'reason', label: 'Reason', render: (r) => r.reason + (r.note ? ` · ${r.note}` : '') },
                            { key: 'by', label: 'By' },
                        ]}
                    />
                </Card>
            </div>
        </Page>
    );
}
