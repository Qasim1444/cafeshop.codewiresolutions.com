import { CrudPage, fmtDate, fmtDateTime } from '@/components/pos/kit';
import { customCollection } from '@/lib/pos-db';

/**
 * Page of a module built on the Modules page. Add / edit / delete buttons follow the admin's
 * custom_{slug} permissions (CrudPage reads them), and the server checks every save.
 */
export default function ModuleRecords({ module }) {
    const fields = module.fields.map((f) => ({
        name: f.key,
        label: f.label,
        type: f.type,
        required: f.required,
        options: f.options?.map((o) => ({ value: o, label: o })),
    }));
    const show = (f, v) => (v === null || v === undefined || v === '' ? '—' : f.type === 'date' ? fmtDate(v) : String(v));

    return (
        <CrudPage
            title={module.name}
            description={module.description || undefined}
            singular="Record"
            collection={customCollection(module.id)}
            searchKeys={module.fields.filter((f) => f.type !== 'number').map((f) => f.key)}
            fields={fields}
            columns={[
                ...module.fields.slice(0, 6).map((f, i) => ({
                    key: f.key,
                    label: f.label,
                    align: f.type === 'number' ? 'end' : undefined,
                    render: (r) => <span className={i === 0 ? 'font-medium' : undefined}>{show(f, r[f.key])}</span>,
                })),
                { key: 'createdAt', label: 'Added', render: (r) => `${fmtDateTime(r.createdAt)}${r.addedBy ? ` · ${r.addedBy}` : ''}` },
            ]}
        />
    );
}
