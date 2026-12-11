import { Badge, btn, Card, Field, fmtDate, fmtDateTime, inputCls, Modal, Page, SearchBox, Stats, Table } from '@/components/pos/kit';
import { cn } from '@/lib/utils';
import { Link, router, useForm } from '@inertiajs/react';
import { Ban, CheckCircle2, Eye, EyeOff, KeyRound, Pencil, Plus, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';

/** Super Admin only: create admin accounts, reset their password, disable or delete them. */
const roleTone = { super_admin: 'primary', manager: 'success', admin: 'muted' };

export default function Admins({ admins, roles }) {
    const [q, setQ] = useState('');
    const [editing, setEditing] = useState(null); // null = closed, {} = new, admin = edit

    const rows = useMemo(() => {
        const s = q.trim().toLowerCase();
        return s ? admins.filter((a) => a.name.toLowerCase().includes(s) || a.email.toLowerCase().includes(s)) : admins;
    }, [admins, q]);
    const active = admins.filter((a) => a.is_active).length;
    const roleLabel = (r) => (r === 'super_admin' ? 'Super Admin' : (roles.find((x) => x.value === r)?.label ?? r));

    const setActive = (a, isActive) => router.put(`/admins/${a.id}`, { name: a.name, email: a.email, is_active: isActive }, { preserveScroll: true });
    const remove = (a) => {
        if (window.confirm(`Delete ${a.name}'s account? They will no longer be able to log in.`)) {
            router.delete(`/admins/${a.id}`, { preserveScroll: true });
        }
    };

    return (
        <Page
            title="Admins"
            description="Admins cannot sign up themselves. Create their account here and give them the email and password to log in."
            actions={
                <button type="button" className={btn.primary} onClick={() => setEditing({})}>
                    <Plus className="size-4" /> Create admin
                </button>
            }
        >
            <Stats
                items={[
                    { label: 'Admins', value: admins.length },
                    { label: 'Active', value: active, tone: 'text-success' },
                    { label: 'Disabled', value: admins.length - active, tone: admins.length - active ? 'text-destructive' : undefined },
                ]}
            />

            <Card className="mt-6">
                <div className="border-border border-b p-4">
                    <SearchBox value={q} onChange={setQ} placeholder="Search name or email" className="w-full sm:max-w-xs" />
                </div>
                <Table
                    rows={rows}
                    empty={admins.length ? 'No admin matches your search' : 'No admins yet. Create the first one.'}
                    columns={[
                        {
                            key: 'name',
                            label: 'Name',
                            render: (a) => (
                                <div>
                                    <p className="font-medium">{a.name}</p>
                                    <p className="text-muted-foreground text-xs">{a.email}</p>
                                </div>
                            ),
                        },
                        {
                            key: 'role',
                            label: 'Role',
                            render: (a) => <Badge tone={roleTone[a.role] ?? 'muted'}>{roleLabel(a.role)}</Badge>,
                        },
                        {
                            key: 'status',
                            label: 'Status',
                            render: (a) => <Badge tone={a.is_active ? 'success' : 'danger'}>{a.is_active ? 'Active' : 'Disabled'}</Badge>,
                        },
                        { key: 'last', label: 'Last login', render: (a) => (a.last_login_at ? fmtDateTime(a.last_login_at) : 'Never') },
                        { key: 'sales', label: 'Sales', align: 'end', render: (a) => a.sales_count },
                        { key: 'created', label: 'Created', render: (a) => (a.created_at ? fmtDate(a.created_at) : '—') },
                        {
                            key: 'actions',
                            label: '',
                            align: 'end',
                            render: (a) => (
                                <div className="flex justify-end gap-1">
                                    {a.role !== 'super_admin' && (
                                        <Link
                                            href={`/permissions?admin=${a.id}`}
                                            className={btn.icon}
                                            aria-label={`Permissions for ${a.name}`}
                                            title="Permissions"
                                        >
                                            <KeyRound className="size-4" />
                                        </Link>
                                    )}
                                    <button
                                        type="button"
                                        className={btn.icon}
                                        onClick={() => setEditing(a)}
                                        aria-label={`Edit ${a.name}`}
                                        title="Edit"
                                    >
                                        <Pencil className="size-4" />
                                    </button>
                                    <button
                                        type="button"
                                        className={a.is_active ? btn.danger : btn.icon}
                                        onClick={() => setActive(a, !a.is_active)}
                                        aria-label={a.is_active ? `Disable ${a.name}` : `Enable ${a.name}`}
                                        title={a.is_active ? 'Disable login' : 'Enable login'}
                                    >
                                        {a.is_active ? <Ban className="size-4" /> : <CheckCircle2 className="size-4" />}
                                    </button>
                                    <button
                                        type="button"
                                        className={btn.danger}
                                        onClick={() => remove(a)}
                                        disabled={a.sales_count > 0}
                                        aria-label={`Delete ${a.name}`}
                                        title={a.sales_count > 0 ? 'Has sales: disable instead' : 'Delete'}
                                    >
                                        <Trash2 className="size-4" />
                                    </button>
                                </div>
                            ),
                        },
                    ]}
                />
            </Card>

            <Modal open={editing !== null} onOpenChange={(o) => !o && setEditing(null)} title={editing?.id ? `Edit ${editing.name}` : 'Create admin'}>
                {editing !== null && <AdminForm key={editing.id ?? 'new'} admin={editing} roles={roles} onDone={() => setEditing(null)} />}
            </Modal>
        </Page>
    );
}

function AdminForm({ admin, roles, onDone }) {
    const isEdit = Boolean(admin.id);
    const [show, setShow] = useState(false);
    const { data, setData, post, put, processing, errors } = useForm({
        name: admin.name ?? '',
        email: admin.email ?? '',
        password: '',
        password_confirmation: '',
        is_active: admin.is_active ?? true,
        role: admin.role ?? 'admin',
    });
    const role = roles.find((r) => r.value === data.role);
    const roleChanged = isEdit && data.role !== admin.role;

    const submit = (e) => {
        e.preventDefault();
        const opts = { preserveScroll: true, onSuccess: onDone };
        if (isEdit) put(`/admins/${admin.id}`, opts);
        else post('/admins', opts);
    };
    const err = (k) => errors[k] && <span className="text-destructive block text-xs">{errors[k]}</span>;

    return (
        <form onSubmit={submit} className="space-y-4" noValidate>
            <Field label="Full name">
                <input className={inputCls} value={data.name} onChange={(e) => setData('name', e.target.value)} required autoFocus maxLength={120} />
                {err('name')}
            </Field>
            <Field label="Email (used to log in)">
                <input
                    type="email"
                    className={inputCls}
                    value={data.email}
                    onChange={(e) => setData('email', e.target.value)}
                    required
                    autoComplete="off"
                />
                {err('email')}
            </Field>
            <Field label="Role">
                <select className={inputCls} value={data.role} onChange={(e) => setData('role', e.target.value)}>
                    {/* A co-owner keeps Super Admin; it is not offered for new accounts. */}
                    {admin.role === 'super_admin' && <option value="super_admin">Super Admin</option>}
                    {roles.map((r) => (
                        <option key={r.value} value={r.value}>
                            {r.label}
                        </option>
                    ))}
                </select>
                <span className="bg-muted text-muted-foreground block rounded-lg px-3 py-2 text-xs">
                    {data.role === 'super_admin' ? 'Co-owner: everything, including settings, admins and permissions.' : role?.description}
                    {roleChanged && data.role === 'manager' && '. They will get every permission.'}
                    {roleChanged && data.role === 'admin' && '. They keep their current permissions; change them on the Permissions page.'}
                </span>
                {err('role')}
            </Field>
            <Field
                label={isEdit ? 'New password' : 'Password'}
                hint={isEdit ? 'Leave empty to keep the current password.' : 'At least 8 characters.'}
            >
                <div className="relative">
                    <input
                        type={show ? 'text' : 'password'}
                        className={cn(inputCls, 'pe-10')}
                        value={data.password}
                        onChange={(e) => setData('password', e.target.value)}
                        required={!isEdit}
                        autoComplete="new-password"
                    />
                    <button
                        type="button"
                        onClick={() => setShow((s) => !s)}
                        className="text-muted-foreground hover:text-foreground absolute inset-y-0 end-0 flex w-10 items-center justify-center"
                        aria-label={show ? 'Hide password' : 'Show password'}
                    >
                        {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                    </button>
                </div>
                {err('password')}
            </Field>
            <Field label="Confirm password">
                <input
                    type={show ? 'text' : 'password'}
                    className={inputCls}
                    value={data.password_confirmation}
                    onChange={(e) => setData('password_confirmation', e.target.value)}
                    required={!isEdit || Boolean(data.password)}
                    autoComplete="new-password"
                />
            </Field>
            {isEdit && (
                <label className="flex items-center gap-3 text-sm">
                    <input
                        type="checkbox"
                        className="accent-primary size-4"
                        checked={data.is_active}
                        onChange={(e) => setData('is_active', e.target.checked)}
                    />
                    Account active (can log in)
                </label>
            )}
            <div className="flex justify-end gap-2 pt-2">
                <button type="button" className={btn.outline} onClick={onDone}>
                    Cancel
                </button>
                <button type="submit" className={btn.primary} disabled={processing}>
                    {isEdit ? 'Save changes' : 'Create admin'}
                </button>
            </div>
        </form>
    );
}
