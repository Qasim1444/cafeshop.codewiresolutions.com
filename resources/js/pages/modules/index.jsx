import { Badge, btn, Card, Field, inputCls, Modal, Page, Table } from '@/components/pos/kit';
import { toast } from '@/lib/pos-store';
import { Link, router } from '@inertiajs/react';
import { ExternalLink, Pencil, Plus, Trash2, X } from 'lucide-react';
import { useState } from 'react';

const blankField = () => ({ label: '', type: 'text', required: false, options: [] });

/**
 * Super Admin only. Build a module from a name and its fields. A new module appears at once in
 * the sidebar, at /m/{slug} and on the Permissions page (view / create / edit / delete), open to
 * admins until you untick it for them there.
 */
export default function Modules({ modules, types }) {
    const [editing, setEditing] = useState(null); // null | 'new' | module

    const remove = (m) => {
        const msg = m.records
            ? `Delete “${m.name}” and its ${m.records} record(s)? This can't be undone.`
            : `Delete “${m.name}”? This can't be undone.`;
        if (confirm(msg)) router.delete(`/modules/${m.id}`, { preserveScroll: true });
    };

    return (
        <Page
            title="Modules"
            description="Create your own modules (e.g. Repairs, Deliveries, Supplier visits). Each gets its own page and its own permissions."
            actions={
                <button type="button" className={btn.primary} onClick={() => setEditing('new')}>
                    <Plus className="size-4" /> New module
                </button>
            }
        >
            <Card>
                <Table
                    rows={modules}
                    empty="No modules yet. Click “New module” to create one."
                    columns={[
                        {
                            key: 'name',
                            label: 'Module',
                            render: (m) => (
                                <span>
                                    <span className="block font-medium">{m.name}</span>
                                    {m.description && <span className="text-muted-foreground block text-xs">{m.description}</span>}
                                </span>
                            ),
                        },
                        { key: 'group', label: 'Sidebar group' },
                        {
                            key: 'fields',
                            label: 'Fields',
                            render: (m) => (
                                <div className="flex flex-wrap gap-1">
                                    {m.fields.map((f) => (
                                        <Badge key={f.key}>
                                            {f.label}
                                            {f.required ? ' *' : ''}
                                        </Badge>
                                    ))}
                                </div>
                            ),
                        },
                        { key: 'records', label: 'Records', align: 'end' },
                        {
                            key: '_a',
                            label: '',
                            align: 'end',
                            render: (m) => (
                                <div className="flex justify-end gap-1">
                                    <Link href={`/m/${m.slug}`} className={btn.icon} aria-label={`Open ${m.name}`} title="Open">
                                        <ExternalLink className="size-4" />
                                    </Link>
                                    <button type="button" className={btn.icon} onClick={() => setEditing(m)} aria-label="Edit" title="Edit">
                                        <Pencil className="size-4" />
                                    </button>
                                    <button type="button" className={btn.danger} onClick={() => remove(m)} aria-label="Delete" title="Delete">
                                        <Trash2 className="size-4" />
                                    </button>
                                </div>
                            ),
                        },
                    ]}
                />
            </Card>
            <Modal
                open={!!editing}
                onOpenChange={(o) => !o && setEditing(null)}
                title={editing === 'new' ? 'New module' : `Edit ${editing?.name ?? ''}`}
                wide
            >
                {editing && <ModuleForm module={editing === 'new' ? null : editing} types={types} onDone={() => setEditing(null)} />}
            </Modal>
        </Page>
    );
}

