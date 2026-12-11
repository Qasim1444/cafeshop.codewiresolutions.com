import { CrudPage } from '@/components/pos/kit';
import { counted, db } from '@/lib/pos-db';
import { useMoney } from '@/lib/pos-store';

export default function Customers() {
    const orders = db.orders.use();
    const money = useMoney();
    const stats = (name) => {
        const key = name.trim().toLowerCase();
        const mine = orders.filter((o) => counted(o) && o.customer && o.customer.trim().toLowerCase() === key);
        return { count: mine.length, spent: mine.reduce((s, o) => s + o.total, 0) };
    };
    return (
        <CrudPage
            title="Customers"
            description="Buyers named at the POS are added here automatically, with their orders and spending."
            singular="Customer"
            collection={db.customers}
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
                { key: 'orders', label: 'Orders', align: 'end', render: (r) => stats(r.name).count },
                { key: 'spent', label: 'Spent', align: 'end', render: (r) => money(stats(r.name).spent, { decimals: 2 }) },
            ]}
        />
    );
}
