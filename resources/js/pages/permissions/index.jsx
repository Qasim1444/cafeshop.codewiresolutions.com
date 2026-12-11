import { Badge, btn, Card, Empty, Page, SearchBox } from '@/components/pos/kit';
import { cn } from '@/lib/utils';
import { Link, router } from '@inertiajs/react';
import { Ban, Boxes, Calculator, ChevronDown, ChevronsUpDown, Eye, RotateCcw, Save, ShieldCheck, ShoppingCart, UserRound } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';

/** Everyday till work: sell, see today's sales, held orders, add customers, see the register. */
const roleIcons = { manager: ShieldCheck, cashier: ShoppingCart, stock_keeper: Boxes, accountant: Calculator, viewer: Eye };

const STD = [
    ['view', 'View'],
    ['create', 'Create'],
    ['edit', 'Edit'],
    ['delete', 'Delete'],
];
const STD_KEYS = STD.map(([k]) => k);
const FILTERS = [
    ['all', 'All'],
    ['on', 'Allowed'],
    ['off', 'Blocked'],
    ['changed', 'Changed'],
];

/**
 * Super Admin only. Modules and actions come from Laravel (App\Support\Permissions), so new
 * modules (also those built on the Modules page) show up here automatically. One row per module
 * with a checkbox per action; group and column checkboxes tick many at once. Ticking any action
 * also ticks "View", unticking "View" clears the module (the server applies the same rules).
 */
