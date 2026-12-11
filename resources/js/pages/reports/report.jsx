import { Card, inputCls, Page, Stats, Table } from '@/components/pos/kit';
import { counted, dayKey, db, expenseTypes } from '@/lib/pos-db';
import { useMoney, useSettings } from '@/lib/pos-store';
import { useState } from 'react';

const titles = {
    sales: 'Sales Report',
    products: 'Product Report',
    'profit-loss': 'Profit & Loss',
    tax: 'Tax Report',
    expenses: 'Expense Report',
    stock: 'Stock Report',
};
const firstOfMonth = () => new Date().toISOString().slice(0, 8) + '01';
const todayStr = () => dayKey(new Date().toISOString());
const sum = (arr, f) => arr.reduce((t, x) => t + Number(f(x) || 0), 0);
const groupBy = (arr, f) => arr.reduce((m, x) => ((m[f(x)] ??= []).push(x), m), {});

/** All reports share one page; `kind` comes from the route. */
export default function Report({ kind = 'sales' }) {
    const [from, setFrom] = useState(firstOfMonth());
    const [to, setTo] = useState(todayStr());
    const inRange = (iso) => {
        const d = dayKey(iso);
        return d >= from && d <= to;
    };
    const Body = { sales: SalesR, products: ProductsR, 'profit-loss': ProfitR, tax: TaxR, expenses: ExpensesR, stock: StockR }[kind] ?? SalesR;

    return (
        <Page
            title={titles[kind] ?? 'Report'}
            actions={
                kind !== 'stock' && (
                    <div className="flex items-center gap-2">
                        <input
                            type="date"
                            className={`${inputCls} w-auto`}
                            value={from}
                            max={to}
                            onChange={(e) => setFrom(e.target.value || firstOfMonth())}
                            aria-label="From"
                        />
                        <span className="text-muted-foreground text-sm">to</span>
                        <input
                            type="date"
                            className={`${inputCls} w-auto`}
                            value={to}
                            min={from}
                            onChange={(e) => setTo(e.target.value || todayStr())}
                            aria-label="To"
                        />
                    </div>
                )
            }
        >
            <Body inRange={inRange} />
        </Page>
    );
}

function useData(inRange) {
    const orders = db.orders.use().filter((o) => counted(o) && inRange(o.createdAt));
    const returns = db.returns.use().filter((r) => inRange(r.createdAt));
    const expenses = db.expenses.use().filter((e) => e.date && inRange(e.date + 'T12:00:00'));
    return { orders, returns, expenses };
}
const useM = () => {
    const money = useMoney();
    return (v) => money(v, { decimals: 2 });
};

function SalesR({ inRange }) {
    const { orders, returns } = useData(inRange);
    const m = useM();
    const revenue = sum(orders, (o) => o.total);
    const byDay = Object.entries(groupBy(orders, (o) => dayKey(o.createdAt)))
        .sort(([a], [b]) => b.localeCompare(a))
        .map(([day, os]) => ({ id: day, day, count: os.length, items: sum(os, (o) => sum(o.items, (i) => i.qty)), total: sum(os, (o) => o.total) }));
    const byPay = Object.entries(groupBy(orders, (o) => o.payment)).map(([p, os]) => ({
        id: p,
        p,
        count: os.length,
        total: sum(os, (o) => o.total),
    }));
    return (
        <>
            <Stats
                items={[
                    { label: 'Revenue', value: m(revenue) },
                    { label: 'Orders', value: orders.length },
                    { label: 'Average order', value: m(orders.length ? revenue / orders.length : 0) },
                    { label: 'Refunds', value: m(sum(returns, (r) => r.amount)), tone: 'text-destructive' },
                ]}
            />
            <div className="mt-5 grid items-start gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
                <Card>
                    <h2 className="border-border border-b px-4 py-3 font-semibold">By day</h2>
                    <Table
                        rows={byDay}
                        empty="No sales in this period"
                        columns={[
                            { key: 'day', label: 'Date' },
                            { key: 'count', label: 'Orders', align: 'end' },
                            { key: 'items', label: 'Items', align: 'end' },
                            { key: 'total', label: 'Revenue', align: 'end', render: (r) => <b>{m(r.total)}</b> },
                        ]}
                    />
                </Card>
                <Card>
                    <h2 className="border-border border-b px-4 py-3 font-semibold">By payment</h2>
                    <Table
                        rows={byPay}
                        empty="—"
                        columns={[
                            { key: 'p', label: 'Method', render: (r) => <span className="capitalize">{r.p}</span> },
                            { key: 'count', label: 'Orders', align: 'end' },
                            { key: 'total', label: 'Amount', align: 'end', render: (r) => m(r.total) },
                        ]}
                    />
                </Card>
            </div>
        </>
    );
}

