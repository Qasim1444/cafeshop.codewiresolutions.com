import { Badge, CrudPage } from '@/components/pos/kit';
import { db, expenseTypes } from '@/lib/pos-db';

export default function ExpenseCategories() {
    const expenses = db.expenses.use();
    return (
        <CrudPage
            title="Expense Categories"
            singular="Category"
            collection={db.expenseCategories}
            fields={[
                { name: 'name', label: 'Name', required: true },
                {
                    name: 'type',
                    label: 'Group',
                    type: 'select',
                    required: true,
                    default: 'shop',
                    options: Object.entries(expenseTypes).map(([value, label]) => ({ value, label })),
                },
            ]}
            columns={[
                { key: 'name', label: 'Name', render: (r) => <span className="font-medium">{r.name}</span> },
                { key: 'type', label: 'Group', render: (r) => <Badge>{expenseTypes[r.type]}</Badge> },
                { key: 'count', label: 'Expenses', align: 'end', render: (r) => expenses.filter((e) => e.categoryId === r.id).length },
            ]}
            canDelete={(r) => expenses.some((e) => e.categoryId === r.id) && 'This category has expenses on record'}
        />
    );
}