function ModuleForm({ module, types, onDone }) {
    const [d, setD] = useState(() => ({
        name: module?.name ?? '',
        group: module?.group ?? 'Custom modules',
        description: module?.description ?? '',
        fields: module?.fields?.map((f) => ({ ...f, options: f.options ?? [] })) ?? [blankField()],
    }));
    const [busy, setBusy] = useState(false);
    const set = (k, v) => setD((x) => ({ ...x, [k]: v }));
    const setField = (i, k, v) =>
        set(
            'fields',
            d.fields.map((f, j) => (j === i ? { ...f, [k]: v } : f)),
        );

    const submit = (e) => {
        e.preventDefault();
        if (!d.name.trim()) return toast('Give the module a name', 'error');
        if (!d.fields.length || d.fields.some((f) => !f.label.trim())) return toast('Every field needs a name', 'error');
        const opts = {
            preserveScroll: true,
            onStart: () => setBusy(true),
            onFinish: () => setBusy(false),
            onSuccess: onDone,
            onError: (errors) => toast(Object.values(errors)[0], 'error'),
        };
        const payload = { ...d, fields: d.fields.map((f) => ({ ...f, label: f.label.trim(), options: f.type === 'select' ? f.options : [] })) };
        if (module) router.put(`/modules/${module.id}`, payload, opts);
        else router.post('/modules', payload, opts);
    };

    return (
        <form onSubmit={submit} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Module name *">
                    <input
                        className={inputCls}
                        maxLength={80}
                        value={d.name}
                        onChange={(e) => set('name', e.target.value)}
                        placeholder="e.g. Repairs"
                        autoFocus
                    />
                </Field>
                <Field label="Sidebar group" hint="Modules with the same group are listed together.">
                    <input className={inputCls} maxLength={60} value={d.group} onChange={(e) => set('group', e.target.value)} />
                </Field>
            </div>
            <Field label="Description">
                <input className={inputCls} maxLength={255} value={d.description} onChange={(e) => set('description', e.target.value)} />
            </Field>

            <div className="space-y-2">
                <p className="text-sm font-medium">Fields</p>
                {d.fields.map((f, i) => (
                    <div key={i} className="border-border space-y-2 rounded-lg border p-2">
                        <div className="flex flex-wrap items-center gap-2">
                            <input
                                className={`${inputCls} min-w-40 flex-1`}
                                maxLength={60}
                                placeholder="Field name, e.g. Phone"
                                aria-label="Field name"
                                value={f.label}
                                onChange={(e) => setField(i, 'label', e.target.value)}
                            />
                            <select
                                className={`${inputCls} w-36`}
                                aria-label="Field type"
                                value={f.type}
                                onChange={(e) => setField(i, 'type', e.target.value)}
                            >
                                {Object.entries(types).map(([v, l]) => (
                                    <option key={v} value={v}>
                                        {l}
                                    </option>
                                ))}
                            </select>
                            <label className="flex items-center gap-1.5 text-sm">
                                <input type="checkbox" checked={f.required} onChange={(e) => setField(i, 'required', e.target.checked)} /> Required
                            </label>
                            <button
                                type="button"
                                className={btn.danger}
                                onClick={() =>
                                    set(
                                        'fields',
                                        d.fields.filter((_, j) => j !== i),
                                    )
                                }
                                aria-label="Remove field"
                                disabled={d.fields.length === 1}
                            >
                                <X className="size-4" />
                            </button>
                        </div>
                        {f.type === 'select' && (
                            <input
                                className={inputCls}
                                placeholder="Choices, separated by commas: Pending, Done, Cancelled"
                                aria-label="Choices"
                                defaultValue={f.options.join(', ')}
                                onChange={(e) =>
                                    setField(
                                        i,
                                        'options',
                                        e.target.value
                                            .split(',')
                                            .map((o) => o.trim())
                                            .filter(Boolean),
                                    )
                                }
                            />
                        )}
                    </div>
                ))}
                {d.fields.length < 20 && (
                    <button type="button" className={btn.outline} onClick={() => set('fields', [...d.fields, blankField()])}>
                        <Plus className="size-4" /> Add field
                    </button>
                )}
                {module && (
                    <p className="text-muted-foreground text-xs">Renaming a field keeps its saved values. Removing a field hides its values.</p>
                )}
            </div>

            <button type="submit" className={`${btn.primary} w-full`} disabled={busy}>
                {module ? 'Save module' : 'Create module'}
            </button>
        </form>
    );
}
