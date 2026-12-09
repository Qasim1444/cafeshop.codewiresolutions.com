/**
 * Thermal-style receipt (layout follows the shop's card-machine slip):
 * logo, shop name, address, invoice/date/time rows, items, totals, "TOTAL <CUR>", customer copy.
 * One HTML string is used for both the on-screen preview and printing.
 */
import { BASE_CURRENCY, rateOf } from '@/lib/pos-store';
const esc = (v) =>
    String(v ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
const fmt = (v) => Number(v || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const RECEIPT_VERSION = '1.0.0'; // printed at the bottom of every receipt
const pad = (n) => String(n).padStart(2, '0');

const WIDTH = { '58mm': '58mm', '80mm': '80mm', A4: '120mm' };

function logoHtml(s) {
    const mode = s.receiptLogoMode ?? (s.showLogo ? 'site' : 'none');
    if (mode === 'none') return '';
    const img = mode === 'custom' ? s.receiptLogo : s.logoType === 'image' ? s.logoImage : '';
    if (img) return `<img class="logo" src="${esc(img)}" alt="">`;
    if (mode === 'custom') return '';
    return `<div class="badge">${esc(s.logoText)}</div>`;
}

/** Full HTML document for one order. */
export function receiptHtml(order, s) {
    const d = new Date(order.createdAt ?? Date.now());
    // Order amounts are stored in USD; print them converted to the store currency.
    const cur = s.currency ?? BASE_CURRENCY;
    const rate = rateOf(cur, s.exchangeRates);
    const num = (v) => fmt(Number(v || 0) * rate);
    const row = (l, r, cls = '') => `<div class="row ${cls}"><span>${l}</span><span>${r}</span></div>`;
    const items = order.items
        .map((i) => `<div class="item"><div class="name">${esc(i.name)}</div>${row(`${i.qty} x ${num(i.price)}`, num(i.price * i.qty))}</div>`)
        .join('');
    const breakdown = s.showTaxBreakdown
        ? [
              order.discount > 0 ? row(`DISCOUNT ${order.discountPct}%`, `-${num(order.discount)}`) : '',
              order.service > 0 ? row(`SERVICE ${order.serviceRate}%`, num(order.service)) : '',
          ].join('')
        : '';

    return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Receipt ${esc(order.invoiceNo)}</title><style>
@page { size: ${WIDTH[s.paperSize] ?? '80mm'} auto; margin: 0; }
* { box-sizing: border-box; }
body { margin: 0; background: #fff; color: #111; font-family: 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; font-size: 12px; line-height: 1.5; text-transform: uppercase; letter-spacing: .2px; }
.slip { width: ${WIDTH[s.paperSize] ?? '80mm'}; max-width: 100%; margin: 0 auto; padding: 14px 10px 18px; }
.c { text-align: center; }
.logo { display: block; max-width: 60%; max-height: 70px; margin: 0 auto 6px; object-fit: contain; }
.badge { width: 54px; height: 54px; margin: 0 auto 6px; border-radius: 10px; background: #111; color: #fff; font-size: 20px; font-weight: 800; line-height: 54px; text-align: center; text-transform: none; }
.shop { font-size: 18px; font-weight: 700; line-height: 1.2; letter-spacing: .5px; }
.sub { font-size: 11px; }
.row { display: flex; justify-content: space-between; gap: 8px; }
.row span:last-child { text-align: right; white-space: nowrap; }
.dash { border-top: 1px dashed #555; margin: 8px 0; }
.item { margin-bottom: 4px; }
.item .name { font-weight: 700; }
.total { font-size: 15px; font-weight: 700; margin: 2px 0; }
.foot { margin-top: 12px; }
.foot p { margin: 2px 0; }
</style></head><body><div class="slip">
<div class="c">${logoHtml(s)}<div class="shop">${esc(s.storeName)}</div>
${s.businessAddress ? `<div class="sub">${esc(s.businessAddress)}</div>` : ''}
${s.receiptHeader ? `<div class="sub">${esc(s.receiptHeader)}</div>` : ''}</div>
<div style="height:10px"></div>
${s.taxNumber ? row('TAX NO:', esc(s.taxNumber)) : ''}
${row(`DATE: ${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`, `TIME: ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`)}
${row('INVOICE NO', esc(order.invoiceNo))}
${s.showCashier && order.cashier ? row('CASHIER', esc(order.cashier)) : ''}
${row('SALE', esc(order.payment))}
<div class="dash"></div>
${items}
<div class="dash"></div>
${breakdown}
${breakdown ? '<div class="dash"></div>' : ''}
${row(`TOTAL ${esc(cur)}`, num(order.total), 'total')}
<div class="dash"></div>
<div class="c foot">
${order.customer ? `<p>${esc(order.customer)}</p>` : ''}
${s.receiptFooter ? `<p style="text-transform:none;margin-top:10px">${esc(s.receiptFooter)}</p>` : ''}
<p style="margin-top:10px;font-weight:700">CUSTOMER COPY</p>
<p>POS ID: ${esc(order.terminal || s.terminalId || '-')}</p>
<p>VERSION ${RECEIPT_VERSION}</p>
</div></div></body></html>`;
}

/** Print one receipt through a hidden iframe (no new tab, no page reload). */
export function printReceipt(order, settings) {
    const frame = document.createElement('iframe');
    frame.setAttribute('aria-hidden', 'true');
    Object.assign(frame.style, { position: 'fixed', right: '0', bottom: '0', width: '0', height: '0', border: '0' });
    document.body.appendChild(frame);
    frame.onload = () => {
        const win = frame.contentWindow;
        const imgs = [...win.document.images];
        Promise.all(imgs.map((im) => (im.complete ? 0 : new Promise((r) => (im.onload = im.onerror = r))))).then(() => {
            win.focus();
            win.print();
            setTimeout(() => frame.remove(), 1000);
        });
    };
    frame.srcdoc = receiptHtml(order, settings);
}

/** Demo order for the Settings preview. */
export const sampleOrder = {
    invoiceNo: '000034',
    createdAt: new Date().toISOString(),
    items: [
        { name: 'Fresh milk', qty: 2, price: 1.2 },
        { name: 'Brown bread', qty: 1, price: 1.5 },
        { name: 'Cola', qty: 3, price: 0.6 },
    ],
    subtotal: 5.7,
    discount: 0,
    discountPct: 0,
    service: 0,
    serviceRate: 0,
    tax: 0.46,
    taxRate: 8,
    taxInclusive: false,
    total: 6.16,
    payment: 'cash',
    customer: 'Ahmed Khan',
    cashier: 'Ali Raza',
    terminal: '',
};
