import { CrudPage } from '@/components/pos/kit';
import { db } from '@/lib/pos-db';

export default function Units() {
    return (
        <CrudPage
            title="Units"
            description="How products are counted or measured."
            singular="Unit"
            collection={db.units}
            searchKeys={['name', 'short']}
            fields={[
                { name: 'name', label: 'Name', required: true },
                { name: 'short', label: 'Short name', required: true, hint: 'e.g. kg, pcs' },
            ]}
            columns={[
                { key: 'name', label: 'Name', render: (r) => <span className="font-medium">{r.name}</span> },
                { key: 'short', label: 'Short' },
            ]}
        />
    );
}
