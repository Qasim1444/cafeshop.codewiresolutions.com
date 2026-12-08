import { CrudPage } from '@/components/pos/kit';
import { db } from '@/lib/pos-db';

export default function Stores() {
    return (
        <CrudPage
            title="Stores & Branches"
            singular="Store"
            collection={db.stores}
            searchKeys={['name', 'address']}
            fields={[
                { name: 'name', label: 'Name', required: true },
                { name: 'phone', label: 'Phone', type: 'tel' },
                { name: 'address', label: 'Address', full: true },
            ]}
            columns={[
                { key: 'name', label: 'Name', render: (r) => <span className="font-medium">{r.name}</span> },
                { key: 'address', label: 'Address', render: (r) => r.address || '—' },
                { key: 'phone', label: 'Phone', render: (r) => r.phone || '—' },
            ]}
            canDelete={() => db.stores.get().length <= 1 && 'You need at least one store'}
        />
    );
}
