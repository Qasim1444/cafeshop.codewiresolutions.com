import { Badge, btn, Card, fmtDateTime, Page, SearchBox, Table } from '@/components/pos/kit';
import { api, attempt, db } from '@/lib/pos-db';
import { useRole } from '@/lib/pos-store';
import { useState } from 'react';

const tone = { sale: 'success', return: 'danger', stock: 'warn', product: 'primary', expense: 'danger', cash: 'muted' };

export default function ActivityLog() {
    const items = db.activity.use();
    const [q, setQ] = useState('');
    const s = q.trim().toLowerCase();
    const rows = items.filter((a) => !s || a.text.toLowerCase().includes(s) || a.kind.includes(s));
    const isSuper = useRole() === 'super_admin';
    const clear = async () => {
        if (!confirm('Clear the whole activity log?')) return;
        if (await attempt(() => api('DELETE', '/data/activity'), 'Activity log cleared')) db.activity.refresh();
    };
    return (
        <Page
            title="Activity Log"
            description="Sales, refunds, stock and product changes, newest first (last 500)."
            actions={
                isSuper &&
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
                        { key: 'by', label: 'By', className: 'whitespace-nowrap', render: (a) => a.by ?? 'System' },
                    ]}
                />
            </Card>
        </Page>
    );
}
