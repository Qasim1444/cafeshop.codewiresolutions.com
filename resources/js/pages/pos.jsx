import { Badge, btn, Modal, ReceiptFrame } from '@/components/pos/kit';
import { SaleActions, statusTone } from '@/components/pos/sale-actions';
import AppLayout from '@/layouts/app-layout';
import { correctSale, counted, dayKey, db, holdOrder, recordSale, useHeldOrders } from '@/lib/pos-db';
import { cart, cartTotals, roleLabels, toast, useCan, useCart, useMoney, useRole, useSettings } from '@/lib/pos-store';
import { printReceipt } from '@/lib/receipt';
import { cn } from '@/lib/utils';
import { Head, usePage } from '@inertiajs/react';
import * as Menu from '@radix-ui/react-dropdown-menu';
import { CalendarCheck, Minus, Package, PackageX, Pause, Pencil, Plus, Printer, Search, ShoppingCart, Trash2, UserRound, X } from 'lucide-react';
import { useMemo, useState } from 'react';

const pill = 'h-9 shrink-0 rounded-full border px-4 text-sm font-medium transition';
const pillOn = 'border-primary bg-primary text-primary-foreground';
const pillOff = 'border-border text-foreground/80 hover:bg-accent';
const inputCls =
    'h-10 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/25';

