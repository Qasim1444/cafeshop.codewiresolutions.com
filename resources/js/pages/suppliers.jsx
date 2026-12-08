import { CrudPage } from '@/components/pos/kit';
import { db } from '@/lib/pos-db';

export default function Suppliers() {
    const purchases = db.purchases.use();
    return (
        <CrudPage
            title="Suppliers"
            singular="Supplier"
            collection={db.suppliers}
            searchKeys={['name', 'phone', 'email']}
            fields={[
                { name: 'name', label: 'Name', required: true },
                { name: 'phone', label: 'Phone', type: 'tel' },
                { name: 'email', label: 'Email', type: 'email' },
                { name: 'address', label: 'Address' },
            ]}
            columns={[
                { key: 'name', label: 'Name', render: (r) => <span className="font-medium">{r.name}</span> },
                { key: 'phone', label: 'Phone', render: (r) => r.phone || '—' },
                { key: 'email', label: 'Email', render: (r) => r.email || '—' },
                { key: 'purchases', label: 'Purchases', align: 'end', render: (r) => purchases.filter((p) => p.supplierId === r.id).length },
            ]}
            canDelete={(r) => purchases.some((p) => p.supplierId === r.id) && 'This supplier has purchases on record'}
        />
    );
}
