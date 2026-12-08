import { Badge, btn, Card, Empty, Field, fmtDateTime, inputCls, Page } from '@/components/pos/kit';
import { approvalTypes, db, logActivity } from '@/lib/pos-db';
import { roleLabels, toast, useRole } from '@/lib/pos-store';
import { cn } from '@/lib/utils';
import { usePage } from '@inertiajs/react';
import { Check, Send, X } from 'lucide-react';
import { useState } from 'react';

const statusTone = { pending: 'warn', approved: 'success', rejected: 'danger' };
const chip = 'h-9 rounded-full border px-3.5 text-sm font-medium transition';
const chipOn = 'border-primary bg-primary text-primary-foreground';
const chipOff = 'border-border text-foreground/80 hover:bg-accent';

/** Admins ask the Super Admin for things; the Super Admin approves or rejects. */
export default function Approvals() {
    const role = useRole();
    const isSuper = role === 'super_admin';
    const user = usePage().props.auth?.user?.name ?? roleLabels[role];
    const all = db.approvals.use();
    const [tab, setTab] = useState('pending');
    const list = tab === 'all' ? all : all.filter((a) => a.status === tab);
    const count = (s) => all.filter((a) => a.status === s).length;

    return (
        <Page
            title="Approvals"
            description={isSuper ? 'Requests from admins waiting for your decision.' : 'Ask the Super Admin to approve something.'}
        >
            <div className={cn('grid items-start gap-5', !isSuper && 'lg:grid-cols-[minmax(0,1fr)_340px]')}>
                <Card>
                    <div className="border-border flex flex-wrap gap-2 border-b p-3">
                        {['pending', 'approved', 'rejected', 'all'].map((t) => (
                            <button key={t} type="button" onClick={() => setTab(t)} className={cn(chip, 'capitalize', tab === t ? chipOn : chipOff)}>
                                {t}
                                {t !== 'all' && <span className="ms-1.5 opacity-70">{count(t)}</span>}
                            </button>
                        ))}
                    </div>
                    {list.length ? (
                        <ul className="divide-border divide-y">
                            {list.map((a) => (
                                <Request key={a.id} item={a} canDecide={isSuper} by={user} />
                            ))}
                        </ul>
                    ) : (
                        <Empty>No {tab === 'all' ? '' : tab} requests</Empty>
                    )}
                </Card>
                {!isSuper && <NewRequest user={user} />}
            </div>
        </Page>
    );
}

function Request({ item: a, canDecide, by }) {
    const [note, setNote] = useState('');
    const decide = (status) => {
        db.approvals.update(a.id, { status, note: note.trim(), decidedAt: new Date().toISOString(), decidedBy: by });
        logActivity(`Request ${status}: ${a.title}`, 'info');
        toast(status === 'approved' ? 'Request approved' : 'Request rejected', status === 'approved' ? 'success' : 'info');
    };
    return (
        <li className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:justify-between sm:p-5">
            <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={statusTone[a.status]}>{a.status}</Badge>
                    <span className="text-muted-foreground text-xs">{approvalTypes[a.type] ?? a.type}</span>
                </div>
                <p className="mt-1.5 font-medium">{a.title}</p>
                {a.details && <p className="text-muted-foreground mt-0.5 text-sm whitespace-pre-line">{a.details}</p>}
                <p className="text-muted-foreground mt-1.5 text-xs">
                    {a.requestedBy} · {fmtDateTime(a.createdAt)}
                    {a.decidedAt && ` · ${a.status} by ${a.decidedBy} ${fmtDateTime(a.decidedAt)}`}
                </p>
                {a.note && <p className="mt-1.5 text-sm italic">“{a.note}”</p>}
            </div>
            {canDecide && a.status === 'pending' && (
                <div className="flex shrink-0 flex-col gap-2 sm:w-56">
                    <input
                        className={inputCls}
                        maxLength={200}
                        placeholder="Note (optional)"
                        value={note}
                        onChange={(e) => setNote(e.target.value)}
                    />
                    <div className="grid grid-cols-2 gap-2">
                        <button
                            type="button"
                            onClick={() => decide('rejected')}
                            className={cn(btn.outline, 'hover:border-destructive hover:text-destructive h-9')}
                        >
                            <X className="size-4" /> Reject
                        </button>
                        <button type="button" onClick={() => decide('approved')} className={cn(btn.primary, 'h-9')}>
                            <Check className="size-4" /> Approve
                        </button>
                    </div>
                </div>
            )}
        </li>
    );
}

function NewRequest({ user }) {
    const [type, setType] = useState('refund');
    const [title, setTitle] = useState('');
    const [details, setDetails] = useState('');
    const submit = (e) => {
        e.preventDefault();
        if (!title.trim()) return toast('Write what you need approved', 'error');
        db.approvals.add({ type, title: title.trim(), details: details.trim(), requestedBy: user, status: 'pending' });
        logActivity(`Approval requested: ${title.trim()}`, 'info');
        setTitle('');
        setDetails('');
        toast('Request sent to Super Admin', 'info');
    };
    return (
        <Card className="p-5">
            <form onSubmit={submit} className="space-y-4">
                <h2 className="font-semibold">New request</h2>
                <div className="space-y-1.5">
                    <p className="text-sm font-medium">Type</p>
                    <div className="flex flex-wrap gap-2">
                        {Object.entries(approvalTypes).map(([k, label]) => (
                            <button
                                key={k}
                                type="button"
                                onClick={() => setType(k)}
                                className={cn(chip, 'h-8 px-3 text-xs', type === k ? chipOn : chipOff)}
                            >
                                {label}
                            </button>
                        ))}
                    </div>
                </div>
                <Field label="What do you need?">
                    <input
                        className={inputCls}
                        maxLength={120}
                        placeholder="e.g. Refund order #000034"
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                    />
                </Field>
                <Field label="Details">
                    <textarea
                        rows={3}
                        maxLength={500}
                        className={cn(inputCls, 'h-auto py-2')}
                        placeholder="Reason, amount, items…"
                        value={details}
                        onChange={(e) => setDetails(e.target.value)}
                    />
                </Field>
                <button type="submit" className={cn(btn.primary, 'w-full')}>
                    <Send className="size-4" /> Send request
                </button>
            </form>
        </Card>
    );
}
