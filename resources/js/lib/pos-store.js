import { usePage } from '@inertiajs/react';
import { useSyncExternalStore } from 'react';
/**
 * Tiny global stores for the POS frontend. Shop data and settings come from Laravel
 * (see pos-db.js and the shared `settings` prop); only per-device things (cart, language,
 * this counter's terminal ID) are kept in localStorage.
 */
export function createStore(initial, storageKey) {
    let state = initial;
    const listeners = new Set();
    if (storageKey && typeof window !== 'undefined') {
        try {
            const saved = localStorage.getItem(storageKey);
            if (saved) state = { ...initial, ...JSON.parse(saved) };
        } catch {
            /* ignore broken storage */
        }
    }
    const get = () => state;
    const set = (next) => {
        state = typeof next === 'function' ? next(state) : next;
        if (storageKey) localStorage.setItem(storageKey, JSON.stringify(state));
        listeners.forEach((l) => l());
    };
    const subscribe = (l) => {
        listeners.add(l);
        return () => listeners.delete(l);
    };
    const use = () => useSyncExternalStore(subscribe, get, get);
    return { get, set, subscribe, use };
}
export const roleLabels = {
    super_admin: 'Super Admin',
    admin: 'Admin',
};
export const roleStore = createStore({ role: 'super_admin' }, 'pos.role');
/** Logged-in user's role from Laravel; the demo switch is only used when nobody is logged in. */
export function useRole() {
    const demo = roleStore.use().role;
    return usePage().props.auth?.user?.role ?? demo;
}
/**
 * Permission check from Laravel (`auth.permissions`; Super Admin = '*').
 * can('products.create'); can.module('delete') uses the current page's module.
 */
export function useCan() {
    const { permissions = [], module } = usePage().props.auth ?? {};
    const can = (perm) => permissions.includes('*') || permissions.includes(perm);
    can.module = (action) => !module || can(`${module}.${action}`);
    return can;
}
/** Sidebar access: pages this user may open plus the permission check. */
export function useAccess() {
    const can = useCan();
    const auth = usePage().props.auth ?? {};
    return { paths: auth.paths ?? [], customModules: auth.customModules ?? [], can };
}
/* ---------------------------------------------------------------- UI */
export const uiStore = createStore({ language: 'en' }, 'pos.ui');
export const useUi = () => uiStore.use();
export const defaultSettings = {
    storeName: '1$ Shop',
    logoText: '1$',
    logoType: 'text', // 'text' | 'image'
    logoImage: '', // data URL of the uploaded logo (resized to max 256px)
    primaryColor: '#e04a2f',
    primaryColor2: '', // second color = gradient; empty = solid
    currency: 'USD',
    exchangeRates: null, // { PKR: 280, ... } = 1 USD in that currency; null = defaultRates
    taxRate: 8,
    taxInclusive: false,
    serviceCharge: 0,
    defaultPayment: 'cash',
    allowDiscounts: true,
    maxDiscount: 20,
    roundTotals: false,
    holdOrders: true,
    requireCustomer: false,
    autoPrint: true,
    paperSize: '80mm',
    showLogo: true,
    receiptLogoMode: 'site', // 'site' = same as site logo, 'custom' = receiptLogo image, 'none'
    receiptLogo: '',
    receiptFooter: 'Thank you for shopping with us!',
    scanSound: true,
    barcodeScanner: true,
    cashDrawer: true,
    lowStockAlert: 10,
    allowNegativeStock: false,
    // Business details (printed on receipts)
    businessAddress: '',
    businessPhone: '',
    businessEmail: '',
    taxNumber: '',
    receiptHeader: '',
    showTaxBreakdown: true,
    showCashier: true,
    // POS screen
    terminalId: 'POS-1', // which POS counter this browser is; printed on receipts
    posShowImages: true,
    posConfirmClear: true,
};
/** This browser's counter (printed on receipts); every other setting is shop-wide, from the server. */
export const deviceStore = createStore({ terminalId: defaultSettings.terminalId }, 'pos.device');
export const settingsStore = createStore({ ...defaultSettings, ...deviceStore.get() });
/** Load the shop settings Laravel shares with every page (called on start and after each visit). */
export function syncSettings(server) {
    if (server) settingsStore.set({ ...defaultSettings, ...server, ...deviceStore.get() });
}
/** Unsaved edits from the System Settings page, so the whole site previews them live (not persisted). */
export const settingsPreviewStore = createStore({ draft: null });
/** Settings for display: the live preview while editing, otherwise the saved values. */
export function useSettings() {
    const saved = settingsStore.use();
    const { draft } = settingsPreviewStore.use();
    return draft ?? saved;
}
/* ---------------------------------------------------------------- Currency */
export const currencies = [
    { code: 'USD', label: 'US Dollar ($)', symbol: '$' },
    { code: 'PKR', label: 'Pakistani Rupee (Rs)', symbol: 'Rs' },
    { code: 'EUR', label: 'Euro (€)', symbol: '€' },
    { code: 'GBP', label: 'British Pound (£)', symbol: '£' },
    { code: 'AED', label: 'UAE Dirham (د.إ)', symbol: 'AED' },
    { code: 'SAR', label: 'Saudi Riyal (﷼)', symbol: 'SAR' },
];
/**
 * All amounts are STORED in the base currency (USD). They are converted to the currency chosen
 * in System Settings only for display and when the user types an amount (see useCurrency).
 */