export default function PosTerminal() {
    const settings = useSettings();
    const money = useMoney();
    const { items, ref, discount, editing } = useCart();
    const [cat, setCat] = useState('all');
    const [sub, setSub] = useState(null);
    const [query, setQuery] = useState('');
    const [sheetOpen, setSheetOpen] = useState(false);
    const [lastOrder, setLastOrder] = useState(null);
    const products = db.products.use();
    const categories = db.categories.use();
    const productById = useMemo(() => Object.fromEntries(products.map((p) => [p.id, p])), [products]);

    const qtyById = useMemo(() => Object.fromEntries(items.map((i) => [i.id, i.qty])), [items]);
    // While correcting a sale: lines already on it keep their sold price, and what it already took
    // from stock counts as available; totals use the sale's own rates (the server does the same).
    const lines = items
        .filter((i) => productById[i.id])
        .map((i) => {
            const p = productById[i.id];
            return { ...p, qty: i.qty, price: editing?.prices[i.id] ?? p.price, stock: p.stock + (editing?.sold[i.id] ?? 0) };
        });
    const totals = cartTotals(lines, discount, editing ? { ...settings, ...editing.rates } : settings);

    const q = query.trim().toLowerCase();
    const visible = products.filter((p) =>
        q
            ? p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q) || p.desc.toLowerCase().includes(q)
            : cat === 'all' || (String(p.cat) === String(cat) && (!sub || p.sub === sub)),
    );
    const active = categories.find((c) => String(c.id) === String(cat));

    const add = (p) => {
        const inCart = qtyById[p.id] ?? 0;
        const stock = p.stock + (editing?.sold[p.id] ?? 0);
        if (!settings.allowNegativeStock && inCart + 1 > stock) {
            return toast(stock === 0 ? `${p.name} is out of stock` : `Only ${stock} ${p.name} in stock`, 'error');
        }
        cart.add(p.id);
    };

    return (
        <AppLayout>
            <Head title="POS Terminal" />
            <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px] xl:grid-cols-[minmax(0,1fr)_340px]">
                {/* Products */}
                <section className="min-w-0 pb-24 lg:pb-0">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                        <div>
                            <h1 className="text-2xl font-bold tracking-tight">POS Terminal</h1>
                            <p className="text-muted-foreground mt-1 text-sm">
                                Order #{ref} · {totals.count} {totals.count === 1 ? 'item' : 'items'} in cart
                            </p>
                        </div>
                        <div className="flex gap-2">
                            <TodaySales />
                            {settings.holdOrders && <HeldOrders />}
                            <button
                                type="button"
                                onClick={() => items.length && confirmClear(settings) && cart.clear()}
                                disabled={!items.length}
                                className="border-border hover:bg-accent h-10 rounded-lg border px-4 text-sm font-medium transition disabled:opacity-50"
                            >
                                New sale
                            </button>
                        </div>
                    </div>

                    <div className="relative mt-5">
                        <Search className="text-muted-foreground pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2" />
                        <input
                            type="search"
                            value={query}
                            onChange={(e) => setQuery(e.target.value)}
                            placeholder="Search products by name or SKU"
                            className={cn(inputCls, 'h-11 ps-10')}
                        />
                    </div>

                    {!q && (
                        <>
                            <div className="pos-scroll -mx-1 mt-4 flex gap-2 overflow-x-auto px-1 pb-1">
                                <button
                                    type="button"
                                    onClick={() => {
                                        setCat('all');
                                        setSub(null);
                                    }}
                                    className={cn(pill, cat === 'all' ? pillOn : pillOff)}
                                >
                                    All
                                </button>
                                {categories.map((c) => (
                                    <button
                                        key={c.id}
                                        type="button"
                                        onClick={() => {
                                            setCat(c.id);
                                            setSub(null);
                                        }}
                                        className={cn(pill, cat === c.id ? pillOn : pillOff)}
                                    >
                                        {c.name}
                                    </button>
                                ))}
                            </div>
                            {active && (
                                <div className="mt-3 flex flex-wrap gap-2">
                                    {[null, ...active.subs].map((s) => (
                                        <button
                                            key={s ?? 'all'}
                                            type="button"
                                            onClick={() => setSub(s)}
                                            className={cn(
                                                'h-8 rounded-md border px-3 text-xs font-medium transition',
                                                sub === s
                                                    ? 'border-primary text-primary bg-primary/10'
                                                    : 'border-border text-muted-foreground hover:text-foreground',
                                            )}
                                        >
                                            {s ?? `All ${active.name.toLowerCase()}`}
                                        </button>
                                    ))}
                                </div>
                            )}
                        </>
                    )}

                    <div className="@container mt-5">
                        {visible.length ? (
                            <div className="grid grid-cols-2 gap-3 @md:grid-cols-3 @lg:grid-cols-4 @xl:grid-cols-5 @2xl:grid-cols-6">
                                {visible.map((p) => (
                                    <ProductCard
                                        key={p.id}
                                        product={p}
                                        qty={qtyById[p.id]}
                                        onAdd={() => add(p)}
                                        onMinus={() => cart.setQty(p.id, (qtyById[p.id] ?? 0) - 1)}
                                        onCancel={() => cart.remove(p.id)}
                                        lowAt={settings.lowStockAlert}
                                        blockEmpty={!settings.allowNegativeStock}
                                        showImage={settings.posShowImages}
                                    />
                                ))}
                            </div>
                        ) : (
                            <div className="border-border text-muted-foreground rounded-xl border border-dashed py-16 text-center text-sm">
                                No products match “{query}”.
                            </div>
                        )}
                    </div>
                </section>

                {/* Cart: side panel on desktop */}
                <aside className="hidden lg:block">
                    <div className="border-border bg-card sticky top-20 flex h-[calc(100dvh-6.5rem)] flex-col rounded-xl border">
                        <CartPanel lines={lines} totals={totals} onSold={setLastOrder} />
                    </div>
                </aside>
            </div>

            {/* Cart: bottom bar + sheet on mobile/tablet */}
            <button
                type="button"
                onClick={() => setSheetOpen(true)}
                className="bg-primary text-primary-foreground fixed inset-x-4 bottom-4 z-30 flex h-14 items-center justify-between rounded-xl px-5 font-semibold shadow-lg lg:hidden"
            >
                <span className="flex items-center gap-2">
                    <ShoppingCart className="size-5" /> {totals.count} {totals.count === 1 ? 'item' : 'items'}
                </span>
                <span>{money(totals.total, { decimals: 2 })}</span>
            </button>
            {sheetOpen && (
                <div className="fixed inset-0 z-50 lg:hidden">
                    <div className="absolute inset-0 bg-black/60" onClick={() => setSheetOpen(false)} />
                    <div className="bg-card border-border absolute inset-x-0 bottom-0 flex max-h-[88dvh] flex-col rounded-t-2xl border-t">
                        <button
                            type="button"
                            onClick={() => setSheetOpen(false)}
                            className="text-muted-foreground absolute end-3 top-3 p-2"
                            aria-label="Close cart"
                        >
                            <X className="size-5" />
                        </button>
                        <CartPanel lines={lines} totals={totals} onSold={setLastOrder} onDone={() => setSheetOpen(false)} />
                    </div>
                </div>
            )}
            <Modal
                open={!!lastOrder}
                onOpenChange={(o) => !o && setLastOrder(null)}
                title={lastOrder ? `Sale #${lastOrder.invoiceNo} completed` : ''}
            >
                {lastOrder && (
                    <>
                        <ReceiptFrame order={lastOrder} settings={settings} />
                        <div className="mt-4 grid grid-cols-2 gap-2">
                            <button type="button" className={btn.outline} onClick={() => printReceipt(lastOrder, settings)}>
                                <Printer className="size-4" /> Print receipt
                            </button>
                            <button type="button" className={btn.primary} onClick={() => setLastOrder(null)}>
                                New sale
                            </button>
                        </div>
                    </>
                )}
            </Modal>
        </AppLayout>
    );
}

