import { btn, Field, inputCls, Modal, ReceiptFrame } from '@/components/pos/kit';
import { correctSale, db, recordReturn, voidSale } from '@/lib/pos-db';
import { cartTotals, toast, useCan, useMoney, useSettings } from '@/lib/pos-store';
import { printReceipt } from '@/lib/receipt';
import { cn } from '@/lib/utils';
import { Ban, Eye, Minus, Pencil, Plus, Printer, RotateCcw, Trash2, Undo2 } from 'lucide-react';
import { useState } from 'react';

export const statusTone = { completed: 'success', refunded: 'danger', 'partly refunded': 'warn', void: 'muted' };

const hasRefunds = (o) => Object.values(o.returned ?? {}).some((q) => q > 0);

/**
 * Buttons for one sale: receipt, print, correct, void, refund. Used on All Orders and in the POS
 * "Today's sales" list. Each button follows the admin's permissions; the server checks them again.
 *  - Correct (orders.edit): remove a wrong item, change a quantity, add a forgotten item, fix payment or customer.
 *  - Void (orders.delete): cancel the whole sale, everything back in stock.
 *  - Refund (orders.refund): customer brings items back later.
 * `onEdit` (POS terminal): Correct loads the sale into the cart instead of opening the form.
 * Correct and Void are for mistakes before anything was refunded; after a refund only Refund is offered.
 */
export function SaleActions({ order, onEdit }) {
    const can = useCan();
    const settings = useSettings();
    const [open, setOpen] = useState(null); // 'view' | 'edit' | 'void' | 'refund'
    const close = () => setOpen(null);
    const active = order.status !== 'void';
    const fixable = active && !hasRefunds(order);

    return (
        <div className="flex justify-end gap-1">
            <button type="button" className={btn.icon} onClick={() => setOpen('view')} aria-label="View receipt" title="View receipt">
                <Eye className="size-4" />
            </button>
            <button type="button" className={btn.icon} onClick={() => printReceipt(order, settings)} aria-label="Print receipt" title="Print receipt">
                <Printer className="size-4" />
            </button>
            {fixable && can('orders.edit') && (
                <button
                    type="button"
                    className={btn.icon}
                    onClick={() => (onEdit ? onEdit(order) : setOpen('edit'))}
                    aria-label="Correct sale"
                    title={onEdit ? 'Edit in the cart' : 'Correct sale'}
                >
                    <Pencil className="size-4" />
                </button>
            )}
            {active && order.status !== 'refunded' && can('orders.refund') && (
                <button type="button" className={btn.icon} onClick={() => setOpen('refund')} aria-label="Refund" title="Refund items">
                    <RotateCcw className="size-4" />
                </button>
            )}
            {fixable && can('orders.delete') && (
                <button type="button" className={btn.danger} onClick={() => setOpen('void')} aria-label="Void sale" title="Void sale">
                    <Ban className="size-4" />
                </button>
            )}

            <Modal open={open === 'view'} onOpenChange={(o) => !o && close()} title={`Receipt #${order.invoiceNo}`}>
                {open === 'view' && (
                    <>
                        {order.status === 'void' && (
                            <p className="bg-destructive/10 text-destructive mb-3 rounded-lg px-3 py-2 text-sm">
                                Voided by {order.voidedBy} · {order.voidReason}
                            </p>
                        )}
                        <ReceiptFrame order={order} settings={settings} />
                        <button type="button" className={`${btn.primary} mt-4 w-full`} onClick={() => printReceipt(order, settings)}>
                            <Printer className="size-4" /> Print receipt
                        </button>
                    </>
                )}
            </Modal>
            <Modal open={open === 'edit'} onOpenChange={(o) => !o && close()} title={`Correct sale #${order.invoiceNo}`} wide>
                {open === 'edit' && <CorrectSaleForm order={order} onDone={close} />}
            </Modal>
            <Modal open={open === 'void'} onOpenChange={(o) => !o && close()} title={`Void sale #${order.invoiceNo}`}>
                {open === 'void' && <VoidForm order={order} onDone={close} />}
            </Modal>
            <Modal open={open === 'refund'} onOpenChange={(o) => !o && close()} title={`Refund #${order.invoiceNo}`}>
                {open === 'refund' && <RefundForm order={order} onDone={close} />}
            </Modal>
        </div>
    );
}

