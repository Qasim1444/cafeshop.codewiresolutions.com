import { Badge, btn, Card, inputCls, Page, SearchBox, Stats, Table } from '@/components/pos/kit';
import { db } from '@/lib/pos-db';
import { useCan, useMoney, useSettings } from '@/lib/pos-store';
import { ProductThumb } from '@/pages/products/index';
import { Link } from '@inertiajs/react';
import { useState } from 'react';

export default function StockOverview() {
    const products = db.products.use();
    const can = useCan();
    const money = useMoney();
    const { lowStockAlert } = useSettings();
    const [q, setQ] = useState('');
    const [f, setF] = useState('');
    const limit = (p) => p.alertQty ?? lowStockAlert;
    const s = q.trim().toLowerCase();
    const rows = products
        .filter(
            (p) =>
                (!s || p.name.toLowerCase().includes(s) || p.sku.toLowerCase().includes(s)) &&
                (!f || (f === 'out' ? p.stock <= 0 : p.stock > 0 && p.stock <= limit(p))),
        )
        .sort((a, b) => a.stock - b.stock);
    const m = (v) => money(v, { decimals: 2 });

    return (
        <Page
            title="Stock Overview"
            description="Quantities on hand, lowest first."
            actions={
                can('stock_adjustments.create') && (
                    <Link href="/stock/adjustments" className={btn.outline}>
                        Adjust stock
                    </Link>
                )
            }
        >
            <Stats
                items={[
                    { label: 'Units in stock', value: products.reduce((t, p) => t + Math.max(0, p.stock), 0) },
                    { label: 'Value at cost', value: m(products.reduce((t, p) => t + Math.max(0, p.stock) * (p.cost ?? 0), 0)) },
                    { label: 'Value at price', value: m(products.reduce((t, p) => t + Math.max(0, p.stock) * p.price, 0)) },
                    { label: 'Need reorder', value: products.filter((p) => p.stock <= limit(p)).length, tone: 'text-amber-500' },
                ]}
            />
            <Card className="mt-5">
                <div className="border-border flex flex-wrap gap-2 border-b p-3">
                    <SearchBox value={q} onChange={setQ} className="w-full sm:max-w-xs" />
                    <select className={`${inputCls} w-auto`} value={f} onChange={(e) => setF(e.target.value)} aria-label="Filter">
                        <option value="">All products</option>
                        <option value="low">Low stock</option>
                        <option value="out">Out of stock</option>
                    </select>
                </div>
                <Table
                    rows={rows}
                    empty="No products match"
                    columns={[
                        {
                            key: 'name',
                            label: 'Product',
                            render: (p) => (
                                <span className="flex items-center gap-3">
                                    <ProductThumb product={p} className="size-9" />
                                    <span>
                                        <span className="block font-medium">{p.name}</span>
                                        <span className="text-muted-foreground text-xs">{p.sku}</span>
                                    </span>
                                </span>
                            ),
                        },
                        {
                            key: 'stock',
                            label: 'On hand',
                            align: 'end',
                            render: (p) => (
                                <Badge
                                    tone={p.stock <= 0 ? 'danger' : p.stock <= limit(p) ? 'warn' : 'success'}
                                >{`${p.stock} ${p.unit ?? ''}`}</Badge>
                            ),
                        },
                        { key: 'limit', label: 'Alert at', align: 'end', render: limit },
                        { key: 'value', label: 'Value (cost)', align: 'end', render: (p) => m(Math.max(0, p.stock) * (p.cost ?? 0)) },
                    ]}
                />
            </Card>
        </Page>
    );
}