const confirmClear = (settings) => !settings.posConfirmClear || window.confirm('Clear this sale? All items will be removed.');

function ProductImage({ product: p }) {
    const [failed, setFailed] = useState(false);
    if (!p.image || failed) {
        return (
            <div className="bg-muted text-muted-foreground/60 flex size-full items-center justify-center">
                <Package className="size-8" />
            </div>
        );
    }
    return <img src={p.image} alt={p.name} loading="lazy" onError={() => setFailed(true)} className="size-full object-cover object-center" />;
}

function ProductCard({ product: p, qty = 0, onAdd, onMinus, onCancel, lowAt, blockEmpty, showImage }) {
    const money = useMoney();
    const out = p.stock <= 0;
    const disabled = out && blockEmpty;
    const badge = out ? (
        <span className="bg-destructive inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-semibold text-white">
            <PackageX className="size-3" /> Out of stock
        </span>
    ) : p.stock <= lowAt ? (
        <span className="inline-block rounded-md bg-amber-500 px-1.5 py-0.5 text-[10px] font-semibold text-white">{p.stock} left</span>
    ) : null;
    const ctrl = 'border-border flex size-7 shrink-0 @[11rem]:size-8 items-center justify-center rounded-lg border transition';
    return (
        <div
            className={cn(
                'group border-border/60 bg-card @container relative flex flex-col overflow-hidden rounded-2xl border shadow-sm transition duration-200',
                !disabled && 'hover:border-primary/40 hover:-translate-y-0.5 hover:shadow-lg',
                qty > 0 && 'border-primary ring-primary/30 ring-2',
                disabled && 'opacity-60',
            )}
        >
            {showImage ? (
                <div className="bg-muted/40 relative aspect-square overflow-hidden">
                    <ProductImage product={p} />
                    {badge && <div className="absolute start-2 top-2">{badge}</div>}
                    {qty > 0 && (
                        <span className="bg-primary text-primary-foreground absolute end-2 top-2 flex size-6 items-center justify-center rounded-full text-xs font-bold shadow">
                            {qty}
                        </span>
                    )}
                </div>
            ) : (
                badge && <div className="px-3 pt-3">{badge}</div>
            )}
            <div className="flex flex-1 flex-col gap-0.5 p-2 @[11rem]:p-3">
                <p className="truncate text-sm leading-tight font-semibold">{p.name}</p>
                <p className="text-muted-foreground truncate text-xs">{p.desc}</p>
                <p className="text-gold mt-1.5 text-base leading-none font-bold tracking-tight @[11rem]:text-lg">{money(p.price, { decimals: 2 })}</p>
                <div className="mt-auto pt-2 @[11rem]:pt-3">
                    {qty > 0 ? (
                        <div className="flex items-center gap-1 @[11rem]:gap-1.5">
                            <button type="button" onClick={onMinus} aria-label={`Remove one ${p.name}`} className={cn(ctrl, 'hover:bg-accent')}>
                                <Minus className="size-3.5" />
                            </button>
                            <span className="min-w-0 flex-1 text-center text-sm font-bold">{qty}</span>
                            <button type="button" onClick={onAdd} aria-label={`Add one ${p.name}`} className={cn(ctrl, 'hover:bg-accent')}>
                                <Plus className="size-3.5" />
                            </button>
                            <button
                                type="button"
                                onClick={onCancel}
                                aria-label={`Cancel ${p.name}`}
                                className={cn(ctrl, 'text-muted-foreground hover:border-destructive hover:text-destructive hidden @[8.5rem]:flex')}
                            >
                                <X className="size-3.5" />
                            </button>
                        </div>
                    ) : (
                        <button
                            type="button"
                            onClick={onAdd}
                            disabled={disabled}
                            className="bg-primary text-primary-foreground hover:bg-primary/90 flex h-9 w-full items-center justify-center gap-1.5 rounded-xl text-sm font-semibold shadow-sm transition active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-60"
                        >
                            <Plus className="size-4" /> Add
                        </button>
                    )}
                </div>
            </div>
        </div>
    );
}

