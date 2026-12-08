import { CrudPage } from '@/components/pos/kit';
import { db } from '@/lib/pos-db';

export default function Variations() {
    return (
        <CrudPage
            title="Product Variations"
            description="Option types like size or flavour, with their values."
            singular="Variation"
            collection={db.variations}
            searchKeys={['name', 'values']}
            fields={[
                { name: 'name', label: 'Name', required: true, full: true },
                { name: 'values', label: 'Values', required: true, hint: 'Comma separated, e.g. Small, Medium, Large', full: true },
            ]}
            columns={[
                { key: 'name', label: 'Name', render: (r) => <span className="font-medium">{r.name}</span> },
                { key: 'values', label: 'Values' },
            ]}
        />
    );
}
