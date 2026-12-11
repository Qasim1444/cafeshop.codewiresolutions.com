<?php

namespace App\Support;

use App\Models;
use Illuminate\Validation\Rule;

/**
 * Data the POS pages read and write through /data/{resource}.
 *
 *  model   Eloquent model (must provide toApi()).
 *  read    permissions of which any one allows reading the list; [] = any logged-in user.
 *  create/edit/delete  permission needed (false = not allowed through the generic API,
 *          because a dedicated server action does it, e.g. sales or stock changes).
 *  rules   fn (?int $id) => validation rules for the frontend (camelCase) fields.
 *
 * Writes are always checked here on the server; the React buttons only mirror them.
 */
class DataResources
{
    private const REPORTS = ['reports.sales', 'reports.products', 'reports.profit_loss', 'reports.tax', 'reports.expenses', 'reports.stock'];

    public static function all(): array
    {
        $name = ['name' => ['required', 'string', 'max:120']];
        $contact = $name + [
            'phone' => ['nullable', 'string', 'max:40'],
            'email' => ['nullable', 'email', 'max:160'],
            'address' => ['nullable', 'string', 'max:255'],
        ];
        $crud = fn (string $module) => ['create' => "{$module}.create", 'edit' => "{$module}.edit", 'delete' => "{$module}.delete"];

        return [
            'categories' => ['model' => Models\Category::class, 'read' => [], ...$crud('categories'), 'rules' => fn () => $name + [
                'subs' => ['nullable', 'array', 'max:100'], 'subs.*' => ['string', 'max:120'],
            ]],
            'brands' => ['model' => Models\Brand::class, 'read' => [], ...$crud('brands'), 'rules' => fn () => $name],
            'units' => ['model' => Models\Unit::class, 'read' => [], ...$crud('units'), 'rules' => fn () => [
                'name' => ['required', 'string', 'max:60'], 'short' => ['required', 'string', 'max:20'],
            ]],
            'variations' => ['model' => Models\Variation::class, 'read' => [], ...$crud('variations'), 'rules' => fn () => $name + [
                'values' => ['nullable', 'string', 'max:500'],
            ]],
            'products' => ['model' => Models\Product::class, 'read' => [], ...$crud('products'), 'rules' => fn (?int $id) => [
                'name' => ['required', 'string', 'max:160'],
                'desc' => ['nullable', 'string', 'max:500'],
                'sku' => ['required', 'string', 'max:60', Rule::unique('products', 'sku')->ignore($id)],
                'barcode' => ['nullable', 'string', 'max:60', Rule::unique('products', 'barcode')->ignore($id)],
                'cat' => ['nullable', 'integer', 'exists:categories,id'],
                'sub' => ['nullable', 'string', 'max:120'],
                'brand' => ['nullable', 'string', 'max:120'],
                'unit' => ['nullable', 'string', 'max:20'],
                'price' => ['required', 'numeric', 'min:0', 'max:100000000'],
                'cost' => ['nullable', 'numeric', 'min:0', 'max:100000000'],
                'stock' => ['required', 'numeric', 'min:-1000000', 'max:100000000'],
                'alertQty' => ['nullable', 'numeric', 'min:0', 'max:100000000'],
                'image' => ['nullable', 'string', 'max:4000000'], // URL, or a data URL that is saved as a file
            ]],
            'customers' => ['model' => Models\Customer::class, 'read' => ['customers.view'], ...$crud('customers'), 'rules' => fn () => $contact],
            'suppliers' => ['model' => Models\Supplier::class, 'read' => ['suppliers.view', 'purchases.view'], ...$crud('suppliers'), 'rules' => fn () => $contact],
            'stores' => ['model' => Models\Store::class, 'read' => ['stores.view', 'stock_transfers.view'], ...$crud('stores'), 'rules' => fn () => $name + [
                'address' => ['nullable', 'string', 'max:255'], 'phone' => ['nullable', 'string', 'max:40'],
            ]],
            'expenseCategories' => ['model' => Models\ExpenseCategory::class, 'read' => ['expense_categories.view', 'expenses.view', 'reports.expenses', 'reports.profit_loss'], ...$crud('expense_categories'), 'rules' => fn () => $name + [
                'type' => ['required', 'in:staff,shop,assets'],
            ]],
            'expenses' => ['model' => Models\Expense::class, 'read' => ['expenses.view', 'cash_register.view', 'reports.expenses', 'reports.profit_loss', 'dashboard.view'], ...$crud('expenses'), 'rules' => fn () => [
                'date' => ['required', 'date'],
                'amount' => ['required', 'numeric', 'min:0', 'max:100000000'],
                'categoryId' => ['required', 'integer', 'exists:expense_categories,id'],
                'method' => ['required', 'in:cash,bank'],
                'description' => ['nullable', 'string', 'max:1000'],
            ]],
            'employees' => ['model' => Models\Employee::class, 'read' => ['attendance.view'], 'create' => 'attendance.manage', 'edit' => 'attendance.manage', 'delete' => 'attendance.manage', 'rules' => fn () => $name + [
                'position' => ['nullable', 'string', 'max:120'],
            ]],
            'approvals' => ['model' => Models\Approval::class, 'read' => ['approvals.view'], 'create' => 'approvals.view', 'edit' => 'super-admin', 'delete' => false, 'rules' => fn (?int $id) => $id ? [
                'status' => ['required', 'in:approved,rejected'], 'note' => ['nullable', 'string', 'max:1000'],
            ] : [
                'type' => ['required', 'string', 'max:30'], 'title' => ['required', 'string', 'max:160'], 'details' => ['nullable', 'string', 'max:2000'],
            ]],

            // Read through here; written by the dedicated actions in PosService.
            'orders' => ['model' => Models\Sale::class, 'with' => ['items'], 'read' => ['orders.view', 'returns.view', 'pos.view', 'cash_register.view', 'customers.view', 'dashboard.view', ...self::REPORTS], 'create' => 'pos.view', 'edit' => 'orders.edit', 'delete' => 'orders.delete'],
            'returns' => ['model' => Models\SaleReturn::class, 'read' => ['orders.view', 'returns.view', 'cash_register.view', 'dashboard.view', ...self::REPORTS], 'create' => 'orders.refund', 'edit' => false, 'delete' => false],
            'purchases' => ['model' => Models\Purchase::class, 'with' => ['items'], 'read' => ['purchases.view', 'dashboard.view'], 'create' => 'purchases.create', 'edit' => 'purchases.edit', 'delete' => 'purchases.delete'],
            'adjustments' => ['model' => Models\StockAdjustment::class, 'read' => ['stock_adjustments.view', 'stock.view'], 'create' => 'stock_adjustments.create', 'edit' => false, 'delete' => 'stock_adjustments.delete'],
            'transfers' => ['model' => Models\StockTransfer::class, 'read' => ['stock_transfers.view', 'stock.view'], 'create' => 'stock_transfers.create', 'edit' => false, 'delete' => false],
            'cashSessions' => ['model' => Models\CashSession::class, 'read' => ['cash_register.view', 'dashboard.view'], 'create' => 'cash_register.manage', 'edit' => 'cash_register.manage', 'delete' => false],
            'held' => ['model' => Models\HeldOrder::class, 'read' => ['pos.view', 'held_orders.view'], 'create' => 'pos.view', 'edit' => false, 'delete' => ['pos.view', 'held_orders.delete']],
            'attendance' => ['model' => Models\AttendanceRecord::class, 'read' => ['attendance.view'], 'create' => 'attendance.view', 'edit' => 'attendance.view', 'delete' => false],
            'activity' => ['model' => Models\ActivityLog::class, 'with' => ['user:id,name'], 'read' => ['activity_log.view', 'dashboard.view'], 'limit' => 500, 'create' => false, 'edit' => false, 'delete' => false],
        ] + self::custom();
    }