function CartPanel({ lines, totals, onDone, onSold }) {
    const settings = useSettings();
    const money = useMoney();
    const role = useRole();
    const user = usePage().props.auth?.user?.name ?? roleLabels[role];
    const { ref, uid, discount, customer, payment, editing } = useCart();
    const [busy, setBusy] = useState(false);
    const [reason, setReason] = useState('');
    const rates = editing ? { ...settings, ...editing.rates } : settings;
    const diff = editing ? Math.round((totals.total - editing.total) * 100) / 100 : 0;
    const method = payment ?? settings.defaultPayment;
    const can = useCan();
    const canDiscount = settings.allowDiscounts && can('pos.discount') && !editing; // a correction keeps the sale's discount

    const needsCustomer = settings.requireCustomer && !customer.trim();

    const hold = async () => {
        setBusy(true);
        try {
            await holdOrder({ ref, items: lines.map((l) => ({ id: l.id, qty: l.qty })), discount, customer, payment, total: totals.total });
            cart.clear();
            toast(`Order #${ref} put on hold`, 'info');
            onDone?.();
        } catch (e) {
            toast(e.message, 'error');
        } finally {
            setBusy(false);
        }
    };
    const charge = () => {
        if (needsCustomer) return toast('Enter the buyer name first', 'error');
        if (discount > 0 && !canDiscount) return toast("You don't have permission to give a discount", 'error');
        // The server prices the sale from the database, reduces stock and saves it; then the receipt is shown and printed.
        const finish = async () => {
            setBusy(true);
            try {
                const order = await recordSale({ uid, ref, lines, discountPct: discount, payment: method, customer: customer.trim(), settings });
                toast(`Sale #${order.invoiceNo} completed · ${money(order.total, { decimals: 2 })}`);
                cart.clear();
                onDone?.();
                onSold?.(order);
                if (settings.autoPrint) printReceipt(order, settings);
            } catch (e) {
                toast(e.message, 'error'); // cart is kept, so the cashier can fix it and charge again
            } finally {
                setBusy(false);
            }
        };
        finish();
    };

    // Save a correction of a completed sale (stock moves by the difference only; checked on the server).
    const saveEdit = async () => {
        if (!lines.length) return toast('A sale needs at least one item. Void the sale instead.', 'error');
        if (needsCustomer) return toast('Enter the buyer name first', 'error');
        if (!reason.trim()) return toast('Write why the sale is being changed', 'error');
        setBusy(true);
        try {
            const res = await correctSale(
                { id: editing.id },
                { lines: lines.map((l) => ({ productId: l.id, qty: l.qty })), payment: method, customer: customer.trim(), reason: reason.trim() },
            );
            const m = (v) => money(v, { decimals: 2 });
            toast(
                res.difference > 0
                    ? `Sale #${editing.invoiceNo} saved · collect ${m(res.difference)} more`
                    : res.difference < 0
                      ? `Sale #${editing.invoiceNo} saved · give back ${m(-res.difference)}`
                      : `Sale #${editing.invoiceNo} saved`,
            );
            cart.clear();
            setReason('');
            onDone?.();
            onSold?.(res.row);
        } catch (e) {
            toast(e.message, 'error');
        } finally {
            setBusy(false);
        }
    };
    const cancelEdit = () => {
        cart.clear();
        setReason('');
        toast('Edit cancelled · the sale was not changed', 'info');
    };

    return (
        <>
            {editing && (
                <div className="flex items-center justify-between gap-3 bg-amber-500/15 px-5 py-2.5 text-sm">
                    <span className="flex items-center gap-2 font-semibold text-amber-700 dark:text-amber-400">
                        <Pencil className="size-4" /> Editing sale #{editing.invoiceNo}
                    </span>
                    <button type="button" onClick={cancelEdit} className="text-xs font-semibold hover:underline">
                        Cancel edit
                    </button>
                </div>
            )}
            <div className="border-border flex items-center justify-between gap-3 border-b px-5 py-4">
                <div>
                    <h2 className="font-semibold">{editing ? 'Change the sale' : 'Current order'}</h2>
                    <p className="text-muted-foreground text-xs">
                        #{editing ? editing.invoiceNo : ref} · {user}
                    </p>
                </div>
                {lines.length > 0 && !editing && (
                    <button
                        type="button"
                        onClick={() => confirmClear(settings) && cart.clear()}
                        className="text-muted-foreground hover:text-destructive me-8 text-xs font-medium lg:me-0"
                    >
                        Clear
                    </button>
                )}
            </div>

            <div className="pos-scroll min-h-0 flex-1 overflow-y-auto px-5">
                {lines.length ? (
                    <ul className="divide-border divide-y">
                        {lines.map((l) => (
                            <li key={l.id} className="flex items-start gap-3 py-3.5">
                                <span className="bg-muted text-gold flex size-9 shrink-0 items-center justify-center rounded-lg text-sm font-bold">
                                    {l.qty}
                                </span>
                                <div className="min-w-0 flex-1">
                                    <div className="flex justify-between gap-2">
                                        <p className="truncate text-sm font-medium">{l.name}</p>
                                        <p className="text-sm font-semibold">{money(l.price * l.qty, { decimals: 2 })}</p>
                                    </div>
                                    <div className="mt-1.5 flex items-center justify-between gap-2">
                                        <p className="text-muted-foreground truncate text-xs">{money(l.price, { decimals: 2 })} each</p>
                                        <div className="flex items-center gap-1">
                                            <QtyBtn label="Decrease" onClick={() => cart.setQty(l.id, l.qty - 1)}>
                                                <Minus className="size-3.5" />
                                            </QtyBtn>
                                            <QtyBtn
                                                label="Increase"
                                                onClick={() =>
                                                    !settings.allowNegativeStock && l.qty + 1 > l.stock
                                                        ? toast(`Only ${l.stock} in stock`, 'error')
                                                        : cart.setQty(l.id, l.qty + 1)
                                                }
                                            >
                                                <Plus className="size-3.5" />
                                            </QtyBtn>
                                            <QtyBtn label="Remove" onClick={() => cart.remove(l.id)} danger>
                                                <Trash2 className="size-3.5" />
                                            </QtyBtn>
                                        </div>
                                    </div>
                                </div>
                            </li>
                        ))}
                    </ul>
                ) : (
                    <div className="text-muted-foreground flex h-full min-h-40 flex-col items-center justify-center gap-2 text-center text-sm">
                        <ShoppingCart className="size-8 opacity-40" />
                        Tap a product to add it to the order
                    </div>
                )}
            </div>

            <div className="border-border space-y-3 border-t px-5 py-4">
                <div className={cn('grid gap-2', canDiscount && 'grid-cols-[1fr_96px]')}>
                    <div className="relative">
                        <UserRound className="text-muted-foreground pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2" />
                        <input
                            className={cn(inputCls, 'ps-9', needsCustomer && lines.length && 'border-amber-500')}
                            aria-label="Buyer name"
                            maxLength={120}
                            placeholder={settings.requireCustomer ? 'Buyer name (required)' : 'Buyer name (optional)'}
                            value={customer}
                            onChange={(e) => cart.patch({ customer: e.target.value })}
                        />
                    </div>
                    {canDiscount && (
                        <div className="relative">
                            <input
                                type="number"
                                min={0}
                                max={settings.maxDiscount}
                                aria-label="Discount percent"
                                className={cn(inputCls, 'pe-7')}
                                value={discount || ''}
                                placeholder="0"
                                onChange={(e) => cart.patch({ discount: Math.min(settings.maxDiscount, Math.max(0, Number(e.target.value) || 0)) })}
                            />
                            <span className="text-muted-foreground pointer-events-none absolute end-3 top-1/2 -translate-y-1/2 text-sm">%</span>
                        </div>
                    )}
                </div>
                <div className="grid grid-cols-3 gap-2">
                    {['cash', 'card', 'wallet'].map((m) => (
                        <button
                            key={m}
                            type="button"
                            onClick={() => cart.patch({ payment: m })}
                            className={cn('h-9 rounded-lg border text-sm font-medium capitalize transition', method === m ? pillOn : pillOff)}
                        >
                            {m}
                        </button>
                    ))}
                </div>

                <dl className="space-y-1.5 text-sm">
                    <Row label="Subtotal" value={money(totals.subtotal, { decimals: 2 })} />
                    {totals.discount > 0 && <Row label={`Discount ${discount}%`} value={`− ${money(totals.discount, { decimals: 2 })}`} />}
                    {rates.serviceCharge > 0 && <Row label={`Service ${rates.serviceCharge}%`} value={money(totals.service, { decimals: 2 })} />}
                    <Row label={`Tax ${rates.taxRate}%${rates.taxInclusive ? ' (incl.)' : ''}`} value={money(totals.tax, { decimals: 2 })} />
                </dl>
                <div className="border-border flex items-end justify-between border-t pt-3">
                    <span className="text-muted-foreground text-xs font-medium tracking-wider uppercase">Total</span>
                    <span className="text-3xl font-bold tracking-tight">{money(totals.total, { decimals: 2 })}</span>
                </div>
                {editing && (
                    <div className="space-y-2">
                        <div className="flex justify-between text-sm">
                            <span className="text-muted-foreground">Was {money(editing.total, { decimals: 2 })}</span>
                            {diff !== 0 && (
                                <span className={cn('font-semibold', diff < 0 ? 'text-destructive' : 'text-success')}>
                                    {diff < 0 ? 'Give back' : 'Collect'} {money(Math.abs(diff), { decimals: 2 })}
                                </span>
                            )}
                        </div>
                        <input
                            className={inputCls}
                            maxLength={300}
                            aria-label="Reason for the change"
                            placeholder="Reason (required), e.g. wrong item scanned"
                            value={reason}
                            onChange={(e) => setReason(e.target.value)}
                        />
                    </div>
                )}
                <div className="flex gap-2">
                    {settings.holdOrders && !editing && (
                        <button
                            type="button"
                            onClick={hold}
                            disabled={!lines.length || busy}
                            className="border-border hover:bg-accent flex h-12 items-center justify-center gap-2 rounded-xl border px-5 text-sm font-semibold transition disabled:opacity-50"
                        >
                            <Pause className="size-4" /> Hold
                        </button>
                    )}
                    <button
                        type="button"
                        onClick={editing ? saveEdit : charge}
                        disabled={(!lines.length && !editing) || busy}
                        className="bg-primary text-primary-foreground hover:bg-primary/90 h-12 flex-1 rounded-xl text-base font-semibold transition disabled:opacity-50"
                    >
                        {editing ? 'Save changes' : 'Charge'} {money(totals.total, { decimals: 2 })}
                    </button>
                </div>
            </div>
        </>
    );
}

