import { Card, Page, SchemaForm } from '@/components/pos/kit';
import { attempt, db } from '@/lib/pos-db';
import { toast, useCan, useCurrency, useMoney } from '@/lib/pos-store';
import { expenseFields } from '@/pages/expenses/index';
import { router } from '@inertiajs/react';

export default function AddExpense() {
    const categories = db.expenseCategories.use();
    const cur = useCurrency(); // amount is typed in the store currency, saved in USD
    const money = useMoney();
    const can = useCan();
    const save = async (data) => {
        if (!can('expenses.create')) return toast("You don't have permission to do this", 'error');
        const categoryId = categories.find((c) => String(c.id) === String(data.categoryId))?.id ?? data.categoryId;
        const amount = cur.toBase(data.amount);
        if (await attempt(() => db.expenses.add({ ...data, amount, categoryId }), `Expense added · ${money(amount, { decimals: 2 })}`)) {
            router.visit('/expenses');
        }
    };
    return (
        <Page title="Add Expense">
            <Card className="max-w-2xl p-5">
                <SchemaForm fields={expenseFields(categories, null, cur.code)} onSubmit={save} submitLabel="Add expense" />
            </Card>
        </Page>
    );
}