/** Edit the lines of a sale. Old lines keep their sold price; added products use today's price. */
function CorrectSaleForm({ order, onDone }) {
    const money = useMoney();
    const settings = useSettings();
    const products = db.products.use();
    const m = (v) => money(v, { decimals: 2 });
    const [lines, setLines] = useState(() =>
        order.items.filter((i) => i.productId).map((i) => ({ productId: i.productId, name: i.name, price: i.price, qty: i.qty, was: i.qty })),
    );
    const legacy = order.items.filter((i) => !i.productId); // old lines without a product: kept as they are
    const [payment, setPayment] = useState(order.payment);
    const [customer, setCustomer] = useState(order.customer || '');
    const [reason, setReason] = useState('');
    const [q, setQ] = useState('');
    const [busy, setBusy] = useState(false);

    const setQty = (id, qty) => setLines((ls) => ls.map((l) => (l.productId === id ? { ...l, qty: Math.max(0, Math.round(qty * 1000) / 1000) } : l)));
    const add = (p) => {
        setLines((ls) =>
            ls.some((l) => l.productId === p.id)
                ? ls.map((l) => (l.productId === p.id ? { ...l, qty: l.qty + 1 } : l))
                : [...ls, { productId: p.id, name: p.name, price: p.price, qty: 1, was: 0 }],
        );
        setQ('');
    };
    const s = q.trim().toLowerCase();
    const matches = s
        ? products
              .filter((p) =>
                  [p.name, p.sku, p.barcode].some((v) =>
                      String(v ?? '')
                          .toLowerCase()
                          .includes(s),
                  ),
              )
              .slice(0, 6)
        : [];

    // Same rules the server uses: the sale's own discount %, service and tax; rounding from settings.
    const totals = cartTotals([...lines, ...legacy], order.discountPct, {
        serviceCharge: order.serviceRate,
        taxRate: order.taxRate,
        taxInclusive: order.taxInclusive,
        roundTotals: settings.roundTotals,
    });
    const diff = Math.round((totals.total - order.total) * 100) / 100;
    const left = lines.filter((l) => l.qty > 0);

    const submit = async (e) => {
        e.preventDefault();
        if (!left.length && !legacy.length) return toast('A sale needs at least one item. Void the sale instead.', 'error');
        if (!reason.trim()) return toast('Write why the sale is being corrected', 'error');
        setBusy(true);
        try {
            const res = await correctSale(order, { lines: left, payment, customer: customer.trim(), reason: reason.trim() });
            toast(
                res.difference > 0
                    ? `Sale corrected · collect ${m(res.difference)} more from the customer`
                    : res.difference < 0
                      ? `Sale corrected · give ${m(-res.difference)} back to the customer`
                      : 'Sale corrected',
            );
            onDone();
        } catch (err) {
            toast(err.message, 'error');
        } finally {
            setBusy(false);
        }
    };

    return (
        <form onSubmit={submit} className="space-y-4">
            <ul className="divide-border divide-y rounded-lg border">
                {lines.map((l) => (
                    <li key={l.productId} className={cn('flex items-center gap-2 px-3 py-2 text-sm', l.qty === 0 && 'opacity-60')}>
                        <span className={cn('min-w-0 flex-1 truncate', l.qty === 0 && 'line-through')}>
                            {l.name} <span className="text-muted-foreground">· {m(l.price)}</span>
                            {l.was === 0 && <span className="text-primary ml-1 text-xs font-semibold">new</span>}
                        </span>
                        {l.qty === 0 ? (
                            <button
                                type="button"
                                className={btn.icon}
                                onClick={() => setQty(l.productId, l.was || 1)}
                                aria-label={`Put ${l.name} back`}
                                title="Put back"
                            >
                                <Undo2 className="size-4" />
                            </button>
                        ) : (
                            <>
                                <button
                                    type="button"
                                    className={btn.icon}
                                    onClick={() => setQty(l.productId, l.qty - 1)}
                                    aria-label={`One less ${l.name}`}
                                >
                                    <Minus className="size-4" />
                                </button>
                                <input
                                    type="number"
                                    min={0}
                                    step="any"
                                    aria-label={`Quantity of ${l.name}`}
                                    className={`${inputCls} h-8 w-16 text-center`}
                                    value={l.qty}
                                    onChange={(e) => setQty(l.productId, Number(e.target.value) || 0)}
                                />
                                <button
                                    type="button"
                                    className={btn.icon}
                                    onClick={() => setQty(l.productId, l.qty + 1)}
                                    aria-label={`One more ${l.name}`}
                                >
                                    <Plus className="size-4" />
                                </button>
                                <button
                                    type="button"
                                    className={btn.danger}
                                    onClick={() => setQty(l.productId, 0)}
                                    aria-label={`Remove ${l.name}`}
                                    title="Remove from sale"
                                >
                                    <Trash2 className="size-4" />
                                </button>
                            </>
                        )}
                        <span className="w-20 text-right font-medium">{m(l.price * l.qty)}</span>
                    </li>
                ))}
                {legacy.map((l, i) => (
                    <li key={`legacy-${i}`} className="text-muted-foreground flex justify-between px-3 py-2 text-sm">
                        <span>
                            {l.qty} × {l.name} (can't be changed)
                        </span>
                        <span>{m(l.price * l.qty)}</span>
                    </li>
                ))}
            </ul>

            <div className="relative">
                <input
                    className={inputCls}
                    placeholder="Add a forgotten item: search name, SKU or barcode"
                    value={q}
                    onChange={(e) => setQ(e.target.value)}
                />
                {matches.length > 0 && (
                    <ul className="border-border bg-popover absolute z-10 mt-1 w-full rounded-lg border p-1 shadow-lg">
                        {matches.map((p) => (
                            <li key={p.id}>
                                <button
                                    type="button"
                                    className="hover:bg-accent flex w-full justify-between rounded-md px-3 py-2 text-left text-sm"
                                    onClick={() => add(p)}
                                >
                                    <span>
                                        {p.name} <span className="text-muted-foreground">· {p.stock} in stock</span>
                                    </span>
                                    <span className="font-medium">{m(p.price)}</span>
                                </button>
                            </li>
                        ))}
                    </ul>
                )}
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Payment method">
                    <select className={inputCls} value={payment} onChange={(e) => setPayment(e.target.value)}>
                        <option value="cash">Cash</option>
                        <option value="card">Card</option>
                        <option value="wallet">Wallet</option>
                    </select>
                </Field>
                <Field label="Customer">
                    <input
                        className={inputCls}
                        maxLength={120}
                        placeholder="Walk-in"
                        value={customer}
                        onChange={(e) => setCustomer(e.target.value)}
                    />
                </Field>
            </div>
            <Field label="Reason *">
                <input
                    className={inputCls}
                    maxLength={300}
                    placeholder="e.g. wrong item scanned, customer took 2 not 3"
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                />
            </Field>

            <div className="bg-muted/50 space-y-1 rounded-lg p-3 text-sm">
                <div className="flex justify-between">
                    <span className="text-muted-foreground">Was</span>
                    <span>{m(order.total)}</span>
                </div>
                <div className="flex justify-between font-semibold">
                    <span>New total</span>
                    <span>{m(totals.total)}</span>
                </div>
                {diff !== 0 && (
                    <div className={cn('flex justify-between font-semibold', diff < 0 ? 'text-destructive' : 'text-success')}>
                        <span>{diff < 0 ? 'Give back to customer' : 'Collect from customer'}</span>
                        <span>{m(Math.abs(diff))}</span>
                    </div>
                )}
            </div>
            <button type="submit" className={`${btn.primary} w-full`} disabled={busy}>
                Save correction
            </button>
        </form>
    );
}

function VoidForm({ order, onDone }) {
    const money = useMoney();
    const [reason, setReason] = useState('');
    const [busy, setBusy] = useState(false);
    const submit = async (e) => {
        e.preventDefault();
        if (!reason.trim()) return toast('Write why the sale is being voided', 'error');
        setBusy(true);
        try {
            await voidSale(order, reason.trim());
            toast(`Sale #${order.invoiceNo} voided · items back in stock · give back ${money(order.total, { decimals: 2 })}`, 'info');
            onDone();
        } catch (err) {
            toast(err.message, 'error');
        } finally {
            setBusy(false);
        }
    };
    return (
        <form onSubmit={submit} className="space-y-4">
            <p className="text-muted-foreground text-sm">
                Cancels the whole sale: all {order.items.reduce((n, i) => n + i.qty, 0)} items go back into stock and its{' '}
                {money(order.total, { decimals: 2 })} no longer counts in sales, reports or the cash register. The sale stays in the list marked
                “void”.
            </p>
            <input
                className={inputCls}
                maxLength={300}
                placeholder="Reason (e.g. rung up twice, customer left)"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                autoFocus
            />
            <button
                type="submit"
                className="bg-destructive hover:bg-destructive/90 inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg px-4 text-sm font-semibold text-white disabled:opacity-50"
                disabled={busy}
            >
                <Ban className="size-4" /> Void sale
            </button>
        </form>
    );
}

export function RefundForm({ order, onDone }) {
    const money = useMoney();
    const left = (i) => i.qty - (order.returned?.[i.productId] ?? 0);
    const [qty, setQty] = useState(() => Object.fromEntries(order.items.map((i) => [i.productId, left(i)])));
    const [reason, setReason] = useState('');
    const items = order.items.filter((i) => qty[i.productId] > 0).map((i) => ({ ...i, qty: qty[i.productId] }));
    const amount = items.reduce((s, i) => s + i.price * i.qty, 0);
    const [busy, setBusy] = useState(false);
    const submit = async (e) => {
        e.preventDefault();
        if (!items.length) return toast('Choose at least one item', 'error');
        if (!reason.trim()) return toast('Write a reason for the refund', 'error');
        setBusy(true);
        try {
            // The server refunds the share actually paid (after discount and tax) and restocks the items.
            const ret = await recordReturn(order, items, reason.trim());
            toast(`Refunded ${money(ret.amount, { decimals: 2 })} · items back in stock`);
            onDone();
        } catch (err) {
            toast(err.message, 'error');
        } finally {
            setBusy(false);
        }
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
            <button type="submit" className={`${btn.primary} w-full`} disabled={busy}>
                Refund {money(amount, { decimals: 2 })}
            </button>
        </form>
    );
}
