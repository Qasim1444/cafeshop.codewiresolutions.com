import { CrudPage } from '@/components/pos/kit';
import { db } from '@/lib/pos-db';

export default function Brands() {
    const products = db.products.use();
    return (
        <CrudPage
            title="Brands"
            singular="Brand"
            collection={db.brands}
            fields={[{ name: 'name', label: 'Name', required: true, full: true }]}
            columns={[
                { key: 'name', label: 'Name', render: (r) => <span className="font-medium">{r.name}</span> },
                { key: 'count', label: 'Products', align: 'end', render: (r) => products.filter((p) => p.brand === r.name).length },
            ]}
        />
    );
}
