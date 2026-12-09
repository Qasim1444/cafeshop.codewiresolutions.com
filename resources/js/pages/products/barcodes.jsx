import { btn, Card, inputCls, Page, SearchBox } from '@/components/pos/kit';
import { code128Svg } from '@/lib/barcode';
import { db } from '@/lib/pos-db';
import { formatMoney, toast, useSettings } from '@/lib/pos-store';
import { Minus, Plus, Printer } from 'lucide-react';
import { useState } from 'react';

const esc = (v) => String(v ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

export default function Barcodes() {
    const products = db.products.use();
    const settings = useSettings();
    const [q, setQ] = useState('');
    const [qty, setQty] = useState({}); // productId → labels
    const [showName, setShowName] = useState(true);
    const [showPrice, setShowPrice] = useState(true);
    const [perRow, setPerRow] = useState(3);

    const s = q.trim().toLowerCase();
    const list = products.filter((p) => !s || p.name.toLowerCase().includes(s) || p.sku.toLowerCase().includes(s));
    const picked = products.filter((p) => qty[p.id] > 0);
    const totalLabels = picked.reduce((n, p) => n + qty[p.id], 0);
    const setN = (id, n) => setQty((x) => ({ ...x, [id]: Math.max(0, Math.min(500, n)) }));
    const code = (p) => p.barcode || p.sku;

    const print = () => {
        if (!totalLabels) return toast('Pick at least one product', 'error');
        const labels = picked
            .flatMap((p) => Array.from({ length: qty[p.id] }, () => p))
            .map(
                (p) =>
                    `<div class="l">${showName ? `<div class="n">${esc(p.name)}</div>` : ''}${code128Svg(code(p), { height: 40 })}<div class="c">${esc(code(p))}</div>${
                        showPrice
                            ? `<div class="p">${esc(formatMoney(p.price, { decimals: 2 }, settings.currency, settings.exchangeRates))}</div>`
                            : ''
                    }</div>`,
            )
            .join('');
        const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
@page { margin: 8mm; } body { margin: 0; font-family: Arial, sans-serif; }
.g { display: grid; grid-template-columns: repeat(${perRow}, 1fr); gap: 4mm; }
.l { border: 1px dashed #bbb; padding: 3mm; text-align: center; break-inside: avoid; }
.n { font-size: 11px; font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; margin-bottom: 2px; }
.c { font: 10px monospace; letter-spacing: 1px; } .p { font-size: 13px; font-weight: 700; margin-top: 2px; }
</style></head><body><div class="g">${labels}</div></body></html>`;
        const frame = Object.assign(document.createElement('iframe'), { srcdoc: html });
        Object.assign(frame.style, { position: 'fixed', width: '0', height: '0', border: '0' });
        frame.onload = () => {
            frame.contentWindow.print();
            setTimeout(() => frame.remove(), 1000);
        };
        document.body.appendChild(frame);
    };

    return (
        <Page
            title="Print Barcodes"
            description="Pick products and how many labels each, then print."
            actions={
                <button type="button" className={btn.primary} onClick={print}>
                    <Printer className="size-4" /> Print {totalLabels || ''} labels
                </button>
            }
        >
            <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
                <Card>
                    <div className="border-border border-b p-3">
                        <SearchBox value={q} onChange={setQ} placeholder="Search products" className="max-w-xs" />
                    </div>
                    <ul className="divide-border divide-y">
                        {list.map((p) => (
                            <li key={p.id} className="flex items-center gap-3 px-4 py-2.5">
                                <div className="min-w-0 flex-1">
                                    <p className="truncate text-sm font-medium">{p.name}</p>
                                    <p className="text-muted-foreground font-mono text-xs">{code(p)}</p>
                                </div>
                                <button type="button" className={btn.icon} onClick={() => setN(p.id, (qty[p.id] ?? 0) - 1)} aria-label="Fewer">
                                    <Minus className="size-4" />
                                </button>
                                <input
                                    type="number"
                                    min={0}
                                    max={500}
                                    aria-label={`Labels for ${p.name}`}
                                    className={`${inputCls} h-8 w-16 text-center`}
                                    value={qty[p.id] ?? 0}
                                    onChange={(e) => setN(p.id, Number(e.target.value) || 0)}
                                />
                                <button type="button" className={btn.icon} onClick={() => setN(p.id, (qty[p.id] ?? 0) + 1)} aria-label="More">
                                    <Plus className="size-4" />
                                </button>
                            </li>
                        ))}
                    </ul>
                </Card>
                <Card className="h-fit space-y-4 p-5">
                    <p className="font-semibold">Label options</p>
                    <label className="flex items-center gap-2 text-sm">
                        <input type="checkbox" checked={showName} onChange={(e) => setShowName(e.target.checked)} /> Product name
                    </label>
                    <label className="flex items-center gap-2 text-sm">
                        <input type="checkbox" checked={showPrice} onChange={(e) => setShowPrice(e.target.checked)} /> Price
                    </label>
                    <label className="block space-y-1.5 text-sm">
                        <span>Labels per row</span>
                        <select className={inputCls} value={perRow} onChange={(e) => setPerRow(Number(e.target.value))}>
                            {[2, 3, 4, 5].map((n) => (
                                <option key={n}>{n}</option>
                            ))}
                        </select>
                    </label>
                    {picked[0] && (
                        <div className="rounded-lg border border-dashed bg-white p-3 text-center text-black">
                            {showName && <p className="truncate text-xs font-bold">{picked[0].name}</p>}
                            <div dangerouslySetInnerHTML={{ __html: code128Svg(code(picked[0]), { height: 40 }) }} />
                            <p className="font-mono text-[10px]">{code(picked[0])}</p>
                            {showPrice && (
                                <p className="text-sm font-bold">
                                    {formatMoney(picked[0].price, { decimals: 2 }, settings.currency, settings.exchangeRates)}
                                </p>
                            )}
                        </div>
                    )}
                </Card>
            </div>
        </Page>
    );
}
