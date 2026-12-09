import { Card, Page, SchemaForm } from '@/components/pos/kit';
import { db, logActivity } from '@/lib/pos-db';
import { toast, useCurrency, useMoney } from '@/lib/pos-store';
import { expenseFields } from '@/pages/expenses/index';
import { router } from '@inertiajs/react';

export default function AddExpense() {
    const categories = db.expenseCategories.use();
    const cur = useCurrency(); // amount is typed in the store currency, saved in USD
    const money = useMoney();
    const save = (data) => {
        const categoryId = categories.find((c) => String(c.id) === String(data.categoryId))?.id ?? data.categoryId;
        const amount = cur.toBase(data.amount);
        db.expenses.add({ ...data, amount, categoryId });
        logActivity(`Expense added: ${money(amount, { decimals: 2 })}`, 'expense');
        toast('Expense added');
        router.visit('/expenses');
    };
    return (
        <Page title="Add Expense">
            <Card className="max-w-2xl p-5">
                <SchemaForm fields={expenseFields(categories, null, cur.code)} onSubmit={save} submitLabel="Add expense" />
            </Card>
        </Page>
    );
}