export default function Permissions({ groups, admins, roles, selected }) {
    const [adminId, setAdminId] = useState(selected);
    const admin = admins.find((a) => a.id === adminId) ?? null;
    const [perms, setPerms] = useState(() => new Set(admin?.permissions ?? []));
    const [saving, setSaving] = useState(false);
    const [q, setQ] = useState('');
    const [closed, setClosed] = useState(() => new Set());
    const [filter, setFilter] = useState('all');

    useEffect(() => setPerms(new Set(admin?.permissions ?? [])), [admin]);
    const saved = useMemo(() => new Set(admin?.permissions ?? []), [admin]);

    const modules = useMemo(() => groups.flatMap((g) => g.modules), [groups]);
    const allKeys = useMemo(() => modules.flatMap((m) => keysOf(m)), [modules]);
    // One-click setups = the roles on the Admins page (from the server) plus "No access".
    const presets = useMemo(() => ({ ...Object.fromEntries(roles.map((r) => [r.value, r.permissions])), none: [] }), [roles]);
    const roleLabel = (k) => (k === 'none' ? 'No access' : (roles.find((r) => r.value === k)?.label ?? 'Custom'));
    const dirty = admin && (perms.size !== admin.permissions.length || admin.permissions.some((p) => !perms.has(p)));
    const presetOf = (set) => Object.keys(presets).find((k) => presets[k].length === set.size && presets[k].every((p) => set.has(p)));

    const update = (fn) =>
        setPerms((prev) => {
            const next = new Set(prev);
            fn(next);
            return next;
        });
    const toggle = (m, action, on) =>
        update((s) => {
            if (on) {
                s.add(`${m.key}.${action}`);
                if (m.actions.view) s.add(`${m.key}.view`);
            } else if (action === 'view') keysOf(m).forEach((k) => s.delete(k));
            else s.delete(`${m.key}.${action}`);
        });
    // Tick or untick many keys at once; "view" follows the same rules as a single tick.
    const setKeys = (list, keys, on) =>
        update((s) => {
            keys.forEach((k) => (on ? s.add(k) : s.delete(k)));
            list.forEach((m) => {
                const mine = keysOf(m);
                if (on && m.actions.view && mine.some((k) => s.has(k))) s.add(`${m.key}.view`);
                if (!on && m.actions.view && !s.has(`${m.key}.view`)) mine.forEach((k) => s.delete(k));
            });
        });
    const setLevel = (list, level) =>
        update((s) =>
            list.forEach((m) => {
                keysOf(m).forEach((k) => s.delete(k));
                const add = level === 'full' ? Object.keys(m.actions) : level === 'view' ? m.readOnly : [];
                add.forEach((a) => s.add(`${m.key}.${a}`));
            }),
        );

    const pick = (id) => {
        if (id === adminId) return;
        if (dirty && !window.confirm('You have unsaved changes. Discard them?')) return;
        setAdminId(id);
        router.replace({ url: `/permissions?admin=${id}`, preserveState: true, preserveScroll: true });
    };
    const save = () => {
        if (!dirty || saving) return;
        setSaving(true);
        router.put(
            `/permissions/${admin.id}`,
            { permissions: [...perms] },
            { preserveScroll: true, preserveState: true, onFinish: () => setSaving(false) },
        );
    };

    // Ctrl+S / Cmd+S saves.
    const saveRef = useRef(save);
    saveRef.current = save;
    useEffect(() => {
        const onKey = (e) => {
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
                e.preventDefault();
                saveRef.current();
            }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, []);

    if (!admins.length) {
        return (
            <Page title="Permissions" description="Choose what each admin can see and do.">
                <Card>
                    <Empty>
                        No admins yet.{' '}
                        <Link href="/admins" className="text-primary font-medium hover:underline">
                            Create an admin first
                        </Link>
                        .
                    </Empty>
                </Card>
            </Page>
        );
    }

    const s = q.trim().toLowerCase();
    const shownGroups = groups
        .map((g) => ({
            ...g,
            modules: g.modules.filter(
                (m) =>
                    (!s || m.label.toLowerCase().includes(s) || g.group.toLowerCase().includes(s)) &&
                    (filter === 'all' ||
                        (filter === 'on' && keysOf(m).some((k) => perms.has(k))) ||
                        (filter === 'off' && !keysOf(m).some((k) => perms.has(k))) ||
                        (filter === 'changed' && keysOf(m).some((k) => perms.has(k) !== saved.has(k)))),
            ),
        }))
        .filter((g) => g.modules.length);
    const active = presetOf(perms);
    const changedCount = modules.filter((m) => keysOf(m).some((k) => perms.has(k) !== saved.has(k))).length;
    const pct = allKeys.length ? Math.round((perms.size / allKeys.length) * 100) : 0;

    return (
        <Page
            title="Permissions"
            description="Choose what each admin can see and do. Anything switched off disappears from their menu and screens, and the server blocks it too."
        >
            <div className="grid gap-6 lg:grid-cols-[280px_minmax(0,1fr)]">
                {/* Admins */}
                <Card className="h-fit p-2 lg:sticky lg:top-20">
                    <p className="text-muted-foreground px-3 pt-2 pb-2 text-xs font-semibold tracking-wider uppercase">Admins · {admins.length}</p>
                    <ul className="flex gap-1 overflow-x-auto lg:flex-col">
                        {admins.map((a) => {
                            const set = a.id === adminId ? perms : new Set(a.permissions);
                            const p = presetOf(set);
                            return (
                                <li key={a.id} className="shrink-0">
                                    <button
                                        type="button"
                                        onClick={() => pick(a.id)}
                                        className={cn(
                                            'flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-start transition',
                                            a.id === adminId ? 'bg-primary/10 ring-primary/30 ring-1' : 'hover:bg-accent',
                                        )}
                                    >
                                        <Avatar name={a.name} />
                                        <span className="min-w-0 flex-1">
                                            <span className="block truncate text-sm font-semibold">{a.name}</span>
                                            <span className="text-muted-foreground block truncate text-xs">
                                                {p ? roleLabel(p) : `Custom · ${set.size}/${allKeys.length}`}
                                            </span>
                                        </span>
                                        {!a.is_active && <Badge tone="danger">off</Badge>}
                                    </button>
                                </li>
                            );
                        })}
                    </ul>
                </Card>

                {admin && (
                    <div className="min-w-0 space-y-5 pb-20">
                        {/* Admin + quick setup */}
                        <Card className="p-5">
                            <div className="flex flex-wrap items-center gap-4">
                                <Avatar name={admin.name} big />
                                <div className="min-w-0 flex-1">
                                    <h2 className="truncate text-lg font-bold">{admin.name}</h2>
                                    <p className="text-muted-foreground truncate text-sm">{admin.email}</p>
                                </div>
                                <div className="w-full sm:w-56">
                                    <div className="mb-1 flex justify-between text-xs">
                                        <span className="text-muted-foreground">Access</span>
                                        <span className="font-semibold">
                                            {perms.size} / {allKeys.length}
                                        </span>
                                    </div>
                                    <div className="bg-muted h-2 overflow-hidden rounded-full">
                                        <div className="bg-primary h-full rounded-full transition-all" style={{ width: `${pct}%` }} />
                                    </div>
                                </div>
                            </div>
                            <p className="text-muted-foreground mt-5 mb-2 text-xs font-semibold tracking-wider uppercase">Quick setup</p>
                            <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                                {roles.map((r) => (
                                    <Preset
                                        key={r.value}
                                        on={active === r.value}
                                        icon={roleIcons[r.value] ?? UserRound}
                                        title={r.label}
                                        text={r.description}
                                        onClick={() => setPerms(new Set(r.permissions))}
                                    />
                                ))}
                                <Preset
                                    on={active === 'none'}
                                    icon={Ban}
                                    title="No access"
                                    text="Can only log in"
                                    onClick={() => setPerms(new Set())}
                                />
                            </div>
                        </Card>

                        <div className="flex flex-wrap items-center gap-2">
                            <SearchBox value={q} onChange={setQ} placeholder="Find a module…" className="w-full sm:max-w-xs" />
                            <div className="bg-muted inline-flex rounded-lg p-0.5" role="tablist" aria-label="Show modules">
                                {FILTERS.map(([k, label]) => (
                                    <button
                                        key={k}
                                        type="button"
                                        role="tab"
                                        aria-selected={filter === k}
                                        onClick={() => setFilter(k)}
                                        className={cn(
                                            'rounded-md px-3 py-1.5 text-xs font-semibold transition',
                                            filter === k ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground',
                                        )}
                                    >
                                        {label}
                                        {k === 'changed' && changedCount > 0 && <span className="ms-1 text-amber-600">{changedCount}</span>}
                                    </button>
                                ))}
                            </div>
                            <button
                                type="button"
                                className={cn(btn.outline, 'ms-auto h-9 text-xs')}
                                onClick={() => setClosed(closed.size ? new Set() : new Set(groups.map((g) => g.group)))}
                            >
                                <ChevronsUpDown className="size-3.5" /> {closed.size ? 'Expand all' : 'Collapse all'}
                            </button>
                        </div>

                        {shownGroups.map((g) => {
                            const isClosed = closed.has(g.group) && !s && filter === 'all';
                            const gKeys = g.modules.flatMap(keysOf);
                            const onCount = gKeys.filter((k) => perms.has(k)).length;
                            const colKeys = (a) => g.modules.filter((m) => m.actions[a]).map((m) => `${m.key}.${a}`);
                            return (
                                <Card key={g.group} className="overflow-hidden">
                                    <div className="overflow-x-auto">
                                        <table className="w-full min-w-[720px] text-sm">
                                            <thead>
                                                <tr className="bg-muted/50 border-border border-b">
                                                    <th className="w-12 py-3 ps-4 text-start">
                                                        <Checkbox
                                                            checked={triState(gKeys, perms)}
                                                            onChange={(on) => setKeys(g.modules, gKeys, on)}
                                                            label={`All of ${g.group}`}
                                                        />
                                                    </th>
                                                    <th className="py-3 pe-3 text-start">
                                                        <button
                                                            type="button"
                                                            className="flex items-center gap-2"
                                                            aria-expanded={!isClosed}
                                                            onClick={() =>
                                                                setClosed((c) => {
                                                                    const n = new Set(c);
                                                                    n.has(g.group) ? n.delete(g.group) : n.add(g.group);
                                                                    return n;
                                                                })
                                                            }
                                                        >
                                                            <ChevronDown
                                                                className={cn('text-muted-foreground size-4 transition', isClosed && '-rotate-90')}
                                                            />
                                                            <span className="font-semibold">{g.group}</span>
                                                            <span className="bg-background text-muted-foreground rounded-full px-2 py-0.5 text-[11px] font-medium">
                                                                {onCount}/{gKeys.length}
                                                            </span>
                                                        </button>
                                                    </th>
                                                    {STD.map(([a, label]) => {
                                                        const keys = colKeys(a);
                                                        return (
                                                            <th
                                                                key={a}
                                                                className="text-muted-foreground w-20 px-2 py-3 text-center text-xs font-semibold"
                                                            >
                                                                <label className="inline-flex cursor-pointer flex-col items-center gap-1.5">
                                                                    {label}
                                                                    {keys.length > 0 ? (
                                                                        <Checkbox
                                                                            checked={triState(keys, perms)}
                                                                            onChange={(on) => setKeys(g.modules, keys, on)}
                                                                            label={`${label} for all of ${g.group}`}
                                                                        />
                                                                    ) : (
                                                                        <span className="h-4" />
                                                                    )}
                                                                </label>
                                                            </th>
                                                        );
                                                    })}
                                                    <th className="text-muted-foreground px-3 py-3 text-start text-xs font-semibold">
                                                        Other actions
                                                    </th>
                                                    <th className="w-28 pe-4" />
                                                </tr>
                                            </thead>
                                            {!isClosed && (
                                                <tbody className="divide-border divide-y">
                                                    {g.modules.map((m) => (
                                                        <ModuleRow
                                                            key={m.key}
                                                            m={m}
                                                            perms={perms}
                                                            changed={keysOf(m).some((k) => perms.has(k) !== saved.has(k))}
                                                            onToggle={(a, on) => toggle(m, a, on)}
                                                            onAll={(on) => setKeys([m], keysOf(m), on)}
                                                            onViewOnly={() => setLevel([m], 'view')}
                                                        />
                                                    ))}
                                                </tbody>
                                            )}
                                        </table>
                                    </div>
                                </Card>
                            );
                        })}
                        {!shownGroups.length && (
                            <Card>
                                <Empty>{s ? `No module matches “${q}”` : 'No modules here'}</Empty>
                            </Card>
                        )}
                    </div>
                )}
            </div>

            {/* Save bar */}
            {admin && dirty && (
                <div className="border-border bg-background/95 fixed inset-x-0 bottom-0 z-40 border-t backdrop-blur lg:ps-64">
                    <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
                        <p className="text-sm">
                            <span className="font-semibold text-amber-600">
                                {changedCount} {changedCount === 1 ? 'module' : 'modules'} changed
                            </span>
                            <span className="text-muted-foreground"> for {admin.name} · Ctrl+S to save</span>
                        </p>
                        <div className="flex gap-2">
                            <button type="button" className={btn.outline} disabled={saving} onClick={() => setPerms(new Set(admin.permissions))}>
                                <RotateCcw className="size-4" /> Undo
                            </button>
                            <button type="button" className={btn.primary} disabled={saving} onClick={save}>
                                <Save className="size-4" /> {saving ? 'Saving…' : 'Save permissions'}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </Page>
    );
}

const keysOf = (m) => Object.keys(m.actions).map((a) => `${m.key}.${a}`);

/** true / false / 'mixed' for a list of keys. */
function triState(keys, perms) {
    const on = keys.filter((k) => perms.has(k)).length;
    return on === 0 ? false : on === keys.length ? true : 'mixed';
}

/** "View only" is offered only where it means something (not for the POS, nor where View is all there is). */
const hasViewLevel = (m) => m.readOnly.length > 0 && m.readOnly.length < Object.keys(m.actions).length;
const isViewOnly = (m, perms) => hasViewLevel(m) && Object.keys(m.actions).every((a) => perms.has(`${m.key}.${a}`) === m.readOnly.includes(a));

function ModuleRow({ m, perms, changed, onToggle, onAll, onViewOnly }) {
    const keys = keysOf(m);
    const state = triState(keys, perms);
    const extra = Object.entries(m.actions).filter(([a]) => !STD_KEYS.includes(a));
    const viewOnly = isViewOnly(m, perms);
    return (
        <tr className={cn('transition-colors', changed ? 'bg-amber-500/5' : 'hover:bg-muted/30')}>
            <td className={cn('py-3 ps-4', changed && 'shadow-[inset_3px_0_0_0_rgb(245,158,11)]')}>
                <Checkbox checked={state} onChange={onAll} label={`All of ${m.label}`} />
            </td>
            <td className="py-3 pe-3">
                <span className={cn('font-medium', state === false && 'text-muted-foreground')}>{m.label}</span>
                {changed && <span className="ms-2 text-[11px] font-semibold text-amber-600">changed</span>}
            </td>
            {STD.map(([a, std]) => (
                <td key={a} className="px-2 py-3 text-center">
                    {m.actions[a] ? (
                        <span className="inline-flex flex-col items-center gap-1">
                            <Checkbox checked={perms.has(`${m.key}.${a}`)} onChange={(on) => onToggle(a, on)} label={`${m.label}: ${m.actions[a]}`} />
                            {m.actions[a] !== std && <span className="text-muted-foreground max-w-24 text-[10px] leading-tight">{m.actions[a]}</span>}
                        </span>
                    ) : (
                        <span className="text-muted-foreground/30">—</span>
                    )}
                </td>
            ))}
            <td className="px-3 py-3">
                {extra.length ? (
                    <div className="flex flex-col gap-1.5">
                        {extra.map(([a, label]) => (
                            <label key={a} className="inline-flex cursor-pointer items-center gap-2 text-[13px]">
                                <Checkbox checked={perms.has(`${m.key}.${a}`)} onChange={(on) => onToggle(a, on)} label={`${m.label}: ${label}`} />
                                <span className={perms.has(`${m.key}.${a}`) ? '' : 'text-muted-foreground'}>{label}</span>
                            </label>
                        ))}
                    </div>
                ) : (
                    <span className="text-muted-foreground/30">—</span>
                )}
            </td>
            <td className="py-3 pe-4 text-end">
                {hasViewLevel(m) &&
                    (viewOnly ? (
                        <Badge tone="primary">view only</Badge>
                    ) : (
                        <button
                            type="button"
                            onClick={onViewOnly}
                            className="text-primary inline-flex items-center gap-1 text-xs font-medium hover:underline"
                        >
                            <Eye className="size-3.5" /> View only
                        </button>
                    ))}
            </td>
        </tr>
    );
}

/** Real checkbox (keyboard and screen-reader friendly) with a dash when only part is ticked. */
function Checkbox({ checked, onChange, label }) {
    const ref = useRef(null);
    useEffect(() => {
        if (ref.current) ref.current.indeterminate = checked === 'mixed';
    }, [checked]);
    return (
        <input
            ref={ref}
            type="checkbox"
            aria-label={label}
            title={label}
            checked={checked === true}
            onChange={(e) => onChange(checked === 'mixed' ? true : e.target.checked)}
            className="border-input accent-primary size-4 cursor-pointer rounded align-middle"
        />
    );
}

function Preset({ on, icon: Icon, title, text, onClick }) {
    return (
        <button
            type="button"
            onClick={onClick}
            aria-pressed={on}
            className={cn(
                'flex items-start gap-3 rounded-xl border p-3 text-start transition',
                on ? 'border-primary bg-primary/5 ring-primary/30 ring-1' : 'border-border hover:border-primary/40 hover:bg-accent/50',
            )}
        >
            <span
                className={cn('flex size-9 shrink-0 items-center justify-center rounded-lg', on ? 'bg-primary text-primary-foreground' : 'bg-muted')}
            >
                <Icon className="size-4" />
            </span>
            <span className="min-w-0">
                <span className="block text-sm font-semibold">{title}</span>
                <span className="text-muted-foreground block text-xs">{text}</span>
            </span>
        </button>
    );
}

function Avatar({ name, big }) {
    const initials = name
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((w) => w[0].toUpperCase())
        .join('');
    return (
        <span
            className={cn(
                'bg-primary/15 text-primary flex shrink-0 items-center justify-center rounded-full font-bold',
                big ? 'size-12 text-base' : 'size-9 text-xs',
            )}
        >
            {initials}
        </span>
    );
}