/** Today's sales from this shop, with receipt, print, correct, void and refund (each per permission). */
function TodaySales() {
    const can = useCan();
    const [open, setOpen] = useState(false);
    if (!can('pos.today')) return null;
    return (
        <>
            <button
                type="button"
                onClick={() => setOpen(true)}
                className="border-border hover:bg-accent flex h-10 items-center gap-2 rounded-lg border px-4 text-sm font-medium transition"
            >
                <CalendarCheck className="size-4" /> Today's sales
            </button>
            {/* The order list is loaded only when opened, so the POS screen itself stays fast. */}
            {open && <TodaySalesList onClose={() => setOpen(false)} />}
        </>
    );
}

function TodaySalesList({ onClose }) {
    const money = useMoney();
    const { items } = useCart();
    // Edit = load the sale into the cart (the cart then saves the correction instead of charging).
    const editInCart = (order) => {
        if (items.length) return toast('Finish, hold or clear the current sale first', 'error');
        cart.edit(order);
        onClose();
        toast(`Sale #${order.invoiceNo} is in the cart: change it, then press Save changes`, 'info');
    };
    const [q, setQ] = useState('');
    const orders = db.orders.use();
    const loaded = db.orders.useLoaded();

    const today = dayKey(new Date().toISOString());
    const todays = orders.filter((o) => dayKey(o.createdAt) === today);
    const s = q.trim().toLowerCase();
    const shown = s ? todays.filter((o) => o.invoiceNo.includes(s) || (o.customer ?? '').toLowerCase().includes(s)) : todays;
    const total = todays.filter(counted).reduce((t, o) => t + o.total, 0);
    const m = (v) => money(v, { decimals: 2 });

    return (
        <Modal open onOpenChange={(o) => !o && onClose()} title={`Today's sales · ${todays.filter(counted).length} · ${m(total)}`} wide>
            <input
                className="border-input bg-background mb-3 h-10 w-full rounded-lg border px-3 text-sm outline-none"
                placeholder="Search invoice or customer"
                value={q}
                onChange={(e) => setQ(e.target.value)}
            />
            <ul className="divide-border max-h-[60vh] divide-y overflow-y-auto rounded-lg border">
                {shown.length ? (
                    shown.map((o) => (
                        <li key={o.id} className="flex items-center gap-3 px-3 py-2 text-sm">
                            <span className="min-w-0 flex-1">
                                <span className="block font-medium">
                                    #{o.invoiceNo} · {new Date(o.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                    {o.customer ? ` · ${o.customer}` : ''}
                                </span>
                                <span className="text-muted-foreground block truncate text-xs">
                                    {o.items.map((i) => `${i.qty} × ${i.name}`).join(', ')} · <span className="capitalize">{o.payment}</span>
                                    {o.editedAt ? ' · edited' : ''}
                                </span>
                            </span>
                            {o.status !== 'completed' && <Badge tone={statusTone[o.status]}>{o.status}</Badge>}
                            <span className={cn('w-20 text-right font-semibold', o.status === 'void' && 'text-muted-foreground line-through')}>
                                {m(o.total)}
                            </span>
                            <SaleActions order={o} onEdit={editInCart} />
                        </li>
                    ))
                ) : (
                    <li className="text-muted-foreground px-3 py-8 text-center">
                        {!loaded ? 'Loading…' : s ? 'No sale matches' : 'No sales yet today'}
                    </li>
                )}
            </ul>
        </Modal>
    );
}

