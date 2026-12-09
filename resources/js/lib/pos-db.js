/**
 * Frontend data layer for every POS page (saved in this browser's localStorage).
 * Each collection = { store, use(), get(), add(), update(), remove(), byId() }.
 * When the Laravel backend takes over, these are the shapes the API should return.
 */
import { localImage, categories as seedCategories, products as seedProducts } from '@/lib/pos-catalog';
import { BASE_CURRENCY, createStore } from '@/lib/pos-store';

export const uid = () => Date.now() * 1000 + Math.floor(Math.random() * 1000);
export const nowIso = () => new Date().toISOString();
export const dayKey = (iso) => {
    const d = new Date(iso);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

function collection(key, seed = []) {
    const store = createStore({ items: seed }, `pos.db.${key}`);
    const api = {
        store,
        use: () => store.use().items,
        get: () => store.get().items,
        byId: (id) => store.get().items.find((x) => x.id === id),
        add: (item) => {
            const row = { id: uid(), createdAt: nowIso(), ...item };
            store.set((s) => ({ items: [row, ...s.items] }));
            return row;
        },
        update: (id, patch) => store.set((s) => ({ items: s.items.map((x) => (x.id === id ? { ...x, ...patch } : x)) })),
        remove: (id) => store.set((s) => ({ items: s.items.filter((x) => x.id !== id) })),
    };
    return api;
}

/* ---------------------------------------------------------------- Catalog */
export const db = {
    categories: collection(
        'categories',
        seedCategories.map((c) => ({ id: c.id, name: c.name, subs: c.subs })),
    ),
    products: collection(
        'products',
        seedProducts.map((p) => ({
            ...p,
            cost: Math.round(p.price * 0.7 * 100) / 100,
            barcode: `200${String(p.id).padStart(9, '0')}`,
            brand: '',
            unit: 'pcs',
            alertQty: null,
        })),
    ),
    brands: collection('brands', [
        { id: 1, name: 'Nestlé' },
        { id: 2, name: 'Coca-Cola' },
        { id: 3, name: 'Unilever' },
        { id: 4, name: 'Local brand' },
    ]),
    units: collection('units', [
        { id: 1, name: 'Piece', short: 'pcs' },
        { id: 2, name: 'Kilogram', short: 'kg' },
        { id: 3, name: 'Litre', short: 'L' },
        { id: 4, name: 'Pack', short: 'pack' },
        { id: 5, name: 'Box', short: 'box' },
    ]),
    variations: collection('variations', [
        { id: 1, name: 'Size', values: 'Small, Medium, Large' },
        { id: 2, name: 'Flavour', values: 'Plain, Mint, Lemon' },
    ]),

    /* ------------------------------------------------------------ People & places */
    customers: collection('customers', [
        { id: 1, name: 'Ahmed Ali', phone: '0300 1234567', email: '', address: 'Peoples Colony' },
        { id: 2, name: 'Fatima Noor', phone: '0321 7654321', email: 'fatima@example.com', address: '' },
    ]),
    suppliers: collection('suppliers', [
        { id: 1, name: 'FreshCo Dairy', phone: '042 111 222', email: 'orders@freshco.pk', address: 'Lahore' },
        { id: 2, name: 'City Beverages', phone: '042 333 444', email: '', address: 'Faisalabad' },
    ]),
    stores: collection('stores', [{ id: 1, name: 'Main store', address: 'Peoples Colony', phone: '' }]),
    staff: collection('staff', [{ id: 1, name: 'Shop owner', email: '', role: 'super_admin' }]),

    /* ------------------------------------------------------------ Sales */
    orders: collection('orders'),
    returns: collection('returns'),
    cashSessions: collection('cashSessions'),

    /* ------------------------------------------------------------ Stock */
    purchases: collection('purchases'),
    adjustments: collection('adjustments'),
    transfers: collection('transfers'),

    /* ------------------------------------------------------------ Expenses */
    expenseCategories: collection('expenseCategories', [
        { id: 1, name: 'Food & meals', type: 'staff' },
        { id: 2, name: 'Tea', type: 'staff' },
        { id: 3, name: 'Electricity bill', type: 'shop' },
        { id: 4, name: 'Repairs', type: 'shop' },
        { id: 5, name: 'Bulbs & lights', type: 'shop' },
        { id: 6, name: 'Furniture', type: 'assets' },
        { id: 7, name: 'Fans', type: 'assets' },
        { id: 8, name: 'Racks & counters', type: 'assets' },
    ]),
    expenses: collection('expenses'),

    activity: collection('activity'),

    /* ------------------------------------------------------------ Admin → Super Admin requests */
    approvals: collection('approvals'),
};

// Products saved with the old default photo path (never changed by the user): switch them to the catalog's HD photo.
const seedImageByPath = Object.fromEntries(seedProducts.map((p) => [localImage(p.name), p.image]));
db.products.store.set((s) => ({
    items: s.items.map((p) => {
        if (typeof p.image !== 'string') return p;
        const path = p.image.replace('/images/products/', '/storage/products/');
        return { ...p, image: seedImageByPath[path] ?? path };
    }),
}));

export const approvalTypes = {
    refund: 'Refund',
    price: 'Price change',
    discount: 'Discount',
    stock: 'Stock adjustment',
    expense: 'Expense',
    leave: 'Leave / time off',
    other: 'Other',
};

export const expenseTypes = { staff: 'Staff', shop: 'Shop', assets: 'Furniture & equipment' };

/* ---------------------------------------------------------------- Helpers */
const counter = createStore({ invoice: 0 }, 'pos.db.counter');
export const nextInvoiceNo = () => {
    counter.set((c) => ({ invoice: c.invoice + 1 }));
    return String(counter.get().invoice).padStart(6, '0');
};

export function logActivity(text, kind = 'info') {
    db.activity.store.set((s) => ({ items: [{ id: uid(), createdAt: nowIso(), text, kind }, ...s.items].slice(0, 500) }));
}

export function changeStock(productId, delta) {
    const p = db.products.byId(productId);
    if (p) db.products.update(productId, { stock: Math.round((Number(p.stock) + delta) * 1000) / 1000 });
}

/** Record a completed POS sale: saves the order, reduces stock, logs it. Returns the order. */
export function recordSale({ ref, lines, totals, discountPct, payment, customer, cashier, settings }) {
    const order = db.orders.add({
        invoiceNo: nextInvoiceNo(),
        ref,
        items: lines.map((l) => ({ productId: l.id, name: l.name, sku: l.sku, price: l.price, cost: l.cost ?? 0, qty: l.qty })),
        subtotal: totals.subtotal,
        discountPct: discountPct || 0,
        discount: totals.discount,
        service: totals.service,
        tax: totals.tax,
        total: totals.total,
        taxRate: settings.taxRate,
        taxInclusive: settings.taxInclusive,
        serviceRate: settings.serviceCharge,
        currency: BASE_CURRENCY, // amounts are stored in USD; shown converted
        payment,
        customer: customer || '',
        cashier,
        terminal: settings.terminalId || '',
        status: 'completed',
    });
    lines.forEach((l) => changeStock(l.id, -l.qty));
    const name = (customer || '').trim();
    if (name && !db.customers.get().some((c) => c.name.trim().toLowerCase() === name.toLowerCase())) {
        db.customers.add({ name, phone: '', email: '', address: '' });
    }
    logActivity(`Sale #${order.invoiceNo} · ${lines.reduce((n, l) => n + l.qty, 0)} items`, 'sale');
    return order;
}

/** Refund items from an order: restocks them and records a return. */
export function recordReturn(order, items, reason) {
    const amount = Math.round(items.reduce((s, i) => s + i.price * i.qty, 0) * 100) / 100;
    const ret = db.returns.add({ orderId: order.id, invoiceNo: order.invoiceNo, items, amount, reason, payment: order.payment });
    items.forEach((i) => changeStock(i.productId, i.qty));
    const returned = { ...(order.returned ?? {}) };
    items.forEach((i) => (returned[i.productId] = (returned[i.productId] ?? 0) + i.qty));
    const fully = order.items.every((i) => (returned[i.productId] ?? 0) >= i.qty);
    db.orders.update(order.id, { returned, status: fully ? 'refunded' : 'partly refunded' });
    logActivity(`Return on #${order.invoiceNo} · ${amount}`, 'return');
    return ret;
}

/** Resize an uploaded image to fit `max`×`max` and return a data URL (keeps localStorage small). */
export function resizeImage(file, max = 600, type = 'image/webp') {
    return new Promise((resolve, reject) => {
        if (!/^image\/(png|jpeg|webp|gif|svg\+xml)$/.test(file.type)) return reject(new Error('Use a PNG, JPG, WEBP, GIF or SVG image'));
        if (file.size > 10 * 1024 * 1024) return reject(new Error('Image must be 10 MB or smaller'));
        const reader = new FileReader();
        reader.onerror = () => reject(new Error('Could not read the file'));
        reader.onload = () => {
            const img = new Image();
            img.onerror = () => reject(new Error('This file is not a valid image'));
            img.onload = () => {
                const scale = Math.min(1, max / Math.max(img.naturalWidth || max, img.naturalHeight || max));
                const canvas = document.createElement('canvas');
                canvas.width = Math.max(1, Math.round((img.naturalWidth || max) * scale));
                canvas.height = Math.max(1, Math.round((img.naturalHeight || max) * scale));
                canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
                resolve(canvas.toDataURL(type, 0.85));
            };
            img.src = reader.result;
        };
        reader.readAsDataURL(file);
    });
}