    /** One resource per Super Admin-built module: "mod{id}", with rules made from its fields. */
    private static function custom(): array
    {
        $out = [];
        foreach (Models\CustomModule::cached() as $m) {
            $k = $m['key'];
            $out["mod{$m['id']}"] = [
                'model' => Models\CustomRecord::class, 'with' => ['user:id,name'], 'module_id' => $m['id'], 'label' => $m['name'],
                'read' => ["{$k}.view"], 'create' => "{$k}.create", 'edit' => "{$k}.edit", 'delete' => "{$k}.delete",
                'rules' => fn () => self::fieldRules($m['fields']),
            ];
        }

        return $out;
    }

    /** Validation rules for a custom module's fields. */
    public static function fieldRules(array $fields): array
    {
        $rules = [];
        foreach ($fields as $f) {
            $base = ($f['required'] ?? false) ? ['required'] : ['nullable'];
            $rules[$f['key']] = [...$base, ...match ($f['type']) {
                'number' => ['numeric', 'min:-1000000000', 'max:1000000000'],
                'date' => ['date'],
                'textarea' => ['string', 'max:2000'],
                'select' => ['string', Rule::in($f['options'] ?? [])],
                default => ['string', 'max:255'],
            }];
        }

        return $rules;
    }

    public static function get(string $key): array
    {
        return self::all()[$key] ?? abort(404);
    }

    /** Is the user allowed? $perm is a permission, a list (any of), 'super-admin', or false. */
    public static function allows($user, string|array|false $perm): bool
    {
        if ($perm === false) {
            return false;
        }
        if ($user->isSuperAdmin()) {
            return true;
        }
        if ($perm === 'super-admin') {
            return false;
        }

        return $perm === [] || $user->hasAnyPermission((array) $perm);
    }
}