function productRows(orders) {
    const map = {};
    orders.forEach((o) =>
        o.items.forEach((i) => {
            const r = (map[i.productId] ??= { id: i.productId, name: i.name, qty: 0, revenue: 0, cost: 0 });
            const returned = Math.min(i.qty, o.returned?.[i.productId] ?? 0);
            const qty = i.qty - returned;
            r.qty += qty;
            r.revenue += qty * i.price;
            r.cost += qty * (i.cost ?? 0);
        }),
    );
    return Object.values(map).map((r) => ({ ...r, profit: r.revenue - r.cost }));
}

function ProductsR({ inRange }) {
    const { orders } = useData(inRange);
    const m = useM();
    const rows = productRows(orders).sort((a, b) => b.revenue - a.revenue);
    return (
        <>
            <Stats
                items={[
                    { label: 'Products sold', value: rows.length },
                    { label: 'Units sold', value: sum(rows, (r) => r.qty) },
                    { label: 'Product revenue', value: m(sum(rows, (r) => r.revenue)) },
                    { label: 'Gross profit', value: m(sum(rows, (r) => r.profit)), tone: 'text-success' },
                ]}
            />
            <Card className="mt-5">
                <Table
                    rows={rows}
                    empty="No products sold in this period"
                    columns={[
                        { key: 'name', label: 'Product', render: (r) => <span className="font-medium">{r.name}</span> },
                        { key: 'qty', label: 'Units', align: 'end' },
                        { key: 'revenue', label: 'Revenue', align: 'end', render: (r) => m(r.revenue) },
                        { key: 'cost', label: 'Cost', align: 'end', render: (r) => m(r.cost) },
                        {
                            key: 'profit',
                            label: 'Profit',
                            align: 'end',
                            render: (r) => <b className={r.profit < 0 ? 'text-destructive' : 'text-success'}>{m(r.profit)}</b>,
                        },
                    ]}
                />
            </Card>
        </>
    );
}

function ProfitR({ inRange }) {
    const { orders, returns, expenses } = useData(inRange);
    const categories = db.expenseCategories.use();
    const m = useM();
    // Revenue excludes the tax collected for the government.
    const sales = sum(orders, (o) => o.total - o.tax);
    const refunds = sum(returns, (r) => r.amount);
    const cogs = sum(productRows(orders), (r) => r.cost);
    const gross = sales - refunds - cogs;
    const byType = Object.keys(expenseTypes).map((t) => ({
        t,
        v: sum(
            expenses.filter((e) => categories.find((c) => String(c.id) === String(e.categoryId))?.type === t),
            (e) => e.amount,
        ),
    }));
    const totalExp = sum(expenses, (e) => e.amount);
    const net = gross - totalExp;
    const Line = ({ label, value, strong, minus, tone }) => (
        <div className={`flex justify-between py-2 ${strong ? 'border-border border-t text-base font-bold' : 'text-sm'}`}>
            <span className={strong ? '' : 'text-muted-foreground'}>{label}</span>
            <span className={tone}>{minus ? `− ${m(value)}` : m(value)}</span>
        </div>
    );
    return (
        <>
            <Stats
                items={[
                    { label: 'Net sales', value: m(sales - refunds) },
                    { label: 'Gross profit', value: m(gross), tone: 'text-success' },
                    { label: 'Expenses', value: m(totalExp), tone: 'text-destructive' },
                    { label: 'Net profit', value: m(net), tone: net < 0 ? 'text-destructive' : 'text-success' },
                ]}
            />
            <Card className="mt-5 max-w-xl p-5">
                <Line label="Sales (excluding tax)" value={sales} />
                <Line label="Refunds" value={refunds} minus />
                <Line label="Cost of goods sold" value={cogs} minus />
                <Line label="Gross profit" value={gross} strong />
                {byType.map((x) => (
                    <Line key={x.t} label={`${expenseTypes[x.t]} expenses`} value={x.v} minus />
                ))}
                <Line label="Net profit" value={net} strong tone={net < 0 ? 'text-destructive' : 'text-success'} />
                <p className="text-muted-foreground mt-3 text-xs">Cost of goods uses each product's cost price at the time of sale.</p>
            </Card>
        </>
    );
}

