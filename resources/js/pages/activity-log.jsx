import { Badge, btn, Card, fmtDateTime, Page, SearchBox, Table } from '@/components/pos/kit';
import { db } from '@/lib/pos-db';
import { toast } from '@/lib/pos-store';
import { useState } from 'react';

const tone = { sale: 'success', return: 'danger', stock: 'warn', product: 'primary', expense: 'danger', cash: 'muted' };

export default function ActivityLog() {
    const items = db.activity.use();
    const [q, setQ] = useState('');
    const s = q.trim().toLowerCase();
    const rows = items.filter((a) => !s || a.text.toLowerCase().includes(s) || a.kind.includes(s));
    const clear = () => {
        if (!confirm('Clear the whole activity log?')) return;
        db.activity.store.set({ items: [] });
        toast('Activity log cleared', 'info');
    };
    return (
        <Page
            title="Activity Log"
            description="Sales, refunds, stock and product changes, newest first (last 500)."
            actions={
                items.length > 0 && (
                    <button type="button" className={btn.outline} onClick={clear}>
                        Clear log
                    </button>
                )
            }
        >
            <Card>
                <div className="border-border border-b p-3">
                    <SearchBox value={q} onChange={setQ} className="max-w-xs" />
                </div>
                <Table
                    rows={rows}
                    empty="No activity yet"
                    columns={[
                        { key: 'createdAt', label: 'When', className: 'whitespace-nowrap', render: (a) => fmtDateTime(a.createdAt) },
                        { key: 'kind', label: 'Type', render: (a) => <Badge tone={tone[a.kind]}>{a.kind}</Badge> },
                        { key: 'text', label: 'What happened' },
                    ]}
                />
            </Card>
        </Page>
    );
}