function HeldOrders() {
    const held = useHeldOrders();
    const money = useMoney();
    const { items } = useCart();
    const resume = (order) => {
        if (items.length) return toast('Finish or hold the current sale first', 'error');
        cart.load(order);
        db.held.remove(order.id).catch(() => {});
        toast(`Order #${order.ref} resumed`, 'info');
    };
    return (
        <Menu.Root modal={false}>
            <Menu.Trigger className="border-border hover:bg-accent data-[state=open]:bg-accent flex h-10 items-center gap-2 rounded-lg border px-4 text-sm font-medium transition">
                <Pause className="size-4" /> Held
                {held.length > 0 && <span className="bg-primary text-primary-foreground rounded-full px-1.5 text-xs font-bold">{held.length}</span>}
            </Menu.Trigger>
            <Menu.Portal>
                <Menu.Content
                    align="end"
                    sideOffset={8}
                    className="border-border bg-popover text-popover-foreground z-50 w-72 rounded-xl border p-1.5 shadow-lg"
                >
                    {held.length ? (
                        held.map((o) => (
                            <Menu.Item
                                key={o.ref}
                                onSelect={() => resume(o)}
                                className="data-[highlighted]:bg-accent flex cursor-pointer items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-sm outline-none"
                            >
                                <span className="min-w-0">
                                    <span className="block font-medium">
                                        #{o.ref}
                                        {o.customer ? ` · ${o.customer}` : ''}
                                    </span>
                                    <span className="text-muted-foreground block text-xs">
                                        {o.items.reduce((n, i) => n + i.qty, 0)} items ·{' '}
                                        {new Date(o.heldAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                    </span>
                                </span>
                                <span className="font-semibold">{money(o.total, { decimals: 2 })}</span>
                            </Menu.Item>
                        ))
                    ) : (
                        <p className="text-muted-foreground px-3 py-6 text-center text-sm">No orders on hold</p>
                    )}
                </Menu.Content>
            </Menu.Portal>
        </Menu.Root>
    );
}

function QtyBtn({ label, onClick, danger, children }) {
    return (
        <button
            type="button"
            aria-label={label}
            onClick={onClick}
            className={cn(
                'border-border flex size-7 items-center justify-center rounded-md border transition',
                danger ? 'text-muted-foreground hover:border-destructive hover:text-destructive' : 'hover:bg-accent',
            )}
        >
            {children}
        </button>
    );
}
function Row({ label, value }) {
    return (
        <div className="flex justify-between gap-3">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="font-medium">{value}</dd>
        </div>
    );
}
