import AppLogoIcon from '@/components/app/app-logo-icon';
import { ReceiptFrame } from '@/components/pos/kit';
import { useAppearance } from '@/hooks/use-appearance';
import AppLayout from '@/layouts/app-layout';
import { languages, setLanguage } from '@/lib/i18n';
import { api } from '@/lib/pos-db';
import {
    applyBranding,
    BASE_CURRENCY,
    currencies,
    defaultRates,
    defaultSettings,
    deviceStore,
    settingsPreviewStore,
    settingsStore,
    syncSettings,
    toast,
    useRole,
    useUi,
} from '@/lib/pos-store';
import { sampleOrder } from '@/lib/receipt';
import { cn } from '@/lib/utils';
import { Head, Link } from '@inertiajs/react';
import {
    Building2,
    Check,
    ImageUp,
    MonitorSmartphone,
    Palette,
    PanelLeft,
    Receipt,
    RotateCcw,
    ScanBarcode,
    ShieldAlert,
    ShoppingBag,
    Store,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

const solidPresets = [
    { name: 'Classic Orange', value: '#e04a2f' },
    { name: 'Indigo', value: '#6366f1' },
    { name: 'Violet', value: '#8b5cf6' },
    { name: 'Fuchsia', value: '#d946ef' },
    { name: 'Rose', value: '#f43f5e' },
    { name: 'Coral', value: '#ff6b6b' },
    { name: 'Amber', value: '#f59e0b' },
    { name: 'Lime', value: '#65a30d' },
    { name: 'Emerald', value: '#10b981' },
    { name: 'Green', value: '#16a34a' },
    { name: 'Teal', value: '#0d9488' },
    { name: 'Cyan', value: '#06b6d4' },
    { name: 'Sky', value: '#0ea5e9' },
    { name: 'Blue', value: '#2563eb' },
    { name: 'Navy', value: '#1e3a8a' },
    { name: 'Slate', value: '#334155' },
];
const gradientPresets = [
    { name: 'Sunset', from: '#f97316', to: '#db2777' },
    { name: 'Ocean', from: '#2563eb', to: '#06b6d4' },
    { name: 'Aurora', from: '#10b981', to: '#3b82f6' },
    { name: 'Royal', from: '#7c3aed', to: '#db2777' },
    { name: 'Mango', from: '#f59e0b', to: '#ef4444' },
    { name: 'Forest', from: '#16a34a', to: '#0d9488' },
    { name: 'Midnight', from: '#1e293b', to: '#6366f1' },
    { name: 'Berry', from: '#be185d', to: '#7c3aed' },
    { name: 'Peach', from: '#fb7185', to: '#fb923c' },
    { name: 'Lagoon', from: '#0ea5e9', to: '#10b981' },
    { name: 'Galaxy', from: '#4f46e5', to: '#c026d3' },
    { name: 'Fire', from: '#dc2626', to: '#f97316' },
];
const LOGO_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml', 'image/gif'];
const LOGO_MAX_BYTES = 2 * 1024 * 1024;
/** Read an image file and shrink it to fit 256×256 (keeps transparency), returned as a PNG data URL. */
function resizeLogo(file, max = 256) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error('Could not read the file'));
        reader.onload = () => {
            const img = new Image();
            img.onerror = () => reject(new Error('This file is not a valid image'));
            img.onload = () => {
                const w = img.naturalWidth || max;
                const h = img.naturalHeight || max;
                const scale = Math.min(1, max / Math.max(w, h));
                const canvas = document.createElement('canvas');
                canvas.width = Math.max(1, Math.round(w * scale));
                canvas.height = Math.max(1, Math.round(h * scale));
                canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
                resolve(canvas.toDataURL('image/png'));
            };
            img.src = reader.result;
        };
        reader.readAsDataURL(file);
    });
}
const isHex = (v) => /^#[0-9a-f]{6}$/i.test(v);
const inputCls =
    'h-10 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/25 disabled:cursor-not-allowed disabled:opacity-50';

