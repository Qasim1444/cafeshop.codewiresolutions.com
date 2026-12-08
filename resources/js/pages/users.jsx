import { Badge, CrudPage } from '@/components/pos/kit';
import { db } from '@/lib/pos-db';
import { roleLabels } from '@/lib/pos-store';

export default function Users() {
    return (
        <CrudPage
            title="Users & Roles"
            description="Staff who use the system. Login accounts are managed on the server."
            singular="User"
            collection={db.staff}
            searchKeys={['name', 'email']}
            fields={[
                { name: 'name', label: 'Name', required: true },
                { name: 'email', label: 'Email', type: 'email' },
                {
                    name: 'role',
                    label: 'Role',
                    type: 'select',
                    required: true,
                    default: 'admin',
                    options: [
                        { value: 'admin', label: 'Admin' },
                        { value: 'super_admin', label: 'Super Admin' },
                    ],
                },
            ]}
            columns={[
                { key: 'name', label: 'Name', render: (r) => <span className="font-medium">{r.name}</span> },
                { key: 'email', label: 'Email', render: (r) => r.email || '—' },
                {
                    key: 'role',
                    label: 'Role',
                    render: (r) => <Badge tone={r.role === 'super_admin' ? 'primary' : 'success'}>{roleLabels[r.role]}</Badge>,
                },
            ]}
            canDelete={(r) =>
                r.role === 'super_admin' && db.staff.get().filter((s) => s.role === 'super_admin').length <= 1 && 'Keep at least one Super Admin'
            }
        />
    );
}
