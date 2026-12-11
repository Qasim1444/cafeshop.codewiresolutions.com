import { Badge, btn, Card, fmtDate, Modal, Page, SchemaForm, SearchBox, Stats, Table } from '@/components/pos/kit';
import { attempt, db, expenseTypes } from '@/lib/pos-db';
import { useCan, useCurrency, useMoney } from '@/lib/pos-store';
import { Link } from '@inertiajs/react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';

export function expenseFields(categories, type, code = '') {
    const cats = type ? categories.filter((c) => c.type === type) : categories;
    return [
        { name: 'date', label: 'Date', type: 'date', required: true, default: new Date().toISOString().slice(0, 10) },
        { name: 'amount', label: code ? `Amount (${code})` : 'Amount', type: 'number', min: 0, required: true },
        {
            name: 'categoryId',
            label: 'Category',
            type: 'select',
            required: true,
            default: cats[0]?.id ?? '',
            options: cats.map((c) => ({ value: c.id, label: `${c.name} (${expenseTypes[c.type]})` })),
        },
        {
            name: 'method',
            label: 'Paid with',
            type: 'select',
            required: true,
            default: 'cash',
            hint: 'Cash expenses are taken out of the register total',
            options: [
                { value: 'cash', label: 'Cash (register)' },
                { value: 'bank', label: 'Bank / card' },
            ],
        },
        { name: 'description', label: 'Description', type: 'textarea' },
    ];
}

/** All expenses, or one group (staff / shop / assets) when `type` is given by the route. */
export default function Expenses({ type = null, title = 'Expenses' }) {
    const all = db.expenses.use();
    const categories = db.expenseCategories.use();
    const money = useMoney();
    const can = useCan();
    const [q, setQ] = useState('');
    const [editing, setEditing] = useState(null);
    const cat = (id) => categories.find((c) => String(c.id) === String(id));
    const inType = all.filter((e) => !type || cat(e.categoryId)?.type === type);
    const s = q.trim().toLowerCase();
    const rows = inType.filter(
        (e) => !s || (e.description ?? '').toLowerCase().includes(s) || (cat(e.categoryId)?.name ?? '').toLowerCase().includes(s),
    );
    const month = new Date().toISOString().slice(0, 7);
    const m = (v) => money(v, { decimals: 2 });
    const cur = useCurrency(); // amount is typed in the store currency, saved in USD

    const save = async (data) => {
        const row = { ...data, amount: cur.toBase(data.amount), categoryId: cat(data.categoryId)?.id ?? data.categoryId };
        const ok = await attempt(
            () => (editing === 'new' ? db.expenses.add(row) : db.expenses.update(editing.id, row)),
            editing === 'new' ? 'Expense added' : 'Expense updated',
        );
        if (ok) setEditing(null);
    };
    const del = (e) => confirm('Delete this expense?') && attempt(() => db.expenses.remove(e.id), 'Expense deleted');

    return (
        <Page
            title={title}
            description={type ? `${expenseTypes[type]} expenses.` : 'Money spent running the shop.'}
            actions={
                <>
                    {can('expense_categories.view') && (
                        <Link href="/expenses/categories" className={btn.outline}>
                            Categories
                        </Link>
                    )}
                    {can('expenses.create') && (
                        <button type="button" className={btn.primary} onClick={() => setEditing('new')}>
                            <Plus className="size-4" /> Add expense
                        </button>
                    )}
                </>
            }
        >
            <Stats
                items={[
                    { label: 'This month', value: m(inType.filter((e) => e.date?.startsWith(month)).reduce((t, e) => t + Number(e.amount), 0)) },
                    { label: 'All time', value: m(inType.reduce((t, e) => t + Number(e.amount), 0)) },
                    { label: 'Entries', value: inType.length },
                    { label: 'Paid in cash', value: m(inType.filter((e) => e.method === 'cash').reduce((t, e) => t + Number(e.amount), 0)) },
                ]}
            />
            <Card className="mt-5">
                <div className="border-border border-b p-3">
                    <SearchBox value={q} onChange={setQ} className="max-w-xs" />
                </div>
                <Table
                    rows={rows}
                    empty="No expenses yet"
                    columns={[
                        { key: 'date', label: 'Date', render: (e) => fmtDate(e.date) },
                        { key: 'category', label: 'Category', render: (e) => <span className="font-medium">{cat(e.categoryId)?.name ?? '—'}</span> },
                        ...(type
                            ? []
                            : [{ key: 'type', label: 'Group', render: (e) => <Badge>{expenseTypes[cat(e.categoryId)?.type] ?? '—'}</Badge> }]),
                        { key: 'description', label: 'Description', render: (e) => e.description || '—' },
                        { key: 'method', label: 'Paid with', render: (e) => <span className="capitalize">{e.method}</span> },
                        { key: 'amount', label: 'Amount', align: 'end', render: (e) => <span className="font-semibold">{m(e.amount)}</span> },
                        {
                            key: '_a',
                            label: '',
                            align: 'end',
                            render: (e) => (
                                <div className="flex justify-end gap-1">
                                    {can('expenses.edit') && (
                                        <button type="button" className={btn.icon} onClick={() => setEditing(e)} aria-label="Edit">
                                            <Pencil className="size-4" />
                                        </button>
                                    )}
                                    {can('expenses.delete') && (
                                        <button type="button" className={btn.danger} onClick={() => del(e)} aria-label="Delete">
                                            <Trash2 className="size-4" />
                                        </button>
                                    )}
                                </div>
                            ),
                        },
                    ]}
                />
            </Card>
            <Modal open={!!editing} onOpenChange={(o) => !o && setEditing(null)} title={editing === 'new' ? 'Add expense' : 'Edit expense'}>
                {editing && (
                    <SchemaForm
                        key={editing === 'new' ? 'n' : editing.id}
                        fields={expenseFields(categories, type, cur.code)}
                        initial={editing === 'new' ? null : { ...editing, amount: cur.toDisplay(editing.amount) }}
                        onSubmit={save}
                    />
                )}
            </Modal>
        </Page>
    );
}