export const BASE_CURRENCY = 'USD';
/** Default rates: how much 1 USD is in each currency. Editable in System Settings. */
export const defaultRates = { USD: 1, PKR: 280, EUR: 0.92, GBP: 0.79, AED: 3.67, SAR: 3.75 };
export function rateOf(code, rates) {
    if (code === BASE_CURRENCY) return 1;
    const r = Number(rates?.[code] ?? defaultRates[code]);
    return r > 0 ? r : 1;
}
/**
 * Format a base-currency (USD) amount in the store currency chosen in System Settings.
 * opts.decimals: fixed decimals (default 0); opts.compact: 12000 → "12k".
 */
export function formatMoney(
    value,
    { decimals = 0, compact = false } = {},
    code = settingsStore.get().currency,
    rates = settingsStore.get().exchangeRates,
) {
    const symbol = (currencies.find((c) => c.code === code) ?? currencies[0]).symbol;
    const n = (Number(value) || 0) * rateOf(code, rates);
    const body = compact
        ? (n / 1000).toLocaleString('en-US', { maximumFractionDigits: 1 }) + 'k'
        : n.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
    return symbol.length > 1 ? `${symbol} ${body}` : `${symbol}${body}`;
}
/** Hook version: re-renders the component when the currency setting changes. */
export function useMoney() {
    const { currency, exchangeRates } = useSettings();
    return (value, opts) => formatMoney(value, opts, currency, exchangeRates);
}
/**
 * For money input fields: toDisplay(base) gives the number to show in the field (store currency),
 * toBase(typed) converts what the user typed back to USD for saving.
 */