function Switch({ checked, onChange }) {
    return (
        <button
            type="button"
            role="switch"
            aria-checked={checked}
            onClick={() => onChange(!checked)}
            className={cn('relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors', checked ? 'bg-primary' : 'bg-input')}
        >
            <span
                className={cn(
                    'inline-block size-5 rounded-full bg-white shadow transition-transform',
                    checked ? 'translate-x-[22px] rtl:-translate-x-[22px]' : 'translate-x-0.5 rtl:-translate-x-0.5',
                )}
            />
        </button>
    );
}
function Section({ icon: Icon, title, description, children, className }) {
    return (
        <section className={cn('border-border bg-card rounded-xl border p-5', className)}>
            <h2 className="text-foreground flex flex-wrap items-center gap-2 text-base font-semibold">
                <Icon className="text-primary size-4" />
                {title}
            </h2>
            {description && <p className="text-muted-foreground mt-0.5 text-sm">{description}</p>}
            <div className="mt-4 space-y-4">{children}</div>
        </section>
    );
}
function Field({ label, hint, children, inline }) {
    return (
        <div className={cn(inline ? 'flex items-center justify-between gap-4' : 'space-y-1.5')}>
            <div className="min-w-0">
                <p className="text-foreground text-sm font-medium">{label}</p>
                {hint && <p className="text-muted-foreground text-xs">{hint}</p>}
            </div>
            {children}
        </div>
    );
}
function Choice({ options, value, onChange, capitalize }) {
    return (
        <div className="grid grid-cols-3 gap-2">
            {options.map((o) => (
                <button
                    key={o}
                    type="button"
                    onClick={() => onChange(o)}
                    className={cn(
                        'h-10 rounded-full border text-sm font-medium transition',
                        capitalize && 'capitalize',
                        value === o ? 'border-primary bg-primary text-primary-foreground' : 'border-border text-foreground/80 hover:bg-accent',
                    )}
                >
                    {o}
                </button>
            ))}
        </div>
    );
}

function Swatch({ name, background, active, onClick }) {
    return (
        <button
            type="button"
            title={name}
            aria-label={name}
            aria-pressed={active}
            onClick={onClick}
            className={cn(
                'ring-offset-background flex size-9 items-center justify-center rounded-full text-white shadow-sm transition hover:scale-110',
                active && 'ring-foreground ring-2 ring-offset-2',
            )}
            style={{ background }}
        >
            {active && <Check className="size-4 drop-shadow" />}
        </button>
    );
}
function ColorInput({ value, ok, onChange, label }) {
    return (
        <span className="flex items-center gap-2">
            <input
                type="color"
                aria-label={label}
                value={ok && value ? value : '#000000'}
                onChange={(e) => onChange(e.target.value)}
                className="border-border size-9 cursor-pointer rounded-full border bg-transparent p-0.5"
            />
            <input
                aria-label={`${label} hex code`}
                className={cn(inputCls, 'w-28 font-mono uppercase', !ok && 'border-destructive')}
                value={value}
                maxLength={7}
                onChange={(e) => onChange(e.target.value)}
            />
        </span>
    );
}

export default function SystemSettings() {
    const role = useRole();
    return (
        <AppLayout>
            <Head title="System Settings" />
            {role === 'super_admin' ? <SettingsForm /> : <NoAccess />}
        </AppLayout>
    );
}

function NoAccess() {
    return (
        <div className="border-border bg-card flex flex-col items-center rounded-xl border border-dashed px-6 py-20 text-center">
            <span className="bg-accent text-primary flex size-14 items-center justify-center rounded-xl">
                <ShieldAlert className="size-7" />
            </span>
            <h1 className="mt-5 text-xl font-bold">Super Admin only</h1>
            <p className="text-muted-foreground mt-2 max-w-sm text-sm">Settings can only be changed by the Super Admin.</p>
            <Link href="/menu" className="bg-primary text-primary-foreground mt-6 rounded-xl px-5 py-2.5 text-sm font-semibold">
                Back
            </Link>
        </div>
    );
}

