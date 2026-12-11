import { Badge, btn, Card, inputCls, Page, SearchBox, Stats, Table } from '@/components/pos/kit';
import { db } from '@/lib/pos-db';
import { toast, useCan, useMoney, useSettings } from '@/lib/pos-store';
import { cn } from '@/lib/utils';
import { Link } from '@inertiajs/react';
import { Package, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';

export function ProductThumb({ product, className = 'size-10' }) {
    const [failed, setFailed] = useState(false);
    return product.image && !failed ? (
        <img
            src={product.image}
            alt=""
            loading="lazy"
            onError={() => setFailed(true)}
            className={`${className} bg-muted/40 shrink-0 rounded-md object-contain`}
        />
    ) : (
        <span className={`${className} bg-muted text-muted-foreground/60 flex shrink-0 items-center justify-center rounded-md`}>
            <Package className="size-4" />
        </span>
    );
}

export default function Products() {
    const products = db.products.use();
    const categories = db.categories.use();
    const money = useMoney();
    const can = useCan();
    const canEdit = can('products.edit');
    const { lowStockAlert } = useSettings();
    const [q, setQ] = useState('');
    const [cat, setCat] = useState('');
    const [stock, setStock] = useState('');
    const low = (p) => p.stock > 0 && p.stock <= (p.alertQty ?? lowStockAlert);

    const s = q.trim().toLowerCase();
    const rows = products.filter(
        (p) =>
            (!s ||
                [p.name, p.sku, p.barcode].some((v) =>
                    String(v ?? '')
                        .toLowerCase()
                        .includes(s),
                )) &&
            (!cat || String(p.cat) === cat) &&
            (!stock || (stock === 'out' ? p.stock <= 0 : stock === 'low' ? low(p) : p.stock > 0)),
    );
    const catName = (id) => categories.find((c) => c.id === id)?.name ?? '—';
    const del = (p) => {
        if (!confirm(`Delete ${p.name}?`)) return;
        db.products.remove(p.id).then(
            () => toast('Product deleted', 'info'),
            (e) => toast(e.message, 'error'),
        );
    };

    return (
        <Page
            title="Products"
            description={canEdit ? 'Everything you sell. Click a product to edit it.' : 'Everything you sell.'}
            actions={
                can('products.create') && (
                    <Link href="/products/create" className={btn.primary}>
                        <Plus className="size-4" /> Add product
                    </Link>
                )
            }
        >
            <Stats
                items={[
                    { label: 'Products', value: products.length },
                    {
                        label: 'Stock value (cost)',
                        value: money(
                            products.reduce((t, p) => t + Math.max(0, p.stock) * (p.cost ?? 0), 0),
                            { decimals: 2 },
                        ),
                    },
                    { label: 'Low stock', value: products.filter(low).length, tone: 'text-amber-500' },
                    { label: 'Out of stock', value: products.filter((p) => p.stock <= 0).length, tone: 'text-destructive' },
                ]}
            />
            <Card className="mt-5">
                <div className="border-border flex flex-wrap gap-2 border-b p-3">
                    <SearchBox value={q} onChange={setQ} placeholder="Search name, SKU or barcode" className="w-full sm:max-w-xs" />
                    <select className={`${inputCls} w-auto`} value={cat} onChange={(e) => setCat(e.target.value)} aria-label="Category">
                        <option value="">All categories</option>
                        {categories.map((c) => (
                            <option key={c.id} value={String(c.id)}>
                                {c.name}
                            </option>
                        ))}
                    </select>
                    <select className={`${inputCls} w-auto`} value={stock} onChange={(e) => setStock(e.target.value)} aria-label="Stock">
                        <option value="">Any stock</option>
                        <option value="in">In stock</option>
                        <option value="low">Low stock</option>
                        <option value="out">Out of stock</option>
                    </select>
                </div>
                <Table
                    rows={rows}
                    empty="No products found"
                    columns={[
                        {
                            key: 'name',
                            label: 'Product',
                            render: (p) => {
                                const body = (
                                    <>
                                        <ProductThumb product={p} />
                                        <span className="min-w-0">
                                            <span className={cn('block truncate font-medium', canEdit && 'hover:underline')}>{p.name}</span>
                                            <span className="text-muted-foreground block text-xs">{p.sku}</span>
                                        </span>
                                    </>
                                );
                                // Only admins allowed to edit get a link to the edit form.
                                return canEdit ? (
                                    <Link href={`/products/create?id=${p.id}`} className="flex items-center gap-3">
                                        {body}
                                    </Link>
                                ) : (
                                    <div className="flex items-center gap-3">{body}</div>
                                );
                            },
                        },
                        { key: 'cat', label: 'Category', render: (p) => `${catName(p.cat)}${p.sub ? ` · ${p.sub}` : ''}` },
                        {
                            key: 'price',
                            label: 'Price',
                            align: 'end',
                            render: (p) => <span className="font-semibold">{money(p.price, { decimals: 2 })}</span>,
                        },
                        { key: 'cost', label: 'Cost', align: 'end', render: (p) => money(p.cost ?? 0, { decimals: 2 }) },
                        {
                            key: 'stock',
                            label: 'Stock',
                            align: 'end',
                            render: (p) => <Badge tone={p.stock <= 0 ? 'danger' : low(p) ? 'warn' : 'success'}>{`${p.stock} ${p.unit ?? ''}`}</Badge>,
                        },
                        {
                            key: '_a',
                            label: '',
                            align: 'end',
                            render: (p) => (
                                <div className="flex justify-end gap-1">
                                    {can('products.edit') && (
                                        <Link href={`/products/create?id=${p.id}`} className={btn.icon} aria-label="Edit">
                                            <Pencil className="size-4" />
                                        </Link>
                                    )}
                                    {can('products.delete') && (
                                        <button type="button" className={btn.danger} onClick={() => del(p)} aria-label="Delete">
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
