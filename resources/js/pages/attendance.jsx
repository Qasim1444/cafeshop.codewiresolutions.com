import AppLayout from '@/layouts/app-layout';
import { api, attempt, db } from '@/lib/pos-db';
import { localDate, syncSettings, toast, useCan, useSettings } from '@/lib/pos-store';
import { cn } from '@/lib/utils';
import { Head } from '@inertiajs/react';
import { LogIn, LogOut, Trash2, UserPlus } from 'lucide-react';
import { useEffect, useState } from 'react';

const inputCls =
    'h-10 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/25';
const time = (iso) => (iso ? new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '—');
const duration = (from, to) => {
    const mins = Math.max(0, Math.round((new Date(to) - new Date(from)) / 60000));
    return `${Math.floor(mins / 60)}h ${String(mins % 60).padStart(2, '0')}m`;
};
/** Staff, clock-ins and shift rules are saved on the server (shared by every counter). */
const attendance = {
    clockIn: (employeeId, name) => attempt(() => db.attendance.add({ employeeId }), `${name} clocked in`),
    clockOut: (recordId, name) => attempt(() => db.attendance.update(recordId), `${name} clocked out`),
    addEmployee: (name, position) => attempt(() => db.employees.add({ name, position }), `${name} added`),
    removeEmployee: (id) => attempt(() => db.employees.remove(id), 'Employee removed'),
    setShift: (shiftStart, graceMinutes) =>
        attempt(async () => syncSettings(await api('PUT', '/data/shift', { shiftStart, graceMinutes })), 'Shift rules saved'),
};
const initials = (name) =>
    name
        .split(' ')
        .map((p) => p[0])
        .join('')
        .slice(0, 2)
        .toUpperCase();

export default function Attendance() {
    const employees = db.employees.use();
    const records = db.attendance.use();
    const { shiftStart, graceMinutes } = useSettings();
    const canManage = useCan()('attendance.manage');
    const today = localDate();
    const [date, setDate] = useState(today);
    const isToday = date === today;
    const [, tick] = useState(0);
    useEffect(() => {
        const t = setInterval(() => tick((n) => n + 1), 60000); // keep "hours so far" fresh
        return () => clearInterval(t);
    }, []);

    const [h, m] = shiftStart.split(':').map(Number);
    const isLate = (iso) => {
        const d = new Date(iso);
        return d.getHours() * 60 + d.getMinutes() > h * 60 + m + Number(graceMinutes);
    };
    const rows = employees.map((e) => {
        const rec = records.find((r) => r.employeeId === e.id && r.date === date);
        const status = !rec ? (isToday ? 'not-in' : 'absent') : !rec.out ? 'on-shift' : 'done';
        return { e, rec, status, late: rec && isLate(rec.in) };
    });
    const stats = [
        { label: 'Present', value: rows.filter((r) => r.rec).length },
        { label: 'On shift now', value: rows.filter((r) => r.status === 'on-shift').length },
        { label: 'Late', value: rows.filter((r) => r.late).length },
        { label: isToday ? 'Not in yet' : 'Absent', value: rows.filter((r) => !r.rec).length },
    ];

    return (
        <AppLayout>
            <Head title="Attendance" />
            <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                    <h1 className="text-2xl font-bold tracking-tight">Attendance</h1>
                    <p className="text-muted-foreground mt-1 text-sm">
                        Shift starts {shiftStart} · late after {graceMinutes} min
                    </p>
                </div>
                <input
                    type="date"
                    max={today}
                    value={date}
                    onChange={(e) => setDate(e.target.value || today)}
                    className={cn(inputCls, 'w-44')}
                    aria-label="Date"
                />
            </div>

            <div className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-4">
                {stats.map((s) => (
                    <div key={s.label} className="border-border bg-card rounded-xl border p-4">
                        <p className="text-muted-foreground text-sm">{s.label}</p>
                        <p className="mt-1 text-2xl font-bold">{s.value}</p>
                    </div>
                ))}
            </div>

            <div className={'mt-6 grid gap-6 xl:grid-cols-[minmax(0,1fr)_320px]'}>
                <section className="border-border bg-card min-w-0 overflow-hidden rounded-xl border">
                    <div className="text-muted-foreground border-border hidden grid-cols-[minmax(0,1.6fr)_repeat(3,minmax(0,1fr))_140px] gap-4 border-b px-5 py-3 text-xs font-medium tracking-wider uppercase md:grid">
                        <span>Employee</span>
                        <span>Clock in</span>
                        <span>Clock out</span>
                        <span>Hours</span>
                        <span className="text-end">{isToday ? 'Action' : 'Status'}</span>
                    </div>
                    <ul className="divide-border divide-y">
                        {rows.map(({ e, rec, status, late }) => (
                            <li
                                key={e.id}
                                className="grid grid-cols-2 items-center gap-x-4 gap-y-2 px-5 py-4 md:grid-cols-[minmax(0,1.6fr)_repeat(3,minmax(0,1fr))_140px]"
                            >
                                <div className="col-span-2 flex min-w-0 items-center gap-3 md:col-span-1">
                                    <span className="bg-accent text-foreground flex size-9 shrink-0 items-center justify-center rounded-full text-xs font-semibold">
                                        {initials(e.name)}
                                    </span>
                                    <div className="min-w-0">
                                        <p className="truncate text-sm font-medium">{e.name}</p>
                                        <p className="text-muted-foreground truncate text-xs">{e.position}</p>
                                    </div>
                                    {canManage && (
                                        <button
                                            type="button"
                                            onClick={() => confirm(`Remove ${e.name}?`) && attendance.removeEmployee(e.id)}
                                            className="text-muted-foreground hover:text-destructive ms-auto p-1 md:hidden"
                                            aria-label={`Remove ${e.name}`}
                                        >
                                            <Trash2 className="size-4" />
                                        </button>
                                    )}
                                </div>
                                <Cell label="In">
                                    {time(rec?.in)}
                                    {late && (
                                        <span className="ms-1.5 rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-600 dark:text-amber-400">
                                            Late
                                        </span>
                                    )}
                                </Cell>
                                <Cell label="Out">{time(rec?.out)}</Cell>
                                <Cell label="Hours">{rec ? duration(rec.in, rec.out ?? new Date()) : '—'}</Cell>
                                <div className="col-span-2 flex items-center justify-end gap-2 md:col-span-1">
                                    {isToday && status === 'not-in' && (
                                        <ActionBtn onClick={() => attendance.clockIn(e.id, e.name)} primary>
                                            <LogIn className="size-4" /> Clock in
                                        </ActionBtn>
                                    )}
                                    {isToday && status === 'on-shift' && (
                                        <ActionBtn onClick={() => attendance.clockOut(rec.id, e.name)}>
                                            <LogOut className="size-4" /> Clock out
                                        </ActionBtn>
                                    )}
                                    {(status === 'done' || status === 'absent') && <StatusBadge status={status} />}
                                    {canManage && (
                                        <button
                                            type="button"
                                            onClick={() => confirm(`Remove ${e.name}?`) && attendance.removeEmployee(e.id)}
                                            className="text-muted-foreground hover:text-destructive hidden p-1 md:block"
                                            aria-label={`Remove ${e.name}`}
                                        >
                                            <Trash2 className="size-4" />
                                        </button>
                                    )}
                                </div>
                            </li>
                        ))}
                        {!rows.length && <li className="text-muted-foreground py-12 text-center text-sm">No employees yet</li>}
                    </ul>
                </section>

                {canManage && (
                    <div className="space-y-6">
                        <AddEmployee />
                        <ShiftRules key={`${shiftStart}-${graceMinutes}`} shiftStart={shiftStart} graceMinutes={graceMinutes} />
                    </div>
                )}
            </div>
        </AppLayout>
    );
}