function TaxR({ inRange }) {
    const { orders } = useData(inRange);
    const { taxRate } = useSettings();
    const m = useM();
    const rows = Object.entries(groupBy(orders, (o) => dayKey(o.createdAt)))
        .sort(([a], [b]) => b.localeCompare(a))
        .map(([day, os]) => ({ id: day, day, taxable: sum(os, (o) => o.total - o.tax), tax: sum(os, (o) => o.tax), count: os.length }));
    return (
        <>
            <Stats
                items={[
                    { label: 'Tax collected', value: m(sum(orders, (o) => o.tax)) },
                    { label: 'Taxable sales', value: m(sum(rows, (r) => r.taxable)) },
                    { label: 'Current tax rate', value: `${taxRate}%` },
                    { label: 'Orders', value: orders.length },
                ]}
            />
            <Card className="mt-5">
                <Table
                    rows={rows}
                    empty="No sales in this period"
                    columns={[
                        { key: 'day', label: 'Date' },
                        { key: 'count', label: 'Orders', align: 'end' },
                        { key: 'taxable', label: 'Taxable sales', align: 'end', render: (r) => m(r.taxable) },
                        { key: 'tax', label: 'Tax', align: 'end', render: (r) => <b>{m(r.tax)}</b> },
                    ]}
                />
            </Card>
        </>
    );
}

function ExpensesR({ inRange }) {
    const { expenses } = useData(inRange);
    const categories = db.expenseCategories.use();
    const m = useM();
    const rows = categories
        .map((c) => {
            const es = expenses.filter((e) => String(e.categoryId) === String(c.id));
            return { id: c.id, name: c.name, type: c.type, count: es.length, total: sum(es, (e) => e.amount) };
        })
        .filter((r) => r.count)
        .sort((a, b) => b.total - a.total);
    return (
        <>
            <Stats
                items={[
                    { label: 'Total expenses', value: m(sum(expenses, (e) => e.amount)) },
                    ...Object.entries(expenseTypes).map(([t, label]) => ({
                        label,
                        value: m(
                            sum(
                                rows.filter((r) => r.type === t),
                                (r) => r.total,
                            ),
                        ),
                    })),
                ]}
            />
            <Card className="mt-5">
                <Table
                    rows={rows}
                    empty="No expenses in this period"
                    columns={[
                        { key: 'name', label: 'Category', render: (r) => <span className="font-medium">{r.name}</span> },
                        { key: 'type', label: 'Group', render: (r) => expenseTypes[r.type] },
                        { key: 'count', label: 'Entries', align: 'end' },
                        { key: 'total', label: 'Amount', align: 'end', render: (r) => <b>{m(r.total)}</b> },
                    ]}
                />
            </Card>
        </>
    );
}

function StockR() {
    const products = db.products.use();
    const { lowStockAlert } = useSettings();
    const m = useM();
    const rows = [...products].sort((a, b) => b.stock * (b.cost ?? 0) - a.stock * (a.cost ?? 0));
    return (
        <>
            <Stats
                items={[
                    { label: 'Stock value (cost)', value: m(sum(products, (p) => Math.max(0, p.stock) * (p.cost ?? 0))) },
                    { label: 'Stock value (price)', value: m(sum(products, (p) => Math.max(0, p.stock) * p.price)) },
                    {
                        label: 'Low stock',
                        value: products.filter((p) => p.stock > 0 && p.stock <= (p.alertQty ?? lowStockAlert)).length,
                        tone: 'text-amber-500',
                    },
                    { label: 'Out of stock', value: products.filter((p) => p.stock <= 0).length, tone: 'text-destructive' },
                ]}
            />
            <Card className="mt-5">
                <Table
                    rows={rows}
                    columns={[
                        { key: 'name', label: 'Product', render: (p) => <span className="font-medium">{p.name}</span> },
                        { key: 'stock', label: 'On hand', align: 'end' },
                        { key: 'cost', label: 'Cost value', align: 'end', render: (p) => m(Math.max(0, p.stock) * (p.cost ?? 0)) },
                        { key: 'price', label: 'Retail value', align: 'end', render: (p) => m(Math.max(0, p.stock) * p.price) },
                    ]}
                />
            </Card>
        </>
    );
}