function SettingsForm() {
    const saved = settingsStore.use(); // saved values, not the preview
    const [draft, setDraft] = useState(saved);
    const set = (key, value) => setDraft((d) => ({ ...d, [key]: value }));
    const dirty = JSON.stringify(draft) !== JSON.stringify(saved);
    const num = (v, min = 0, max = 100) => Math.min(max, Math.max(min, Number(v) || 0));
    const nameOk = draft.storeName.trim().length > 0;
    const colorOk = isHex(draft.primaryColor);
    const color2Ok = !draft.primaryColor2 || isHex(draft.primaryColor2);
    const rateValue = draft.exchangeRates?.[draft.currency] ?? defaultRates[draft.currency];
    const rateOk = draft.currency === BASE_CURRENCY || Number(rateValue) > 0;
    const setRate = (v) => set('exchangeRates', { ...defaultRates, ...draft.exchangeRates, [draft.currency]: v === '' ? '' : Number(v) });

    // Live-preview the brand color while editing; restore the saved one when leaving unsaved.
    useEffect(() => {
        if (colorOk && color2Ok) applyBranding(draft);
    }, [draft.primaryColor, draft.primaryColor2, draft.logoType, draft.logoImage, draft.logoText, colorOk, color2Ok]); // eslint-disable-line react-hooks/exhaustive-deps
    // Preview logo, name and currency across the site while editing; drop the preview when leaving.
    useEffect(() => {
        settingsPreviewStore.set({ draft });
    }, [draft]);
    useEffect(
        () => () => {
            settingsPreviewStore.set({ draft: null });
            applyBranding(settingsStore.get());
        },
        [],
    );

    const [saving, setSaving] = useState(false);
    const save = async () => {
        if (!nameOk || !colorOk || !color2Ok) return toast('Fix the highlighted fields first', 'error');
        if (draft.logoType === 'image' && !draft.logoImage) return toast('Upload a logo image or switch the logo to Text', 'error');
        if (!rateOk) return toast('Enter a valid exchange rate above 0', 'error');
        if (!draft.terminalId?.trim()) return toast('Enter the POS terminal ID', 'error');
        const next = { ...draft, storeName: draft.storeName.trim(), logoText: draft.logoText.trim(), terminalId: draft.terminalId.trim() };
        // Shop-wide settings are saved in the database; the terminal ID belongs to this browser only.
        const { terminalId, ...shop } = next;
        setSaving(true);
        try {
            const server = await api('PUT', '/data/settings', shop);
            deviceStore.set({ terminalId });
            syncSettings(server);
        } catch (err) {
            return toast(err.message, 'error');
        } finally {
            setSaving(false);
        }
        setDraft(next);
        document.title = `Settings - ${next.storeName}`;
        toast('Settings saved');
    };
    const fileRef = useRef(null);
    const receiptFileRef = useRef(null);
    const onReceiptLogo = async (e) => {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file) return;
        if (!LOGO_TYPES.includes(file.type)) return toast('Use a PNG, JPG, WEBP, SVG or GIF image', 'error');
        if (file.size > LOGO_MAX_BYTES) return toast('Image must be 2 MB or smaller', 'error');
        try {
            set('receiptLogo', await resizeLogo(file));
        } catch (err) {
            toast(err.message, 'error');
        }
    };
    const [uploading, setUploading] = useState(false);
    const onLogoFile = async (e) => {
        const file = e.target.files?.[0];
        e.target.value = ''; // allow picking the same file again
        if (!file) return;
        if (!LOGO_TYPES.includes(file.type)) return toast('Use a PNG, JPG, WEBP, SVG or GIF image', 'error');
        if (file.size > LOGO_MAX_BYTES) return toast('Image must be 2 MB or smaller', 'error');
        setUploading(true);
        try {
            const logoImage = await resizeLogo(file);
            setDraft((d) => ({ ...d, logoType: 'image', logoImage }));
        } catch (err) {
            toast(err.message, 'error');
        } finally {
            setUploading(false);
        }
    };
    const reset = () => {
        setDraft(defaultSettings);
        toast('Defaults restored — press Save to apply', 'info');
    };

    return (
        <>
            <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                    <h1 className="text-2xl font-bold tracking-tight">System Settings</h1>
                    <p className="text-muted-foreground mt-1 text-sm">Changes here apply across the whole site.</p>
                </div>
                <div className="flex gap-3">
                    <button
                        type="button"
                        onClick={reset}
                        className="border-border text-foreground hover:bg-accent flex h-11 items-center gap-2 rounded-xl border px-4 text-sm font-semibold transition"
                    >
                        <RotateCcw className="size-4" /> Reset
                    </button>
                    <button
                        type="button"
                        onClick={save}
                        disabled={!dirty || saving}
                        className="bg-primary text-primary-foreground hover:bg-primary/90 h-11 rounded-xl px-6 text-sm font-bold transition disabled:opacity-50"
                    >
                        Save changes
                    </button>
                </div>
            </div>

            <div className="mt-6 grid items-start gap-5 lg:grid-cols-2">
                <Section icon={Palette} title="Branding" description="Site name, logo and colors shown on every screen." className="lg:col-span-2">
                    <Field label="Site name" hint="Shown in the sidebar, login page, browser tab and receipts">
                        <input
                            className={cn(inputCls, !nameOk && 'border-destructive')}
                            value={draft.storeName}
                            maxLength={40}
                            onChange={(e) => set('storeName', e.target.value)}
                        />
                    </Field>
                    <Field label="Logo" hint="Shown next to the site name on every page">
                        <div className="flex flex-wrap items-center gap-4">
                            <AppLogoIcon settings={draft} className="size-14 text-lg" />
                            <div className="grid w-48 grid-cols-2 gap-2">
                                {['text', 'image'].map((type) => (
                                    <button
                                        key={type}
                                        type="button"
                                        onClick={() => set('logoType', type)}
                                        className={cn(
                                            'h-10 rounded-full border text-sm font-medium capitalize transition',
                                            draft.logoType === type
                                                ? 'border-primary bg-primary text-primary-foreground'
                                                : 'border-border text-foreground/80 hover:bg-accent',
                                        )}
                                    >
                                        {type}
                                    </button>
                                ))}
                            </div>
                            {draft.logoType === 'text' ? (
                                <input
                                    aria-label="Logo text"
                                    placeholder="Up to 3 characters"
                                    className={cn(inputCls, 'w-44')}
                                    value={draft.logoText}
                                    maxLength={3}
                                    onChange={(e) => set('logoText', e.target.value)}
                                />
                            ) : (
                                <div className="flex flex-wrap items-center gap-2">
                                    <input ref={fileRef} type="file" accept={LOGO_TYPES.join(',')} className="hidden" onChange={onLogoFile} />
                                    <button
                                        type="button"
                                        disabled={uploading}
                                        onClick={() => fileRef.current?.click()}
                                        className="border-border hover:bg-accent flex h-10 items-center gap-2 rounded-lg border px-3 text-sm font-medium disabled:opacity-50"
                                    >
                                        <ImageUp className="size-4" />
                                        {uploading ? 'Processing…' : draft.logoImage ? 'Change image' : 'Upload image'}
                                    </button>
                                    {draft.logoImage && (
                                        <button
                                            type="button"
                                            onClick={() => setDraft((d) => ({ ...d, logoImage: '', logoType: 'text' }))}
                                            className="text-destructive text-sm hover:underline"
                                        >
                                            Remove
                                        </button>
                                    )}
                                    <p className="text-muted-foreground w-full text-xs">
                                        PNG, JPG, WEBP, SVG or GIF · max 2 MB · square images look best
                                    </p>
                                </div>
                            )}
                        </div>
                    </Field>
                    <Field label="Solid colors" hint="Used for buttons, links, switches, charts and highlights">
                        <div className="flex flex-wrap items-center gap-2">
                            {solidPresets.map((c) => (
                                <Swatch
                                    key={c.value}
                                    name={c.name}
                                    background={c.value}
                                    active={!draft.primaryColor2 && draft.primaryColor.toLowerCase() === c.value}
                                    onClick={() => setDraft((d) => ({ ...d, primaryColor: c.value, primaryColor2: '' }))}
                                />
                            ))}
                        </div>
                    </Field>
                    <Field label="Gradient colors" hint="Buttons and highlights blend from the first color to the second">
                        <div className="flex flex-wrap items-center gap-2">
                            {gradientPresets.map((g) => (
                                <Swatch
                                    key={g.name}
                                    name={g.name}
                                    background={`linear-gradient(135deg, ${g.from}, ${g.to})`}
                                    active={draft.primaryColor.toLowerCase() === g.from && draft.primaryColor2.toLowerCase() === g.to}
                                    onClick={() => setDraft((d) => ({ ...d, primaryColor: g.from, primaryColor2: g.to }))}
                                />
                            ))}
                        </div>
                    </Field>
                    <Field label="Custom color">
                        <div className="flex flex-wrap items-center gap-2">
                            <ColorInput value={draft.primaryColor} ok={colorOk} onChange={(v) => set('primaryColor', v)} label="First color" />
                            <span className="text-muted-foreground text-sm">→</span>
                            {draft.primaryColor2 ? (
                                <>
                                    <ColorInput
                                        value={draft.primaryColor2}
                                        ok={color2Ok}
                                        onChange={(v) => set('primaryColor2', v)}
                                        label="Second color"
                                    />
                                    <button
                                        type="button"
                                        onClick={() => set('primaryColor2', '')}
                                        className="text-muted-foreground hover:text-foreground text-sm underline"
                                    >
                                        Make solid
                                    </button>
                                </>
                            ) : (
                                <button
                                    type="button"
                                    onClick={() => set('primaryColor2', '#06b6d4')}
                                    className="border-border hover:bg-accent rounded-lg border px-3 py-2 text-sm font-medium"
                                >
                                    + Add gradient
                                </button>
                            )}
                        </div>
                    </Field>
                    <div className="border-border bg-background flex flex-wrap items-center gap-3 rounded-xl border p-4">
                        <AppLogoIcon settings={draft} className="size-9" />
                        <span className="font-extrabold tracking-tight uppercase">{draft.storeName || '—'}</span>
                        <span className="bg-primary text-primary-foreground ms-auto rounded-lg px-4 py-2 text-sm font-semibold">Button preview</span>
                        <Switch checked onChange={() => {}} />
                    </div>
                </Section>

                <Section icon={Building2} title="Business details" description="Printed on receipts and invoices.">
                    <Field label="Address">
                        <input
                            className={inputCls}
                            maxLength={120}
                            placeholder="Shop 12, Main Market"
                            value={draft.businessAddress}
                            onChange={(e) => set('businessAddress', e.target.value)}
                        />
                    </Field>
                    <div className="grid gap-3 sm:grid-cols-2">
                        <Field label="Phone">
                            <input
                                type="tel"
                                className={inputCls}
                                maxLength={30}
                                value={draft.businessPhone}
                                onChange={(e) => set('businessPhone', e.target.value)}
                            />
                        </Field>
                        <Field label="Email">
                            <input
                                type="email"
                                className={inputCls}
                                maxLength={80}
                                value={draft.businessEmail}
                                onChange={(e) => set('businessEmail', e.target.value)}
                            />
                        </Field>
                    </div>
                    <Field label="Tax number" hint="NTN / VAT / GST registration">
                        <input className={inputCls} maxLength={40} value={draft.taxNumber} onChange={(e) => set('taxNumber', e.target.value)} />
                    </Field>
                </Section>

                <Section icon={Store} title="Store & tax">
                    <Field label="Currency" hint="All prices on the site are converted to and shown in this currency">
                        <select className={inputCls} value={draft.currency} onChange={(e) => set('currency', e.target.value)}>
                            {currencies.map((c) => (
                                <option key={c.code} value={c.code}>
                                    {c.label}
                                </option>
                            ))}
                        </select>
                    </Field>
                    {draft.currency !== BASE_CURRENCY && (
                        <Field label={`Exchange rate: 1 USD = ? ${draft.currency}`} hint="Prices are saved in USD and converted with this rate">
                            <input
                                type="number"
                                min={0}
                                step="0.0001"
                                className={cn(inputCls, !rateOk && 'border-destructive')}
                                value={rateValue}
                                onChange={(e) => setRate(e.target.value)}
                            />
                        </Field>
                    )}
                    <div className="grid grid-cols-2 gap-3">
                        <Field label="Tax rate (%)">
                            <input
                                type="number"
                                min={0}
                                max={100}
                                step="0.5"
                                className={inputCls}
                                value={draft.taxRate}
                                onChange={(e) => set('taxRate', num(e.target.value))}
                            />
                        </Field>
                        <Field label="Service (%)">
                            <input
                                type="number"
                                min={0}
                                max={100}
                                className={inputCls}
                                value={draft.serviceCharge}
                                onChange={(e) => set('serviceCharge', num(e.target.value))}
                            />
                        </Field>
                    </div>
                    <Field label="Prices include tax" hint="Tax is already part of product prices" inline>
                        <Switch checked={draft.taxInclusive} onChange={(v) => set('taxInclusive', v)} />
                    </Field>
                </Section>

                <Section icon={ShoppingBag} title="Checkout">
                    <Field label="Default payment method">
                        <Choice
                            options={['cash', 'card', 'wallet']}
                            value={draft.defaultPayment}
                            onChange={(v) => set('defaultPayment', v)}
                            capitalize
                        />
                    </Field>
                    <Field label="Allow holding orders" hint="Park a sale and resume it later" inline>
                        <Switch checked={draft.holdOrders} onChange={(v) => set('holdOrders', v)} />
                    </Field>
                    <>
                        <Field label="Allow discounts" hint="Cashiers can discount the bill" inline>
                            <Switch checked={draft.allowDiscounts} onChange={(v) => set('allowDiscounts', v)} />
                        </Field>
                        {draft.allowDiscounts && (
                            <Field label="Maximum discount (%)" hint="Cashiers cannot give more than this">
                                <input
                                    type="number"
                                    min={0}
                                    max={100}
                                    className={inputCls}
                                    value={draft.maxDiscount}
                                    onChange={(e) => set('maxDiscount', num(e.target.value))}
                                />
                            </Field>
                        )}
                        <Field label="Round totals" hint="Round to the nearest 0.05" inline>
                            <Switch checked={draft.roundTotals} onChange={(v) => set('roundTotals', v)} />
                        </Field>
                        <Field label="Require customer" hint="A customer name is needed for every sale" inline>
                            <Switch checked={draft.requireCustomer} onChange={(v) => set('requireCustomer', v)} />
                        </Field>
                    </>
                </Section>

                <Section icon={Receipt} title="Receipt">
                    <Field label="Print receipt automatically" hint="After each completed sale" inline>
                        <Switch checked={draft.autoPrint} onChange={(v) => set('autoPrint', v)} />
                    </Field>
                    <Field label="Paper size" hint="Match your receipt printer">
                        <Choice options={['58mm', '80mm', 'A4']} value={draft.paperSize} onChange={(v) => set('paperSize', v)} />
                    </Field>
                    <Field label="Show cashier name" inline>
                        <Switch checked={draft.showCashier} onChange={(v) => set('showCashier', v)} />
                    </Field>
                    <>
                        <Field label="Receipt logo" hint="Printed at the top of every receipt">
                            <Choice
                                options={['site', 'custom', 'none']}
                                value={draft.receiptLogoMode ?? 'site'}
                                onChange={(v) => set('receiptLogoMode', v)}
                                capitalize
                            />
                        </Field>
                        {draft.receiptLogoMode === 'custom' && (
                            <div className="flex flex-wrap items-center gap-3">
                                {draft.receiptLogo ? (
                                    <img src={draft.receiptLogo} alt="" className="size-14 rounded-md border bg-white object-contain" />
                                ) : (
                                    <span className="text-muted-foreground text-xs">No receipt logo yet.</span>
                                )}
                                <input ref={receiptFileRef} type="file" accept={LOGO_TYPES.join(',')} className="hidden" onChange={onReceiptLogo} />
                                <button
                                    type="button"
                                    onClick={() => receiptFileRef.current?.click()}
                                    className="border-border hover:bg-accent flex h-9 items-center gap-2 rounded-lg border px-3 text-sm font-medium"
                                >
                                    <ImageUp className="size-4" /> {draft.receiptLogo ? 'Change' : 'Upload'}
                                </button>
                                <p className="text-muted-foreground w-full text-xs">Black & white logos print best on thermal paper.</p>
                            </div>
                        )}
                        <Field label="Show tax breakdown" inline>
                            <Switch checked={draft.showTaxBreakdown} onChange={(v) => set('showTaxBreakdown', v)} />
                        </Field>
                        <Field label="Header line" hint="e.g. Open daily 9am – 10pm">
                            <input
                                className={inputCls}
                                maxLength={60}
                                value={draft.receiptHeader}
                                onChange={(e) => set('receiptHeader', e.target.value)}
                            />
                        </Field>
                        <Field label="Footer message">
                            <textarea
                                rows={2}
                                maxLength={160}
                                className={cn(inputCls, 'h-auto py-2')}
                                value={draft.receiptFooter}
                                onChange={(e) => set('receiptFooter', e.target.value)}
                            />
                        </Field>
                    </>
                </Section>

                <Section icon={Receipt} title="Receipt preview" description="How a printed receipt looks with these settings.">
                    <ReceiptFrame order={sampleOrder} settings={draft} />
                </Section>

                <Section icon={ScanBarcode} title="Hardware & stock">
                    <Field label="Barcode scanner" hint="Add items by scanning" inline>
                        <Switch checked={draft.barcodeScanner} onChange={(v) => set('barcodeScanner', v)} />
                    </Field>
                    <Field label="Beep on scan" inline>
                        <Switch checked={draft.scanSound} onChange={(v) => set('scanSound', v)} />
                    </Field>
                    <Field label="Open cash drawer" hint="On cash payments" inline>
                        <Switch checked={draft.cashDrawer} onChange={(v) => set('cashDrawer', v)} />
                    </Field>
                    <Field label="Low stock alert at" hint="Warn when quantity falls to this number">
                        <input
                            type="number"
                            min={0}
                            max={10000}
                            className={inputCls}
                            value={draft.lowStockAlert}
                            onChange={(e) => set('lowStockAlert', num(e.target.value, 0, 10000))}
                        />
                    </Field>
                    <Field label="Allow selling out-of-stock items" inline>
                        <Switch checked={draft.allowNegativeStock} onChange={(v) => set('allowNegativeStock', v)} />
                    </Field>
                </Section>

                <Section icon={MonitorSmartphone} title="POS screen">
                    <Field label="POS terminal ID" hint="Printed on receipts. Give each POS counter in the shop its own ID (e.g. POS-1, POS-2)">
                        <input
                            className={cn(inputCls, !draft.terminalId?.trim() && 'border-destructive')}
                            maxLength={20}
                            value={draft.terminalId ?? ''}
                            onChange={(e) => set('terminalId', e.target.value)}
                        />
                    </Field>
                    <Field label="Show product images" hint="Turn off for a compact product grid" inline>
                        <Switch checked={draft.posShowImages} onChange={(v) => set('posShowImages', v)} />
                    </Field>
                    <Field label="Confirm before clearing a sale" inline>
                        <Switch checked={draft.posConfirmClear} onChange={(v) => set('posConfirmClear', v)} />
                    </Field>
                </Section>

                <InterfaceSection />
            </div>
        </>
    );
}

/** Personal screen preferences: apply instantly, no Save needed. */
function InterfaceSection() {
    const ui = useUi();
    const { appearance, updateAppearance } = useAppearance();
    return (
        <Section icon={PanelLeft} title="Interface" description="Applies right away on this device.">
            <Field label="Theme">
                <Choice options={['light', 'dark', 'system']} value={appearance} onChange={updateAppearance} capitalize />
            </Field>
            <Field label="Language">
                <select className={inputCls} value={ui.language} onChange={(e) => setLanguage(e.target.value)}>
                    {languages.map((l) => (
                        <option key={l.code} value={l.code}>
                            {l.label}
                        </option>
                    ))}
                </select>
            </Field>
        </Section>
    );
}
