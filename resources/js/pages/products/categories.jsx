import { Badge, CrudPage } from '@/components/pos/kit';
import { db } from '@/lib/pos-db';

export default function Categories() {
    const products = db.products.use();
    return (
        <CrudPage
            title="Categories"
            description="Product groups shown as tabs on the POS. Sub-categories appear as chips inside each tab."
            singular="Category"
            toForm={(r) => ({ ...r, subs: Array.isArray(r.subs) ? r.subs.join(', ') : r.subs })}
            collection={{
                ...db.categories,
                // Sub-categories are edited as a comma list.
                add: (d) => db.categories.add({ ...d, subs: splitList(d.subs) }),
                update: (id, d) => db.categories.update(id, { ...d, subs: splitList(d.subs) }),
            }}
            fields={[
                { name: 'name', label: 'Name', required: true, full: true },
                { name: 'subs', label: 'Sub-categories', hint: 'Comma separated, e.g. Dairy, Bakery, Snacks', full: true },
            ]}
            columns={[
                { key: 'name', label: 'Name', render: (r) => <span className="font-medium">{r.name}</span> },
                { key: 'subs', label: 'Sub-categories', render: (r) => (Array.isArray(r.subs) ? r.subs.join(', ') : r.subs) || '—' },
                { key: 'count', label: 'Products', align: 'end', render: (r) => <Badge>{products.filter((p) => p.cat === r.id).length}</Badge> },
            ]}
            canDelete={(r) => products.some((p) => p.cat === r.id) && 'Move or delete the products in this category first'}
        />
    );
}
const splitList = (v) => (Array.isArray(v) ? v : String(v ?? '').split(',')).map((s) => s.trim()).filter(Boolean);
