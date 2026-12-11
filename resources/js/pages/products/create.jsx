import { btn, Card, Field, inputCls, Page } from '@/components/pos/kit';
import { db, resizeImage } from '@/lib/pos-db';
import { toast, useCan, useCurrency } from '@/lib/pos-store';
import { cn } from '@/lib/utils';
import { Link, router, usePage } from '@inertiajs/react';
import { ImageUp, Loader2, Package, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

const blank = {
    name: '',
    desc: '',
    sku: '',
    barcode: '',
    cat: '',
    sub: '',
    brand: '',
    unit: 'pcs',
    price: '',
    cost: '',
    stock: 0,
    alertQty: '',
    image: '',
};

/** Add a product, or edit one with ?id=<product id>. */
export default function ProductFormPage() {
    const id = Number(new URLSearchParams(usePage().url.split('?')[1] ?? '').get('id')) || null;
    db.products.use();
    const loaded = db.products.useLoaded();
    // A new product needs nothing from the server to start typing; editing waits for the product.
    if (id && !loaded) {
        return (
            <Page title="Edit product">
                <Card className="text-muted-foreground flex items-center gap-3 p-6 text-sm">
                    <Loader2 className="size-4 animate-spin" /> Loading product…
                </Card>
            </Page>
        );
    }
    const existing = id ? db.products.byId(id) : null;
    return <ProductForm key={existing?.id ?? 'new'} id={id} existing={existing} />;
}

function ProductForm({ id, existing }) {
    const categories = db.categories.use();
    const brands = db.brands.use();
    const units = db.units.use();
    const cur = useCurrency();
    const can = useCan();
    // Price fields show the store currency; saved values stay in USD.
    const [d, setD] = useState(() => {
        if (!existing) return { ...blank, cat: categories[0]?.id ?? '' };
        // Empty database fields come back as null; the inputs need strings.
        const filled = Object.fromEntries(Object.entries(existing).map(([k, v]) => [k, v ?? blank[k] ?? '']));
        return { ...blank, ...filled, price: cur.toDisplay(existing.price), cost: cur.toDisplay(existing.cost), alertQty: existing.alertQty ?? '' };
    });
    // Categories may arrive after the form opens: preselect the first one.
    useEffect(() => {
        if (d.cat === '' && categories.length && !existing) setD((x) => ({ ...x, cat: categories[0].id }));
    }, [categories, d.cat, existing]);
    // Unchanged fields keep their exact stored value (no rounding drift from converting back).
    const toBase = (typed, key) => (existing && Number(typed) === cur.toDisplay(existing[key] ?? 0) ? (existing[key] ?? 0) : cur.toBase(typed));
    const set = (k, v) => setD((x) => ({ ...x, [k]: v }));
    const fileRef = useRef(null);
    const [busy, setBusy] = useState(false);
    const subs = categories.find((c) => String(c.id) === String(d.cat))?.subs ?? [];

    const onImage = async (e) => {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file) return;
        setBusy(true);
        try {
            set('image', await resizeImage(file, 600));
        } catch (err) {
            toast(err.message, 'error');
        } finally {
            setBusy(false);
        }
    };

    const save = async (e) => {
        e.preventDefault();
        if (!can(existing ? 'products.edit' : 'products.create')) return toast("You don't have permission to do this", 'error');
        const price = Number(d.price);
        const cost = d.cost === '' ? 0 : Number(d.cost);
        if (!d.name.trim()) return toast('Product name is required', 'error');
        if (!(price >= 0) || d.price === '') return toast('Enter a valid price', 'error');
        if (!(cost >= 0)) return toast('Enter a valid cost', 'error');
        if (!(Number(d.stock) >= 0)) return toast('Stock cannot be negative', 'error');
        const sku = d.sku.trim() || `SKU-${String(Date.now()).slice(-6)}`;
        const clash = db.products.get().find((p) => p.id !== id && (p.sku === sku || (d.barcode && p.barcode === d.barcode.trim())));
        if (clash) return toast(`SKU or barcode already used by ${clash.name}`, 'error');

        const cat = categories.find((c) => String(c.id) === String(d.cat))?.id ?? null;
        const data = {
            name: d.name.trim(),
            desc: d.desc.trim(),
            sku,
            barcode: d.barcode.trim(),
            cat,
            sub: d.sub,
            brand: d.brand,
            unit: d.unit,
            price: toBase(price, 'price'),
            cost: toBase(cost, 'cost'),
            stock: Number(d.stock),
            alertQty: d.alertQty === '' ? null : Number(d.alertQty),
            image: d.image,
        };
        setBusy(true);
        try {
            if (existing) await db.products.update(id, data);
            else await db.products.add(data);
        } catch (err) {
            return toast(err.message, 'error');
        } finally {
            setBusy(false);
        }
        toast(existing ? 'Product updated' : 'Product added');
        router.visit('/products');
    };

    if (id && !existing) {
        return (
            <Page title="Product not found">
                <Link href="/products" className={btn.outline}>
                    Back to products
                </Link>
            </Page>
        );
    }

    return (
        <Page title={existing ? `Edit ${existing.name}` : 'Add product'}>
            <form onSubmit={save} className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
                <Card className="grid gap-4 p-5 sm:grid-cols-2">
                    <Field label="Name *" className="sm:col-span-2">
                        <input className={inputCls} maxLength={120} value={d.name} onChange={(e) => set('name', e.target.value)} autoFocus />
                    </Field>
                    <Field label="Short description" className="sm:col-span-2">
                        <input
                            className={inputCls}
                            maxLength={120}
                            placeholder="e.g. 1 litre · full cream"
                            value={d.desc}
                            onChange={(e) => set('desc', e.target.value)}
                        />
                    </Field>
                    <Field label="SKU" hint="Leave empty to create one">
                        <input className={inputCls} maxLength={40} value={d.sku} onChange={(e) => set('sku', e.target.value)} />
                    </Field>
                    <Field label="Barcode" hint="Scan or type the barcode number">
                        <input className={inputCls} maxLength={40} value={d.barcode} onChange={(e) => set('barcode', e.target.value)} />
                    </Field>
                    <Field label="Category">
                        <select className={inputCls} value={String(d.cat)} onChange={(e) => setD((x) => ({ ...x, cat: e.target.value, sub: '' }))}>
                            {categories.map((c) => (
                                <option key={c.id} value={String(c.id)}>
                                    {c.name}
                                </option>
                            ))}
                        </select>
                    </Field>
                    <Field label="Sub-category">
                        <select className={inputCls} value={d.sub} onChange={(e) => set('sub', e.target.value)}>
                            <option value="">—</option>
                            {subs.map((s) => (
                                <option key={s}>{s}</option>
                            ))}
                        </select>
                    </Field>
                    <Field label="Brand">
                        <select className={inputCls} value={d.brand} onChange={(e) => set('brand', e.target.value)}>
                            <option value="">—</option>
                            {brands.map((b) => (
                                <option key={b.id}>{b.name}</option>
                            ))}
                        </select>
                    </Field>
                    <Field label="Unit">
                        <select className={inputCls} value={d.unit} onChange={(e) => set('unit', e.target.value)}>
                            {units.map((u) => (
                                <option key={u.id} value={u.short}>
                                    {u.name} ({u.short})
                                </option>
                            ))}
                        </select>
                    </Field>
                    <Field label={`Selling price (${cur.code}) *`}>
                        <input
                            type="number"
                            min={0}
                            step="0.01"
                            className={inputCls}
                            value={d.price}
                            onChange={(e) => set('price', e.target.value)}
                        />
                    </Field>
                    <Field label={`Cost price (${cur.code})`} hint="Used for profit reports">
                        <input type="number" min={0} step="0.01" className={inputCls} value={d.cost} onChange={(e) => set('cost', e.target.value)} />
                    </Field>
                    <Field label={existing ? 'Stock' : 'Opening stock'} hint={existing ? 'Prefer Stock → Adjustments to keep a history' : ''}>
                        <input type="number" min={0} className={inputCls} value={d.stock} onChange={(e) => set('stock', e.target.value)} />
                    </Field>
                    <Field label="Low stock alert at" hint="Empty = use the setting">
                        <input type="number" min={0} className={inputCls} value={d.alertQty} onChange={(e) => set('alertQty', e.target.value)} />
                    </Field>
                </Card>

                <div className="space-y-5">
                    <Card className="p-5">
                        <p className="text-sm font-medium">Product image</p>
                        <div className="bg-muted mt-3 flex aspect-square items-center justify-center overflow-hidden rounded-lg">
                            {d.image ? (
                                <img src={d.image} alt="" className="size-full object-cover" />
                            ) : (
                                <Package className="text-muted-foreground/50 size-12" />
                            )}
                        </div>
                        <input
                            ref={fileRef}
                            type="file"
                            accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml"
                            className="hidden"
                            onChange={onImage}
                        />
                        <div className="mt-3 flex gap-2">
                            <button type="button" className={cn(btn.outline, 'flex-1')} disabled={busy} onClick={() => fileRef.current?.click()}>
                                <ImageUp className="size-4" /> {busy ? 'Processing…' : d.image ? 'Change' : 'Upload'}
                            </button>
                            {d.image && (
                                <button type="button" className={btn.outline} onClick={() => set('image', '')} aria-label="Remove image">
                                    <Trash2 className="size-4" />
                                </button>
                            )}
                        </div>
                        <p className="text-muted-foreground mt-2 text-xs">Any size up to 10 MB. Resized automatically so the POS stays fast.</p>
                    </Card>
                    <div className="flex gap-2">
                        <Link href="/products" className={cn(btn.outline, 'flex-1')}>
                            Cancel
                        </Link>
                        <button type="submit" className={cn(btn.primary, 'flex-1')} disabled={busy}>
                            {existing ? 'Save changes' : 'Add product'}
                        </button>
                    </div>
                </div>
            </form>
        </Page>
    );
}
