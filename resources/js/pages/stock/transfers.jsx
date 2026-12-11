import { btn, Card, Field, fmtDateTime, inputCls, Page, Table } from '@/components/pos/kit';
import { attempt, db } from '@/lib/pos-db';
import { toast, useCan } from '@/lib/pos-store';
import { useState } from 'react';

/** Records stock moving between branches (per-branch quantities arrive with the backend). */
export default function Transfers() {
    const products = db.products.use();
    const stores = db.stores.use();
    const transfers = db.transfers.use();
    const can = useCan();
    const canCreate = can('stock_transfers.create');
    const [d, setD] = useState({
        productId: products[0]?.id ?? '',
        qty: '',
        from: stores[0]?.name ?? '',
        to: stores[1]?.name ?? stores[0]?.name ?? '',
        note: '',
    });
    const set = (k, v) => setD((x) => ({ ...x, [k]: v }));

    const submit = async (e) => {
        e.preventDefault();
        if (!can('stock_transfers.create')) return toast("You don't have permission to do this", 'error');
        const product = products.find((p) => String(p.id) === String(d.productId || products[0]?.id));
        const from = d.from || stores[0]?.name || '';
        const to = d.to || stores[1]?.name || from;
        const qty = Number(d.qty);
        if (!product) return toast('Pick a product', 'error');
        if (!(qty > 0)) return toast('Quantity must be more than 0', 'error');
        if (!from || from === to) return toast('Choose two different branches', 'error');
        if (await attempt(() => db.transfers.add({ productId: product.id, qty, from, to, note: d.note.trim() }), 'Transfer recorded')) {
            setD((x) => ({ ...x, qty: '', note: '' }));
        }
    };

    return (
        <Page title="Stock Transfers" description="Move stock between your branches. Add branches under Stores & Branches.">
            <div className={`grid gap-5 ${canCreate ? 'lg:grid-cols-[340px_minmax(0,1fr)]' : ''}`}>
                {canCreate && (
                    <Card className="h-fit p-5">
                        {stores.length < 2 ? (
                            <p className="text-muted-foreground text-sm">Add at least two branches in Stores & Branches to transfer stock.</p>
                        ) : (
                            <form onSubmit={submit} className="space-y-4">
                                <Field label="Product">
                                    <select className={inputCls} value={d.productId} onChange={(e) => set('productId', e.target.value)}>
                                        {products.map((p) => (
                                            <option key={p.id} value={p.id}>
                                                {p.name}
                                            </option>
                                        ))}
                                    </select>
                                </Field>
                                <Field label="Quantity">
                                    <input type="number" min={0} className={inputCls} value={d.qty} onChange={(e) => set('qty', e.target.value)} />
                                </Field>
                                <div className="grid grid-cols-2 gap-3">
                                    {['from', 'to'].map((k) => (
                                        <Field key={k} label={k === 'from' ? 'From' : 'To'}>
                                            <select className={inputCls} value={d[k]} onChange={(e) => set(k, e.target.value)}>
                                                {stores.map((s) => (
                                                    <option key={s.id}>{s.name}</option>
                                                ))}
                                            </select>
                                        </Field>
                                    ))}
                                </div>
                                <Field label="Note">
                                    <input className={inputCls} maxLength={200} value={d.note} onChange={(e) => set('note', e.target.value)} />
                                </Field>
                                <button type="submit" className={`${btn.primary} w-full`}>
                                    Record transfer
                                </button>
                            </form>
                        )}
                    </Card>
                )}
                <Card>
                    <Table
                        rows={transfers}
                        empty="No transfers yet"
                        columns={[
                            { key: 'createdAt', label: 'Date', render: (r) => fmtDateTime(r.createdAt) },
                            { key: 'name', label: 'Product', render: (r) => <span className="font-medium">{r.name}</span> },
                            { key: 'qty', label: 'Qty', align: 'end' },
                            { key: 'route', label: 'Route', render: (r) => `${r.from} → ${r.to}` },
                            { key: 'note', label: 'Note', render: (r) => r.note || '—' },
                        ]}
                    />
                </Card>
            </div>
        </Page>
    );
}
