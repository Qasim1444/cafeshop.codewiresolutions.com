import {
    BadgeCheck,
    BarChart3,
    Boxes,
    Building2,
    HandCoins,
    History,
    House,
    MonitorSmartphone,
    Package,
    Receipt,
    Settings2,
    ShieldCheck,
    Store,
    Truck,
    UserCheck,
    Users,
    Wallet,
} from 'lucide-react';
/**
 * Site menu (shown on the Menu page). Admin can open everything;
 * `roles: ['super_admin']` marks the only Super Admin-only entry: System Settings.
 */
export const posNav = [
    {
        items: [
            { title: 'Dashboard', icon: House, href: '/dashboard' },
            { title: 'POS Terminal', icon: MonitorSmartphone, href: '/pos' },
        ],
    },
    {
        title: 'Sales',
        items: [
            {
                title: 'Orders',
                icon: Receipt,
                children: [
                    { title: 'All Orders', href: '/orders' },
                    { title: 'Held Orders', href: '/orders/held' },
                    { title: 'Returns', href: '/orders/returns' },
                ],
            },
            { title: 'Customers', icon: Users, href: '/customers' },
            { title: 'Cash Register', icon: Wallet, href: '/cash-register' },
        ],
    },
    {
        title: 'Inventory',
        items: [
            {
                title: 'Products',
                icon: Package,
                children: [
                    { title: 'All Products', href: '/products' },
                    { title: 'Add Product', href: '/products/create' },
                    { title: 'Variations', href: '/products/variations' },
                    { title: 'Categories', href: '/products/categories' },
                    { title: 'Brands', href: '/products/brands' },
                    { title: 'Units', href: '/products/units' },
                    { title: 'Print Barcodes', href: '/products/barcodes' },
                ],
            },
            {
                title: 'Stock',
                icon: Boxes,
                children: [
                    { title: 'Stock Overview', href: '/stock' },
                    { title: 'Adjustments', href: '/stock/adjustments' },
                    { title: 'Transfers', href: '/stock/transfers' },
                ],
            },
            { title: 'Purchases', icon: Truck, href: '/purchases' },
            { title: 'Suppliers', icon: Building2, href: '/suppliers' },
        ],
    },
    {
        title: 'Finance',
        items: [
            {
                title: 'Reports',
                icon: BarChart3,
                children: [
                    { title: 'Sales Report', href: '/reports/sales' },
                    { title: 'Product Report', href: '/reports/products' },
                    { title: 'Profit & Loss', href: '/reports/profit-loss' },
                    { title: 'Tax Report', href: '/reports/tax' },
                    { title: 'Expense Report', href: '/reports/expenses' },
                    { title: 'Stock Report', href: '/reports/stock' },
                ],
            },
            {
                title: 'Expenses',
                icon: HandCoins,
                children: [
                    { title: 'All Expenses', href: '/expenses' },
                    { title: 'Add Expense', href: '/expenses/create' },
                    { title: 'Staff Expenses', href: '/expenses/staff' },
                    { title: 'Shop Expenses', href: '/expenses/shop' },
                    { title: 'Furniture & Equipment', href: '/expenses/assets' },
                    { title: 'Expense Categories', href: '/expenses/categories' },
                ],
            },
        ],
    },
    {
        title: 'Team',
        items: [
            { title: 'Attendance', icon: UserCheck, href: '/attendance' },
            { title: 'Approvals', icon: BadgeCheck, href: '/approvals' },
        ],
    },
    {
        title: 'Administration',
        items: [
            { title: 'Users & Roles', icon: ShieldCheck, href: '/users' },
            { title: 'Stores & Branches', icon: Store, href: '/stores' },
            { title: 'Activity Log', icon: History, href: '/activity-log' },
            { title: 'System Settings', icon: Settings2, href: '/system-settings', roles: ['super_admin'] },
        ],
    },
];
export const canSee = (role, roles) => !roles || roles.includes(role);
/** Menu filtered for a role, with empty groups removed. */
export function navForRole(role) {
    return posNav
        .filter((g) => canSee(role, g.roles))
        .map((g) => ({
            ...g,
            items: g.items
                .filter((i) => canSee(role, i.roles))
                .map((i) => (i.children ? { ...i, children: i.children.filter((c) => canSee(role, c.roles)) } : i)),
        }))
        .filter((g) => g.items.length > 0);
}
/** Which roles may open a URL (undefined = everyone). */
export function rolesForPath(path) {
    for (const g of posNav) {
        for (const i of g.items) {
            if (i.href === path) return i.roles ?? g.roles;
            const c = i.children?.find((c) => c.href === path);
            if (c) return c.roles ?? i.roles ?? g.roles;
        }
    }
    return undefined;
}
