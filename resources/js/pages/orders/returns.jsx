import { Card, fmtDateTime, Page, Stats, Table } from '@/components/pos/kit';
import { db } from '@/lib/pos-db';
import { useMoney } from '@/lib/pos-store';

export default function Returns() {
    const returns = db.returns.use();
    const money = useMoney();
    return (
        <Page title="Returns" description="Refunds made from All Orders. Returned items go back into stock.">
            <Stats
                items={[
                    { label: 'Returns', value: returns.length },
                    {
                        label: 'Refunded',
                        value: money(
                            returns.reduce((t, r) => t + r.amount, 0),
                            { decimals: 2 },
                        ),
                        tone: 'text-destructive',
                    },
                    { label: 'Items returned', value: returns.reduce((t, r) => t + r.items.reduce((n, i) => n + i.qty, 0), 0) },
                    { label: 'This month', value: returns.filter((r) => new Date(r.createdAt).getMonth() === new Date().getMonth()).length },
                ]}
            />
            <Card className="mt-5">
                <Table
                    rows={returns}
                    empty="No returns yet. Use the refund button on All Orders."
                    columns={[
                        { key: 'invoiceNo', label: 'Invoice', render: (r) => <span className="font-mono font-medium">#{r.invoiceNo}</span> },
                        { key: 'createdAt', label: 'Date', render: (r) => fmtDateTime(r.createdAt) },
                        { key: 'items', label: 'Items', render: (r) => r.items.map((i) => `${i.qty} × ${i.name}`).join(', ') },
                        { key: 'reason', label: 'Reason' },
                        {
                            key: 'amount',
                            label: 'Refund',
                            align: 'end',
                            render: (r) => <span className="font-semibold">{money(r.amount, { decimals: 2 })}</span>,
                        },
                    ]}
                />
            </Card>
        </Page>
    );
}
