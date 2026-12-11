/**
 * Data layer for every POS page, backed by Laravel/MySQL through /data/{resource}.
 * Each collection = { use(), useLoaded(), get(), byId(), add(), update(), remove(), upsert(), refresh() }.
 * Lists load when a page first uses them and reload after every page visit, so all
 * terminals see the same data. Writes go to the server, which checks permissions,
 * changes stock and logs the activity; the browser then shows what the server saved.
 */
import { categories as seedCategories, products as seedProducts } from '@/lib/pos-catalog';
import { createStore, toast } from '@/lib/pos-store';
import { router } from '@inertiajs/react';
import { useEffect } from 'react';

export const uid = () => Date.now() * 1000 + Math.floor(Math.random() * 1000);
export const nowIso = () => new Date().toISOString();
export const dayKey = (iso) => {
    const d = new Date(iso);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/* ---------------------------------------------------------------- HTTP */
// The user this screen belongs to (set from the page props). Sent with every request so the server
// refuses actions if another account logged in meanwhile in this browser (see EnsureSameUser).
let screenUserId = null;
export const setScreenUser = (id) => (screenUserId = id ?? null);
export const getScreenUser = () => screenUserId;

const xsrf = () => decodeURIComponent(document.cookie.match(/(?:^|; )XSRF-TOKEN=([^;]+)/)?.[1] ?? '');

/** JSON request to Laravel. Throws an Error with the server's first validation message. */
export async function api(method, url, body) {
    const res = await fetch(url, {
        method,
        credentials: 'same-origin',
        headers: {
            Accept: 'application/json',
            'Content-Type': 'application/json',
            'X-Requested-With': 'XMLHttpRequest',
            'X-XSRF-TOKEN': xsrf(),
            ...(screenUserId ? { 'X-User-Id': String(screenUserId) } : {}),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (res.status === 401) {
        window.location.href = '/login';
        throw new Error('Please log in again');
    }
    if (res.status === 409) {
        // Another account logged in in this browser: reload so the screen matches who is logged in.
        toast('You are logged in as a different user in this browser. Reloading…', 'error');
        setTimeout(() => window.location.reload(), 1200);
        throw new Error('Logged in as a different user');
    }
    if (res.status === 403) {
        // Rights changed while this page was open: refresh them so the buttons match.
        router.reload({ only: ['auth'] });
    }
    if (res.status === 419) {
        window.location.reload(); // security token expired (page open too long)
        throw new Error('Page expired, reloading…');
    }
    const data = await res.json().catch(() => null);
    if (!res.ok) {
        const first = data?.errors && Object.values(data.errors)[0];
        const err = new Error((Array.isArray(first) ? first[0] : first) || data?.message || 'Something went wrong. Please try again.');
        err.status = res.status;
        err.errors = data?.errors;
        throw err;
    }
    return data;
}

/** Run a save and show its error as a toast. Returns the result, or null when it failed. */
export async function attempt(fn, success) {
    try {
        const result = await fn();
        if (success) toast(success);
        return result ?? true;
    } catch (e) {
        toast(e.message, 'error');
        return null;
    }
}

/* ---------------------------------------------------------------- Collections */
const all = [];
// Lists change on other counters too, but not every second: reload on a page visit only if older than this.
const FRESH_MS = 20000;

// Lists asked for in the same moment (one page render) are fetched in ONE request.
const queue = new Map();
function fetchList(key) {
    return new Promise((resolve, reject) => {
        queue.set(key, { resolve, reject });
        if (queue.size > 1) return;
        setTimeout(async () => {
            const batch = new Map(queue);
            queue.clear();
            try {
                const data = await api('GET', `/data/batch?keys=${[...batch.keys()].join(',')}`);
                batch.forEach(({ resolve, reject }, k) =>
                    Array.isArray(data[k]) ? resolve(data[k]) : reject(Object.assign(new Error('No access'), { status: 403 })),
                );
            } catch (e) {
                batch.forEach(({ reject }) => reject(e));
            }
        }, 0);
    });
}

function collection(key) {
    const store = createStore({ items: [], loaded: false, stale: true });
    let pending = null;
    let loadedAt = 0;

    const load = () => {
        pending ??= fetchList(key)
            .then((items) => {
                loadedAt = Date.now();
                store.set({ items, loaded: true, stale: false });
            })
            .catch((e) => {
                if (e.status !== 403) toast(`Could not load ${key}: ${e.message}`, 'error');
                store.set((s) => ({ ...s, loaded: true, stale: false }));
            })
            .finally(() => (pending = null));
        return pending;
    };
    const upsert = (rows) =>
        store.set((s) => {
            const list = [...s.items];
            for (const row of [].concat(rows ?? [])) {
                const i = list.findIndex((x) => x.id === row.id);
                if (i >= 0) list[i] = row;
                else list.unshift(row);
            }
            return { ...s, items: list };
        });
    // Anything else the server changed (stock after a sale, the order after a refund).
    const applyExtras = (res) => {
        if (res?.products?.length) db.products.upsert(res.products);
        if (res?.order) db.orders.upsert(res.order);
    };

    const api_ = {
        store,
        refresh: load,
        invalidate: () => Date.now() - loadedAt > FRESH_MS && store.set((s) => ({ ...s, stale: true })),
        use: () => {
            const s = store.use();
            useEffect(() => {
                if (s.stale) load();
            }, [s.stale]);
            return s.items;
        },
        useLoaded: () => store.use().loaded,
        get: () => store.get().items,
        byId: (id) => store.get().items.find((x) => String(x.id) === String(id)),
        upsert,
        add: async (item) => {
            const res = await api('POST', `/data/${key}`, item);
            upsert(res.row);
            applyExtras(res);
            return res.row;
        },
        update: async (id, patch = {}) => {
            const res = await api('PUT', `/data/${key}/${id}`, patch);
            upsert(res.row);
            applyExtras(res);
            return res.row;
        },
        // `body` carries e.g. a reason. A row in the reply (voided sale) is kept and updated, not removed.
        remove: async (id, body) => {
            const res = await api('DELETE', `/data/${key}/${id}`, body);
            if (res?.row) upsert(res.row);
            else store.set((s) => ({ ...s, items: s.items.filter((x) => x.id !== id) }));
            applyExtras(res);
            return res;
        },
    };
    all.push(api_);
    return api_;
}

export const db = {
    categories: collection('categories'),
    products: collection('products'),
    brands: collection('brands'),
    units: collection('units'),
    variations: collection('variations'),
    customers: collection('customers'),
    suppliers: collection('suppliers'),
    stores: collection('stores'),
    orders: collection('orders'),
    returns: collection('returns'),
    held: collection('held'),
    cashSessions: collection('cashSessions'),
    purchases: collection('purchases'),
    adjustments: collection('adjustments'),
    transfers: collection('transfers'),
    expenseCategories: collection('expenseCategories'),
    expenses: collection('expenses'),
    employees: collection('employees'),
    attendance: collection('attendance'),
    activity: collection('activity'),
    approvals: collection('approvals'),
};

/** Records of a Super Admin-built module (resource "mod{id}"); one shared list per module. */
const customLists = {};
export const customCollection = (id) => (customLists[id] ??= collection(`mod${id}`));

// Fresh data on page visits (other cashiers may have sold or changed stock meanwhile); see FRESH_MS.
if (typeof window !== 'undefined') router.on('navigate', () => all.forEach((c) => c.invalidate()));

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

/* ---------------------------------------------------------------- POS actions (checked and saved by the server) */

/** Complete a POS sale. The server prices it from the database, reduces stock and returns the saved order. */
export async function recordSale({ uid: checkoutId, ref, lines, discountPct, payment, customer, settings }) {
    return db.orders.add({
        uid: checkoutId,
        ref,
        items: lines.map((l) => ({ productId: l.id, qty: l.qty })),
        discountPct: discountPct || 0,
        payment,
        customer: customer || '',
        terminal: settings.terminalId || '',
    });
}

/** Refund items from an order: the server restocks them and records the return. */
export function recordReturn(order, items, reason) {
    return db.returns.add({ orderId: order.id, items: items.map((i) => ({ productId: i.productId, qty: i.qty })), reason });
}

/**
 * Correct a completed sale (items, payment, customer). The server moves stock by the difference and
 * returns the saved order plus `difference` (> 0 customer owes, < 0 give back).
 */
export async function correctSale(order, { lines, payment, customer, reason }) {
    const res = await api('PUT', `/data/orders/${order.id}`, {
        items: lines.map((l) => ({ productId: l.productId, qty: l.qty })),
        payment,
        customer: customer || '',
        reason,
    });
    db.orders.upsert(res.row);
    if (res.products?.length) db.products.upsert(res.products);
    return res;
}

/** Void a whole sale: everything goes back into stock and it stops counting as money. */
export const voidSale = (order, reason) => db.orders.remove(order.id, { reason });

/** Sales that count as money taken (a voided sale is kept only for the record). */
export const counted = (o) => o.status !== 'void';

/* ---------------------------------------------------------------- One-time import from this browser */

const legacy = (key) => {
    try {
        return JSON.parse(localStorage.getItem(key) ?? 'null');
    } catch {
        return null;
    }
};
// Starting data the old browser-only version used when nothing had been saved yet.
const seeds = {
    categories: seedCategories.map((c) => ({ id: c.id, name: c.name, subs: c.subs })),
    products: seedProducts.map((p) => ({
        ...p,
        cost: Math.round(p.price * 0.7 * 100) / 100,
        barcode: `200${String(p.id).padStart(9, '0')}`,
        brand: '',
        unit: 'pcs',
        alertQty: null,
    })),
    brands: ['Nestlé', 'Coca-Cola', 'Unilever', 'Local brand'].map((name, i) => ({ id: i + 1, name })),
    units: [
        ['Piece', 'pcs'],
        ['Kilogram', 'kg'],
        ['Litre', 'L'],
        ['Pack', 'pack'],
        ['Box', 'box'],
    ].map(([name, short], i) => ({ id: i + 1, name, short })),
    variations: [
        { id: 1, name: 'Size', values: 'Small, Medium, Large' },
        { id: 2, name: 'Flavour', values: 'Plain, Mint, Lemon' },
    ],
    stores: [{ id: 1, name: 'Main store', address: '', phone: '' }],
    expenseCategories: [
        ['Food & meals', 'staff'],
        ['Tea', 'staff'],
        ['Electricity bill', 'shop'],
        ['Repairs', 'shop'],
        ['Bulbs & lights', 'shop'],
        ['Furniture', 'assets'],
        ['Fans', 'assets'],
        ['Racks & counters', 'assets'],
    ].map(([name, type], i) => ({ id: i + 1, name, type })),
};

/** Everything the old version stored in this browser (or its starting data), ready for /data/import. */
export function browserData() {
    const keys = [
        'categories',
        'products',
        'brands',
        'units',
        'variations',
        'customers',
        'suppliers',
        'stores',
        'orders',
        'returns',
        'cashSessions',
        'purchases',
        'adjustments',
        'transfers',
        'expenseCategories',
        'expenses',
        'approvals',
    ];
    const collections = Object.fromEntries(keys.map((k) => [k, legacy(`pos.db.${k}`)?.items ?? seeds[k] ?? []]));
    const att = legacy('pos.attendance');
    collections.employees = att?.employees ?? [];
    collections.attendance = att?.records ?? [];
    collections.held = legacy('pos.held')?.orders ?? [];
    const settings = legacy('pos.settings') ?? {};
    if (att?.shiftStart) Object.assign(settings, { shiftStart: att.shiftStart, graceMinutes: att.graceMinutes });
    return { collections, settings };
}

/* ---------------------------------------------------------------- Held orders & notifications */

export const useHeldOrders = () => db.held.use();

/** Park the current sale (shared, so another counter can resume it). */
export const holdOrder = (order) => db.held.add(order);

const ago = (iso) => {
    const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
    if (s < 60) return 'just now';
    if (s < 3600) return `${Math.floor(s / 60)} min ago`;
    if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
    return `${Math.floor(s / 86400)} day${s >= 172800 ? 's' : ''} ago`;
};
const notificationStore = createStore({ items: [], stale: true });
let notificationsPending = null;
let notificationsAt = 0;
const loadNotifications = () =>
    (notificationsPending ??= api('GET', '/data/notifications')
        .then((items) => {
            notificationsAt = Date.now();
            notificationStore.set({ items, stale: false });
        })
        .catch(() => notificationStore.set((s) => ({ ...s, stale: false })))
        .finally(() => (notificationsPending = null)));
// The bell refreshes at most once a minute while moving between pages.
if (typeof window !== 'undefined')
    router.on('navigate', () => Date.now() - notificationsAt > 60000 && notificationStore.set((s) => ({ ...s, stale: true })));

/** Bell menu items from the server: low stock alerts and recent shop activity. */
export function useNotifications() {
    const s = notificationStore.use();
    useEffect(() => {
        if (s.stale) loadNotifications();
    }, [s.stale]);
    return s.items.map((n) => ({ ...n, time: n.at ? ago(n.at) : '' }));
}
export const notifications = {
    markAllRead: async () => {
        notificationStore.set((s) => ({ ...s, items: s.items.map((n) => ({ ...n, unread: false })) }));
        await api('POST', '/data/notifications/read').catch(() => {});
    },
    /** Hide one item on this screen (it stays in the activity log). */
    dismiss: (id) => notificationStore.set((s) => ({ ...s, items: s.items.filter((n) => n.id !== id) })),
    markRead: (id) => notificationStore.set((s) => ({ ...s, items: s.items.map((n) => (n.id === id ? { ...n, unread: false } : n)) })),
};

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
