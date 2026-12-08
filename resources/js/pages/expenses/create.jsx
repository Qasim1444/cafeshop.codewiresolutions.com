import { Card, Page, SchemaForm } from '@/components/pos/kit';
import { db, logActivity } from '@/lib/pos-db';
import { toast } from '@/lib/pos-store';
import { expenseFields } from '@/pages/expenses/index';
import { router } from '@inertiajs/react';

export default function AddExpense() {
    const categories = db.expenseCategories.use();
    const save = (data) => {
        const categoryId = categories.find((c) => String(c.id) === String(data.categoryId))?.id ?? data.categoryId;
        db.expenses.add({ ...data, categoryId });
        logActivity(`Expense added: ${data.amount}`, 'expense');
        toast('Expense added');
        router.visit('/expenses');
    };
    return (
        <Page title="Add Expense">
            <Card className="max-w-2xl p-5">
                <SchemaForm fields={expenseFields(categories)} onSubmit={save} submitLabel="Add expense" />
            </Card>
        </Page>
    );
}