export function useCurrency() {
    const { currency, exchangeRates } = useSettings();
    const rate = rateOf(currency, exchangeRates);
    const symbol = (currencies.find((c) => c.code === currency) ?? currencies[0]).symbol;
    return {
        code: currency,
        symbol,
        rate,
        toDisplay: (v) => (v === '' || v == null ? '' : Math.round(Number(v) * rate * 100) / 100),
        toBase: (v) => Math.round((Number(v) / rate) * 1e6) / 1e6,
    };
}
/** Black or white text, whichever reads better on the given hex color. */
function contrastText(hex) {
    const n = parseInt(hex.slice(1), 16);
    const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    return (r * 299 + g * 587 + b * 114) / 1000 > 160 ? '#111111' : '#ffffff';
}
/** Push the brand color into the CSS variables every Tailwind `primary` class uses. */
/** Draw the text logo badge (brand color or gradient + text) as a 64px PNG for the browser tab. */
function textBadgeIcon(text, color, color2) {
    const valid = (c) => /^#[0-9a-f]{6}$/i.test(c ?? '');
    const c1 = valid(color) ? color : defaultSettings.primaryColor;
    const canvas = Object.assign(document.createElement('canvas'), { width: 64, height: 64 });
    const ctx = canvas.getContext('2d');
    let fill = c1;
    if (valid(color2)) {
        fill = ctx.createLinearGradient(0, 0, 64, 64);
        fill.addColorStop(0, c1);
        fill.addColorStop(1, color2);
    }
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.roundRect(0, 0, 64, 64, 14);
    ctx.fill();
    const label = (text ?? '').trim().slice(0, 3);
    ctx.fillStyle = contrastText(c1);
    ctx.font = `800 ${label.length > 2 ? 24 : 32}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 32, 34);
    return canvas.toDataURL('image/png');
}
export function applyBranding({ primaryColor, primaryColor2, logoType, logoImage, logoText } = settingsStore.get()) {
    if (typeof document === 'undefined') return;
    // Browser tab icon always mirrors the site logo (browsers keep a stale icon if the <link> is removed).
    let icon = document.querySelector('link[rel="icon"][data-brand]');
    if (!icon) {
        icon = Object.assign(document.createElement('link'), { rel: 'icon' });
        icon.dataset.brand = '';
        document.head.appendChild(icon);
    }
    const href = logoType === 'image' && logoImage ? logoImage : textBadgeIcon(logoText, primaryColor, primaryColor2);
    if (icon.href !== href) icon.href = href;
    const root = document.documentElement;
    const style = root.style;
    // Gradient: solid surfaces (bg-primary) get a gradient; text/borders/charts keep the first color.
    if (/^#[0-9a-f]{6}$/i.test(primaryColor2 ?? '') && /^#[0-9a-f]{6}$/i.test(primaryColor ?? '')) {
        style.setProperty('--primary-2', primaryColor2);
        root.dataset.gradient = '';
    } else {
        style.removeProperty('--primary-2');
        delete root.dataset.gradient;
    }
    if (!/^#[0-9a-f]{6}$/i.test(primaryColor ?? '')) {
        ['--primary', '--primary-foreground', '--ring', '--sidebar-primary', '--sidebar-primary-foreground', '--sidebar-ring'].forEach((v) =>
            style.removeProperty(v),
        );
        return;
    }
    const fg = contrastText(primaryColor);
    style.setProperty('--primary', primaryColor);
    style.setProperty('--primary-foreground', fg);
    style.setProperty('--ring', primaryColor);
    style.setProperty('--sidebar-primary', primaryColor);
    style.setProperty('--sidebar-primary-foreground', fg);
    style.setProperty('--sidebar-ring', primaryColor);
}
export const toastStore = createStore({ items: [] });
export function toast(message, tone = 'success') {
    const id = Date.now() + Math.random();
    toastStore.set((s) => ({ items: [...s.items, { id, message, tone }] }));
    setTimeout(() => toastStore.set((s) => ({ items: s.items.filter((t) => t.id !== id) })), 3200);
}

const newRef = () => Math.floor(1000 + Math.random() * 9000).toString();
// One id per checkout, so a retried "Charge" can never save the same sale twice.
const newUid = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);
const emptyCart = () => ({ ref: newRef(), uid: newUid(), items: [], discount: 0, customer: '', payment: null });

/* ---------------------------------------------------------------- Cart (POS Terminal) */
// items: [{ id, qty }] — product details come from the catalog. Same product = same line, qty grows.
export const cartStore = createStore(emptyCart(), 'pos.cart');
if (!cartStore.get().uid) cartStore.set((c) => ({ ...c, uid: newUid() }));
export const useCart = () => cartStore.use();
export const cart = {
    add: (id, qty = 1) =>
        cartStore.set((c) => {
            const line = c.items.find((i) => i.id === id);
            return {
                ...c,
                items: line ? c.items.map((i) => (i.id === id ? { ...i, qty: i.qty + qty } : i)) : [...c.items, { id, qty }],
            };
        }),
    setQty: (id, qty) =>
        cartStore.set((c) => ({
            ...c,
            items: qty <= 0 ? c.items.filter((i) => i.id !== id) : c.items.map((i) => (i.id === id ? { ...i, qty } : i)),
        })),
    remove: (id) => cartStore.set((c) => ({ ...c, items: c.items.filter((i) => i.id !== id) })),
    patch: (data) => cartStore.set((c) => ({ ...c, ...data })),
    clear: () => cartStore.set(emptyCart()),
    load: (order) =>
        cartStore.set({
            ...emptyCart(),
            ref: order.ref,
            items: order.items,
            discount: order.discount,
            customer: order.customer ?? '',
            payment: order.payment,
        }),
    /**
     * Load a completed sale to correct it on the POS. `editing` keeps what the server will keep:
     * sold prices of lines already on the sale, its discount, tax and service rates, and the
     * quantities already taken from stock (they count as available while editing).
     */
    edit: (order) =>
        cartStore.set({
            ...emptyCart(),
            ref: order.ref,
            items: order.items.filter((i) => i.productId).map((i) => ({ id: i.productId, qty: i.qty })),
            discount: order.discountPct,
            customer: order.customer ?? '',
            payment: order.payment,
            editing: {
                id: order.id,
                invoiceNo: order.invoiceNo,
                total: order.total,
                rates: { serviceCharge: order.serviceRate, taxRate: order.taxRate, taxInclusive: order.taxInclusive },
                prices: Object.fromEntries(order.items.filter((i) => i.productId).map((i) => [i.productId, i.price])),
                sold: Object.fromEntries(order.items.filter((i) => i.productId).map((i) => [i.productId, i.qty])),
            },
        }),
};
/** Bill totals using the money rules in settings (service, tax inclusive/exclusive, rounding). */
export function cartTotals(lines, discountPct, s) {
    const subtotal = lines.reduce((sum, l) => sum + l.price * l.qty, 0);
    const discount = (subtotal * Math.min(100, Math.max(0, discountPct || 0))) / 100;
    const net = subtotal - discount;
    const service = (net * (s.serviceCharge || 0)) / 100;
    const rate = s.taxRate || 0;
    const tax = s.taxInclusive ? (net * rate) / (100 + rate) : (net * rate) / 100;
    let total = net + service + (s.taxInclusive ? 0 : tax);
    if (s.roundTotals) total = Math.round(total * 20) / 20;
    const round2 = (v) => Math.round(v * 100) / 100;
    return {
        subtotal: round2(subtotal),
        discount: round2(discount),
        service: round2(service),
        tax: round2(tax),
        total: round2(total),
        count: lines.reduce((n, l) => n + l.qty, 0),
    };
}

export const localDate = (d = new Date()) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
