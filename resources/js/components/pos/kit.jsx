/**
 * Shared building blocks for the POS admin pages: header, table, form dialog, stats, and a
 * generic list/add/edit/delete page (CrudPage) for simple collections.
 */
import AppLayout from '@/layouts/app-layout';
import { toast, useCan } from '@/lib/pos-store';
import { receiptHtml } from '@/lib/receipt';
import { cn } from '@/lib/utils';
import { Head } from '@inertiajs/react';
import * as Dialog from '@radix-ui/react-dialog';
import { Inbox, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { useMemo, useState } from 'react';

export const inputCls =
    'h-10 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/25 disabled:opacity-60';
export const btn = {
    primary:
        'inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground transition hover:bg-primary/90 disabled:opacity-50',
    outline:
        'inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-border px-4 text-sm font-medium transition hover:bg-accent disabled:opacity-50',
    icon: 'inline-flex size-8 items-center justify-center rounded-md text-muted-foreground transition hover:bg-accent hover:text-foreground',
    danger: 'inline-flex size-8 items-center justify-center rounded-md text-muted-foreground transition hover:bg-destructive/10 hover:text-destructive',
};

export function Page({ title, description, actions, children }) {
    return (
        <AppLayout>
            <Head title={title} />
            <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                    <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
                    {description && <p className="text-muted-foreground mt-1 text-sm">{description}</p>}
                </div>
                {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
            </div>
            <div className="mt-6">{children}</div>
        </AppLayout>
    );
}

export function Card({ className, children }) {
    return <section className={cn('border-border bg-card rounded-xl border', className)}>{children}</section>;
}

export function Stats({ items }) {
    return (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {items.map((s) => (
                <Card key={s.label} className="p-4">
                    <p className="text-muted-foreground text-sm">{s.label}</p>
                    <p className={cn('mt-1 text-2xl font-bold', s.tone)}>{s.value}</p>
                    {s.hint && <p className="text-muted-foreground mt-0.5 text-xs">{s.hint}</p>}
                </Card>
            ))}
        </div>
    );
}

export function SearchBox({ value, onChange, placeholder = 'Search…', className }) {
    return (
        <div className={cn('relative', className)}>
            <Search className="text-muted-foreground pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2" />
            <input
                type="search"
                value={value}
                onChange={(e) => onChange(e.target.value)}
                placeholder={placeholder}
                className={cn(inputCls, 'ps-9')}
            />
        </div>
    );
}

export function Empty({ children = 'Nothing here yet' }) {
    return (
        <div className="text-muted-foreground flex flex-col items-center gap-2 py-14 text-center text-sm">
            <Inbox className="size-8 opacity-40" />
            {children}
        </div>
    );
}

/** Responsive table: columns = [{ key, label, render?, className?, align? }]. */
export function Table({ columns, rows, empty, rowKey = (r) => r.id }) {
    if (!rows.length) return <Empty>{empty}</Empty>;
    return (
        <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
                <thead>
                    <tr className="border-border text-muted-foreground border-b text-start text-xs tracking-wider uppercase">
                        {columns.map((c) => (
                            <th key={c.key} className={cn('px-4 py-3 font-medium', c.align === 'end' ? 'text-end' : 'text-start', c.className)}>
                                {c.label}
                            </th>
                        ))}
                    </tr>
                </thead>
                <tbody className="divide-border divide-y">
                    {rows.map((r) => (
                        <tr key={rowKey(r)} className="hover:bg-muted/40">
                            {columns.map((c) => (
                                <td key={c.key} className={cn('px-4 py-3 align-middle', c.align === 'end' && 'text-end', c.className)}>
                                    {c.render ? c.render(r) : r[c.key]}
                                </td>
                            ))}
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}

export function Modal({ open, onOpenChange, title, children, wide }) {
    return (
        <Dialog.Root open={open} onOpenChange={onOpenChange}>
            <Dialog.Portal>
                <Dialog.Overlay className="data-[state=open]:animate-in data-[state=open]:fade-in-0 fixed inset-0 z-50 bg-black/60" />
                <Dialog.Content
                    aria-describedby={undefined}
                    className={cn(
                        'border-border bg-background data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95 fixed top-1/2 left-1/2 z-50 flex max-h-[90dvh] w-[calc(100%-2rem)] -translate-x-1/2 -translate-y-1/2 flex-col rounded-xl border shadow-lg',
                        wide ? 'max-w-2xl' : 'max-w-lg',
                    )}
                >
                    <div className="border-border flex items-center justify-between border-b px-5 py-4">
                        <Dialog.Title className="font-semibold">{title}</Dialog.Title>
                        <Dialog.Close className={btn.icon} aria-label="Close">
                            <X className="size-4" />
                        </Dialog.Close>
                    </div>
                    <div className="pos-scroll overflow-y-auto p-5">{children}</div>
                </Dialog.Content>
            </Dialog.Portal>
        </Dialog.Root>
    );
}

export function Field({ label, hint, children, className }) {
    return (
        <label className={cn('block space-y-1.5', className)}>
            <span className="text-sm font-medium">{label}</span>
            {children}
            {hint && <span className="text-muted-foreground block text-xs">{hint}</span>}
        </label>
    );
}

/**
 * Schema-driven form. fields = [{ name, label, type: text|number|email|tel|select|textarea|date, required?, options?, min?, step?, full? }].
 */
export function SchemaForm({ fields, initial, onSubmit, submitLabel = 'Save' }) {
    const [data, setData] = useState(() => Object.fromEntries(fields.map((f) => [f.name, initial?.[f.name] ?? f.default ?? ''])));
    const set = (k, v) => setData((d) => ({ ...d, [k]: v }));
    const submit = (e) => {
        e.preventDefault();
        for (const f of fields) {
            const v = data[f.name];
            if (f.required && (v === '' || v === null || v === undefined)) return toast(`${f.label} is required`, 'error');
            if (f.type === 'number' && v !== '' && (Number.isNaN(Number(v)) || (f.min !== undefined && Number(v) < f.min)))
                return toast(`${f.label} must be ${f.min !== undefined ? `at least ${f.min}` : 'a number'}`, 'error');
        }
        const clean = Object.fromEntries(
            fields.map((f) => [
                f.name,
                f.type === 'number'
                    ? data[f.name] === ''
                        ? null
                        : Number(data[f.name])
                    : typeof data[f.name] === 'string'
                      ? data[f.name].trim()
                      : data[f.name],
            ]),
        );
        onSubmit(clean);
    };
    return (
        <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
            {fields.map((f) => (
                <Field
                    key={f.name}
                    label={f.label + (f.required ? ' *' : '')}
                    hint={f.hint}
                    className={f.full || f.type === 'textarea' ? 'sm:col-span-2' : ''}
                >
                    {f.type === 'select' ? (
                        <select className={inputCls} value={data[f.name]} onChange={(e) => set(f.name, e.target.value)}>
                            {!f.required && <option value="">—</option>}
                            {f.options.map((o) => (
                                <option key={o.value} value={o.value}>
                                    {o.label}
                                </option>
                            ))}
                        </select>
                    ) : f.type === 'textarea' ? (
                        <textarea
                            rows={3}
                            maxLength={500}
                            className={cn(inputCls, 'h-auto py-2')}
                            value={data[f.name]}
                            onChange={(e) => set(f.name, e.target.value)}
                        />
                    ) : (
                        <input
                            type={f.type ?? 'text'}
                            min={f.min}
                            step={f.step ?? (f.type === 'number' ? 'any' : undefined)}
                            maxLength={f.type === 'number' || f.type === 'date' ? undefined : 120}
                            className={inputCls}
                            value={data[f.name]}
                            onChange={(e) => set(f.name, e.target.value)}
                        />
                    )}
                </Field>
            ))}
            <div className="flex justify-end sm:col-span-2">
                <button type="submit" className={btn.primary}>
                    {submitLabel}
                </button>
            </div>
        </form>
    );
}

/** Generic list + add/edit/delete page for a db collection. */
export function CrudPage({
    title,
    description,
    collection,
    fields,
    columns,
    singular,
    searchKeys = ['name'],
    filter,
    extraActions,
    canDelete,
    toForm = (r) => r,
}) {
    // Buttons follow the admin's permissions for this page's module (Super Admin sees all).
    const can = useCan().module;
    const [canAdd, canEdit, canDel] = [can('create'), can('edit'), can('delete')];
    const all = collection.use();
    const rows = filter ? all.filter(filter) : all;
    const [q, setQ] = useState('');
    const [editing, setEditing] = useState(null); // null | 'new' | row
    const shown = useMemo(() => {
        const s = q.trim().toLowerCase();
        return s
            ? rows.filter((r) =>
                  searchKeys.some((k) =>
                      String(r[k] ?? '')
                          .toLowerCase()
                          .includes(s),
                  ),
              )
            : rows;
    }, [rows, q, searchKeys]);

    // Saved on the server; errors (validation, permission) are shown and the form stays open.
    const save = async (data) => {
        try {
            if (editing === 'new') await collection.add(data);
            else await collection.update(editing.id, data);
            toast(`${singular} ${editing === 'new' ? 'added' : 'updated'}`);
            setEditing(null);
        } catch (e) {
            toast(e.message, 'error');
        }
    };
    const del = async (r) => {
        const why = canDelete?.(r);
        if (why) return toast(why, 'error');
        if (!confirm(`Delete ${r.name ?? singular}?`)) return;
        try {
            await collection.remove(r.id);
            toast(`${singular} deleted`, 'info');
        } catch (e) {
            toast(e.message, 'error');
        }
    };

    return (
        <Page
            title={title}
            description={description}
            actions={
                <>
                    {extraActions}
                    {canAdd && (
                        <button type="button" className={btn.primary} onClick={() => setEditing('new')}>
                            <Plus className="size-4" /> Add {singular.toLowerCase()}
                        </button>
                    )}
                </>
            }
        >
            <Card>
                <div className="border-border border-b p-3">
                    <SearchBox value={q} onChange={setQ} className="max-w-xs" />
                </div>
                <Table
                    rows={shown}
                    empty={q ? `No ${title.toLowerCase()} match “${q}”` : `No ${title.toLowerCase()} yet`}
                    columns={[
                        ...columns,
                        (canEdit || canDel) && {
                            key: '_actions',
                            label: '',
                            align: 'end',
                            render: (r) => (
                                <div className="flex justify-end gap-1">
                                    {canEdit && (
                                        <button type="button" className={btn.icon} onClick={() => setEditing(r)} aria-label="Edit">
                                            <Pencil className="size-4" />
                                        </button>
                                    )}
                                    {canDel && (
                                        <button type="button" className={btn.danger} onClick={() => del(r)} aria-label="Delete">
                                            <Trash2 className="size-4" />
                                        </button>
                                    )}
                                </div>
                            ),
                        },
                    ].filter(Boolean)}
                />
            </Card>
            <Modal
                open={!!editing}
                onOpenChange={(o) => !o && setEditing(null)}
                title={editing === 'new' ? `Add ${singular.toLowerCase()}` : `Edit ${singular.toLowerCase()}`}
            >
                {editing && (
                    <SchemaForm
                        key={editing === 'new' ? 'new' : editing.id}
                        fields={fields}
                        initial={editing === 'new' ? null : toForm(editing)}
                        onSubmit={save}
                    />
                )}
            </Modal>
        </Page>
    );
}

export const fmtDate = (iso) => new Date(iso).toLocaleDateString([], { day: '2-digit', month: 'short', year: 'numeric' });
export const fmtDateTime = (iso) => new Date(iso).toLocaleString([], { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });

export function Badge({ tone = 'muted', children }) {
    const tones = {
        muted: 'bg-muted text-muted-foreground',
        success: 'bg-success/15 text-success',
        danger: 'bg-destructive/15 text-destructive',
        warn: 'bg-amber-500/15 text-amber-600 dark:text-amber-400',
        primary: 'bg-primary/15 text-primary',
    };
    return <span className={cn('inline-block rounded-md px-2 py-0.5 text-xs font-semibold capitalize', tones[tone])}>{children}</span>;
}

/** On-screen receipt preview (same HTML that gets printed). */
export function ReceiptFrame({ order, settings, className }) {
    return (
        <iframe
            title={`Receipt ${order.invoiceNo}`}
            srcDoc={receiptHtml(order, settings)}
            className={cn('mx-auto block h-[520px] w-full max-w-[340px] rounded-md border bg-white', className)}
        />
    );
}
