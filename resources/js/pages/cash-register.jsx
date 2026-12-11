import { Badge, btn, Card, Field, fmtDateTime, inputCls, Page, Stats, Table } from '@/components/pos/kit';
import { attempt, counted, db } from '@/lib/pos-db';
import { toast, useCan, useCurrency, useMoney } from '@/lib/pos-store';
import { useState } from 'react';

/** Cash in the drawer since the shift opened: opening + cash sales − cash refunds − cash expenses. */
function shiftCash(session, orders, returns, expenses) {
    const since = (x) => x.createdAt >= session.openedAt && (!session.closedAt || x.createdAt <= session.closedAt);
    const sales = orders.filter((o) => counted(o) && o.payment === 'cash' && since(o)).reduce((t, o) => t + o.total, 0);
    const refunds = returns.filter((r) => r.payment === 'cash' && since(r)).reduce((t, r) => t + r.amount, 0);
    const spent = expenses.filter((e) => e.method === 'cash' && since(e)).reduce((t, e) => t + Number(e.amount), 0);
    return { sales, refunds, spent, expected: Math.round((session.opening + sales - refunds - spent) * 1e6) / 1e6 };
}

export default function CashRegister() {
    const sessions = db.cashSessions.use();
    const orders = db.orders.use();
    const returns = db.returns.use();
    const expenses = db.expenses.use();
    const money = useMoney();
    const can = useCan();
    const canManage = can('cash_register.manage');
    const open = sessions.find((s) => !s.closedAt);
    const [opening, setOpening] = useState('');
    const [counted, setCounted] = useState('');
    const [note, setNote] = useState('');
    const m = (v) => money(v, { decimals: 2 });
    const cur = useCurrency(); // amounts are typed in the store currency, saved in USD

    const openShift = async (e) => {
        e.preventDefault();
        if (!can('cash_register.manage')) return toast("You don't have permission to do this", 'error');
        const amt = cur.toBase(opening);
        if (opening === '' || !(amt >= 0)) return toast('Enter the cash in the drawer', 'error');
        if (await attempt(() => db.cashSessions.add({ opening: amt }), 'Register opened')) setOpening('');
    };
    const closeShift = async (e) => {
        e.preventDefault();
        if (!can('cash_register.manage')) return toast("You don't have permission to do this", 'error');
        const amt = cur.toBase(counted);
        if (counted === '' || !(amt >= 0)) return toast('Count the cash in the drawer first', 'error');
        // The server works out the expected cash from the database when closing.
        if (await attempt(() => db.cashSessions.update(open.id, { counted: amt, note: note.trim() }), 'Register closed')) {
            setCounted('');
            setNote('');
        }
    };

    const live = open && shiftCash(open, orders, returns, expenses);
    return (
        <Page title="Cash Register" description="Open the drawer at the start of a shift and count it at the end.">
            {open ? (
                <>
                    <Stats
                        items={[
                            { label: 'Opening cash', value: m(open.opening), hint: `${open.openedBy} · ${fmtDateTime(open.openedAt)}` },
                            { label: 'Cash sales', value: m(live.sales), tone: 'text-success' },
                            { label: 'Cash refunds + expenses', value: m(live.refunds + live.spent), tone: 'text-destructive' },
                            { label: 'Expected in drawer', value: m(live.expected) },
                        ]}
                    />
                    {canManage && (
                        <Card className="mt-5 max-w-lg p-5">
                            <form onSubmit={closeShift} className="space-y-4">
                                <h2 className="font-semibold">Close shift</h2>
                                <Field label={`Cash counted in drawer (${cur.code}) *`}>
                                    <input
                                        type="number"
                                        min={0}
                                        step="0.01"
                                        className={inputCls}
                                        value={counted}
                                        onChange={(e) => setCounted(e.target.value)}
                                    />
                                </Field>
                                {counted !== '' && (
                                    <p className="text-sm">
                                        Difference:{' '}
                                        <strong className={cur.toBase(counted) - live.expected < 0 ? 'text-destructive' : 'text-success'}>
                                            {m(cur.toBase(counted) - live.expected)}
                                        </strong>
                                    </p>
                                )}
                                <Field label="Note">
                                    <input className={inputCls} maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} />
                                </Field>
                                <button type="submit" className={btn.primary}>
                                    Close register
                                </button>
                            </form>
                        </Card>
                    )}
                </>
            ) : !canManage ? (
                <Card className="text-muted-foreground max-w-lg p-5 text-sm">The register is closed.</Card>
            ) : (
                <Card className="max-w-lg p-5">
                    <form onSubmit={openShift} className="space-y-4">
                        <h2 className="font-semibold">Register is closed</h2>
                        <Field label={`Opening cash in drawer (${cur.code}) *`}>
                            <input
                                type="number"
                                min={0}
                                step="0.01"
                                className={inputCls}
                                value={opening}
                                onChange={(e) => setOpening(e.target.value)}
                                autoFocus
                            />
                        </Field>
                        <button type="submit" className={btn.primary}>
                            Open register
                        </button>
                    </form>
                </Card>
            )}

            <h2 className="mt-8 mb-3 font-semibold">Shift history</h2>
            <Card>
                <Table
                    rows={sessions.filter((s) => s.closedAt)}
                    empty="No closed shifts yet"
                    columns={[
                        { key: 'openedAt', label: 'Opened', render: (s) => `${fmtDateTime(s.openedAt)} · ${s.openedBy}` },
                        { key: 'closedAt', label: 'Closed', render: (s) => `${fmtDateTime(s.closedAt)} · ${s.closedBy}` },
                        { key: 'opening', label: 'Opening', align: 'end', render: (s) => m(s.opening) },
                        { key: 'expected', label: 'Expected', align: 'end', render: (s) => m(s.expected) },
                        { key: 'counted', label: 'Counted', align: 'end', render: (s) => m(s.counted) },
                        {
                            key: 'difference',
                            label: 'Difference',
                            align: 'end',
                            render: (s) => (
                                <Badge tone={s.difference === 0 ? 'success' : s.difference < 0 ? 'danger' : 'warn'}>{m(s.difference)}</Badge>
                            ),
                        },
                        { key: 'note', label: 'Note', render: (s) => s.note || '—' },
                    ]}
                />
            </Card>
        </Page>
    );
}