function Cell({ label, children }) {
    return (
        <p className="text-sm">
            <span className="text-muted-foreground me-1.5 text-xs md:hidden">{label}</span>
            {children}
        </p>
    );
}
function ActionBtn({ onClick, primary, children }) {
    return (
        <button
            type="button"
            onClick={onClick}
            className={cn(
                'flex h-9 items-center gap-1.5 rounded-lg px-3 text-sm font-medium transition',
                primary ? 'bg-primary text-primary-foreground hover:bg-primary/90' : 'border-border hover:bg-accent border',
            )}
        >
            {children}
        </button>
    );
}
function StatusBadge({ status }) {
    return (
        <span
            className={cn(
                'rounded-md px-2 py-1 text-xs font-semibold',
                status === 'done' ? 'bg-success/15 text-success' : 'bg-destructive/15 text-destructive',
            )}
        >
            {status === 'done' ? 'Completed' : 'Absent'}
        </span>
    );
}
function AddEmployee() {
    const [name, setName] = useState('');
    const [position, setPosition] = useState('');
    const submit = async (e) => {
        e.preventDefault();
        if (!name.trim()) return toast('Enter the employee name', 'error');
        if (await attendance.addEmployee(name.trim(), position.trim() || 'Staff')) {
            setName('');
            setPosition('');
        }
    };
    return (
        <form onSubmit={submit} className="border-border bg-card space-y-3 rounded-xl border p-5">
            <h2 className="font-semibold">Add employee</h2>
            <input className={inputCls} maxLength={60} placeholder="Full name" value={name} onChange={(e) => setName(e.target.value)} />
            <input
                className={inputCls}
                maxLength={40}
                placeholder="Position (e.g. Cashier)"
                value={position}
                onChange={(e) => setPosition(e.target.value)}
            />
            <button
                type="submit"
                className="bg-primary text-primary-foreground hover:bg-primary/90 flex h-10 w-full items-center justify-center gap-2 rounded-lg text-sm font-semibold"
            >
                <UserPlus className="size-4" /> Add
            </button>
        </form>
    );
}
function ShiftRules({ shiftStart, graceMinutes }) {
    const [start, setStart] = useState(shiftStart);
    const [grace, setGrace] = useState(graceMinutes);
    const save = (e) => {
        e.preventDefault();
        attendance.setShift(start || '09:00', Math.min(120, Math.max(0, Number(grace) || 0)));
    };
    return (
        <form onSubmit={save} className="border-border bg-card space-y-3 rounded-xl border p-5">
            <h2 className="font-semibold">Shift rules</h2>
            <div className="grid grid-cols-2 gap-3">
                <label className="space-y-1.5">
                    <span className="text-muted-foreground text-xs">Shift starts</span>
                    <input type="time" className={inputCls} value={start} onChange={(e) => setStart(e.target.value)} />
                </label>
                <label className="space-y-1.5">
                    <span className="text-muted-foreground text-xs">Grace (min)</span>
                    <input type="number" min={0} max={120} className={inputCls} value={grace} onChange={(e) => setGrace(e.target.value)} />
                </label>
            </div>
            <button type="submit" className="border-border hover:bg-accent h-10 w-full rounded-lg border text-sm font-semibold">
                Save
            </button>
        </form>
    );
}
