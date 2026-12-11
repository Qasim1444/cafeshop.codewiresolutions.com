<?php

namespace App\Support;

/**
 * Job roles picked on the Admins page. A role is a starting set of permissions: choosing it
 * ticks those permissions for the person (the Super Admin can still fine-tune them on the
 * Permissions page, which then shows the role as "Custom"). "super_admin" makes a co-owner.
 */
class StaffRoles
{
    public const SUPER_ADMIN = 'super_admin';

    public const CUSTOM = 'custom';

    /** key => [label, description] in dropdown order. */
    public static function all(): array
    {
        return [
            self::SUPER_ADMIN => ['Super Admin', 'Co-owner: everything, including settings, admins and permissions'],
            'manager' => ['Manager', 'Runs the shop: every module, but no system settings or admin accounts'],
            'cashier' => ['Sales keeper (cashier)', 'Sells on the POS, today\'s sales, held orders, customers, cash register'],
            'stock_keeper' => ['Stock keeper', 'Products, stock, purchases and suppliers'],
            'accountant' => ['Accountant', 'Reports, expenses, purchase payments; sees sales but cannot sell'],
            'viewer' => ['Viewer (view only)', 'Sees every page, cannot change anything'],
            self::CUSTOM => ['Custom', 'Pick each permission yourself on the Permissions page'],
        ];
    }

    public static function keys(): array
    {
        return array_keys(self::all());
    }

    /** Permissions a staff role starts with (null for Super Admin and Custom). */
    public static function permissions(string $role): ?array
    {
        $crud = fn (string ...$modules) => collect($modules)->flatMap(fn ($m) => ["{$m}.view", "{$m}.create", "{$m}.edit", "{$m}.delete"])->all();
        $list = match ($role) {
            'manager' => Permissions::keys(),
            'cashier' => [
                'pos.view', 'pos.today', 'held_orders.view', 'held_orders.delete', 'customers.view', 'customers.create',
                'cash_register.view', 'cash_register.manage', 'orders.view', 'returns.view', 'attendance.view',
            ],
            'stock_keeper' => [
                ...$crud('products', 'categories', 'brands', 'units', 'variations', 'suppliers'), 'barcodes.view',
                'stock.view', 'stock_adjustments.view', 'stock_adjustments.create', 'stock_transfers.view', 'stock_transfers.create',
                'purchases.view', 'purchases.create', 'reports.stock', 'attendance.view',
            ],
            'accountant' => [
                'dashboard.view', 'orders.view', 'returns.view', 'cash_register.view', 'customers.view', 'suppliers.view',
                'purchases.view', 'purchases.edit', ...$crud('expenses', 'expense_categories'), 'activity_log.view', 'attendance.view',
                'reports.sales', 'reports.products', 'reports.profit_loss', 'reports.tax', 'reports.expenses', 'reports.stock',
            ],
            'viewer' => Permissions::readOnlyKeys(),
            default => null,
        };

        return $list === null ? null : Permissions::normalize($list);
    }

    /** The staff role whose permissions match exactly, otherwise Custom. */
    public static function matching(array $permissions): string
    {
        $have = Permissions::normalize($permissions);
        foreach (self::keys() as $role) {
            $p = self::permissions($role);
            if ($p !== null && $p === $have) {
                return $role;
            }
        }

        return self::CUSTOM;
    }

    /** For the pages: [{value, label, description, permissions}] (permissions null = not a preset). */
    public static function forPage(): array
    {
        return collect(self::all())->map(fn ($d, $k) => [
            'value' => $k, 'label' => $d[0], 'description' => $d[1], 'permissions' => self::permissions($k),
        ])->values()->all();
    }
}
