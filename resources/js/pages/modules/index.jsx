import { btn, Card, fmtDate, Page, Table } from '@/components/pos/kit';
import { Link, router } from '@inertiajs/react';
import { ExternalLink, Pencil, Plus, Trash2 } from 'lucide-react';

/**
 * Super Admin only. Modules you create appear at once in the sidebar, at /m/{slug} and on the
 * Permissions page (view / create / edit / delete), open to admins until you untick them there.
 */
export default function Modules({ modules }) {
    const remove = (m) => {
        const msg = m.records
            ? `Delete “${m.name}” and its ${m.records} record(s)? This can't be undone.`
            : `Delete “${m.name}”? This can't be undone.`;
        if (confirm(msg)) router.delete(`/modules/${m.id}`, { preserveScroll: true });
    };

    return (
        <Page
            title="Modules"
            description="Create your own modules (e.g. Repairs, Deliveries, Supplier visits). Each gets its own page in the sidebar and its own permissions."
            actions={
                <Link href="/modules/create" className={btn.primary}>
                    <Plus className="size-4" /> New module
                </Link>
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
                        { key: 'slug', label: 'Slug', render: (m) => <span className="font-mono text-xs">/m/{m.slug}</span> },
                        { key: 'group', label: 'Sidebar group' },
                        { key: 'records', label: 'Records', align: 'end' },
                        { key: 'createdAt', label: 'Created', render: (m) => (m.createdAt ? fmtDate(m.createdAt) : '—') },
                        {
                            key: '_a',
                            label: '',
                            align: 'end',
                            render: (m) => (
                                <div className="flex justify-end gap-1">
                                    <Link href={`/m/${m.slug}`} className={btn.icon} aria-label={`Open ${m.name}`} title="Open">
                                        <ExternalLink className="size-4" />
                                    </Link>
                                    <Link href={`/modules/${m.id}/edit`} className={btn.icon} aria-label={`Edit ${m.name}`} title="Edit">
                                        <Pencil className="size-4" />
                                    </Link>
                                    <button
                                        type="button"
                                        className={btn.danger}
                                        onClick={() => remove(m)}
                                        aria-label={`Delete ${m.name}`}
                                        title="Delete"
                                    >
                                        <Trash2 className="size-4" />
                                    </button>
                                </div>
                            ),
                        },
                    ]}
                />
            </Card>
        </Page>
    );
}
