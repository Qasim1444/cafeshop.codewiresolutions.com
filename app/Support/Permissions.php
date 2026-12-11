<?php

namespace App\Support;

use App\Models\CustomModule;
use App\Models\User;
use Illuminate\Routing\Route as RouteDef;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\Str;

/**
 * Single source of truth for admin permissions.
 *
 * A permission is "<module>.<action>", e.g. "products.create". Each module lists its
 * actions and the route paths it guards (path => actions that open it). The
 * CheckModulePermission middleware, the sidebar and the Permissions page all read this.
 *
 * New modules: add an entry below to give it custom actions. Any new page route placed in
 * the `permission` middleware group without an entry is picked up automatically
 * (group "Other", action "view"), so it shows on the Permissions page with no extra work.
 * The Super Admin always has every permission.
 */
class Permissions
{
    private const CRUD = ['view' => 'View', 'create' => 'Create', 'edit' => 'Edit', 'delete' => 'Delete'];

    /** Pages every logged-in user may open. */
    private const ALWAYS_ALLOWED = ['menu', 'notifications', 'faq'];

    private static ?array $modules = null;

    private static function defined(): array
    {
        $crud = self::CRUD;

        return [
            'dashboard' => ['label' => 'Dashboard', 'group' => 'General', 'actions' => ['view' => 'View'], 'paths' => ['dashboard' => ['view']]],

            'pos' => ['label' => 'POS terminal', 'group' => 'Sales', 'actions' => ['view' => 'Sell', 'discount' => 'Give discount', 'today' => "Today's sales list"], 'paths' => ['pos' => ['view']]],
            'orders' => ['label' => 'All orders', 'group' => 'Sales', 'actions' => [
                'view' => 'View', 'refund' => 'Refund', 'edit' => 'Correct a sale (items, payment, customer)', 'delete' => 'Void a sale',
            ], 'paths' => ['orders' => ['view']]],
            'held_orders' => ['label' => 'Held orders', 'group' => 'Sales', 'actions' => ['view' => 'View', 'delete' => 'Delete'], 'paths' => ['orders/held' => ['view']]],
            'returns' => ['label' => 'Returns', 'group' => 'Sales', 'actions' => ['view' => 'View'], 'paths' => ['orders/returns' => ['view']]],
            'customers' => ['label' => 'Customers', 'group' => 'Sales', 'actions' => $crud, 'paths' => ['customers' => ['view']]],
            'cash_register' => ['label' => 'Cash register', 'group' => 'Sales', 'actions' => ['view' => 'View', 'manage' => 'Open / close'], 'paths' => ['cash-register' => ['view']]],

            'products' => ['label' => 'Products', 'group' => 'Products', 'actions' => $crud, 'paths' => ['products' => ['view'], 'products/create' => ['create'], 'products/create?id' => ['edit']]],
            'categories' => ['label' => 'Categories', 'group' => 'Products', 'actions' => $crud, 'paths' => ['products/categories' => ['view']]],
            'brands' => ['label' => 'Brands', 'group' => 'Products', 'actions' => $crud, 'paths' => ['products/brands' => ['view']]],
            'units' => ['label' => 'Units', 'group' => 'Products', 'actions' => $crud, 'paths' => ['products/units' => ['view']]],
            'variations' => ['label' => 'Variations', 'group' => 'Products', 'actions' => $crud, 'paths' => ['products/variations' => ['view']]],
            'barcodes' => ['label' => 'Barcode labels', 'group' => 'Products', 'actions' => ['view' => 'View & print'], 'paths' => ['products/barcodes' => ['view']]],

            'stock' => ['label' => 'Stock levels', 'group' => 'Inventory', 'actions' => ['view' => 'View'], 'paths' => ['stock' => ['view']]],
            'stock_adjustments' => ['label' => 'Stock adjustments', 'group' => 'Inventory', 'actions' => ['view' => 'View', 'create' => 'Create', 'delete' => 'Undo an adjustment'], 'paths' => ['stock/adjustments' => ['view']]],
            'stock_transfers' => ['label' => 'Stock transfers', 'group' => 'Inventory', 'actions' => ['view' => 'View', 'create' => 'Create'], 'paths' => ['stock/transfers' => ['view']]],
            'purchases' => ['label' => 'Purchases', 'group' => 'Inventory', 'actions' => ['view' => 'View', 'create' => 'Create', 'edit' => 'Mark paid', 'delete' => 'Delete (takes stock back out)'], 'paths' => ['purchases' => ['view']]],
            'suppliers' => ['label' => 'Suppliers', 'group' => 'Inventory', 'actions' => $crud, 'paths' => ['suppliers' => ['view']]],

            'expenses' => ['label' => 'Expenses', 'group' => 'Expenses', 'actions' => $crud, 'paths' => [
                'expenses' => ['view'], 'expenses/staff' => ['view'], 'expenses/shop' => ['view'], 'expenses/assets' => ['view'], 'expenses/create' => ['create'],
            ]],
            'expense_categories' => ['label' => 'Expense categories', 'group' => 'Expenses', 'actions' => $crud, 'paths' => ['expenses/categories' => ['view']]],

            'reports' => ['label' => 'Reports', 'group' => 'Reports', 'actions' => [
                'sales' => 'Sales', 'products' => 'Products', 'profit_loss' => 'Profit & loss', 'tax' => 'Tax', 'expenses' => 'Expenses', 'stock' => 'Stock',
            ], 'paths' => [
                'reports/sales' => ['sales'], 'reports/products' => ['products'], 'reports/profit-loss' => ['profit_loss'],
                'reports/tax' => ['tax'], 'reports/expenses' => ['expenses'], 'reports/stock' => ['stock'],
            ]],

            'attendance' => ['label' => 'Attendance', 'group' => 'Team', 'actions' => ['view' => 'Clock in / out', 'manage' => 'Staff & shift'], 'paths' => ['attendance' => ['view']]],
            'approvals' => ['label' => 'Approvals', 'group' => 'Team', 'actions' => ['view' => 'View & request'], 'paths' => ['approvals' => ['view']]],
            'stores' => ['label' => 'Stores & branches', 'group' => 'Administration', 'actions' => $crud, 'paths' => ['stores' => ['view']]],
            'activity_log' => ['label' => 'Activity log', 'group' => 'Administration', 'actions' => ['view' => 'View'], 'paths' => ['activity-log' => ['view']]],
        ];
    }

    /** Defined modules plus any page route that has no entry yet. */
    public static function modules(): array
    {
        if (self::$modules !== null) {
            return self::$modules;
        }
        self::$keys = null;

        $modules = self::defined();
        // Modules the Super Admin built on the Modules page (page /m/{slug}).
        foreach (CustomModule::cached() as $m) {
            $modules[$m['key']] = ['label' => $m['name'], 'group' => $m['group'], 'actions' => self::CRUD, 'paths' => ["m/{$m['slug']}" => ['view']], 'custom' => true];
        }
        $known = array_merge(self::ALWAYS_ALLOWED, ...array_map(fn ($m) => array_keys($m['paths']), array_values($modules)));

        foreach (Route::getRoutes() as $route) {
            /** @var RouteDef $route */
            $uri = $route->uri();
            $mw = $route->gatherMiddleware();
            if (! in_array('GET', $route->methods(), true) || ! in_array('permission', $mw, true)
                || in_array('can:super-admin', $mw, true) || str_contains($uri, '{') || in_array($uri, $known, true)) {
                continue;
            }
            $key = Str::slug($uri, '_');
            $modules[$key] ??= ['label' => Str::headline(str_replace('/', ' ', $uri)), 'group' => 'Other', 'actions' => ['view' => 'View'], 'paths' => []];
            $modules[$key]['paths'][$uri] = ['view'];
        }

        return self::$modules = $modules;
    }

    private static ?array $keys = null;

    /** Every valid permission key. */
    public static function keys(): array
    {
        if (self::$keys !== null && self::$modules !== null) {
            return self::$keys;
        }
        $keys = [];
        foreach (self::modules() as $key => $m) {
            foreach (array_keys($m['actions']) as $action) {
                $keys[] = "{$key}.{$action}";
            }
        }

        return self::$keys = $keys;
    }

    /**
     * Permissions that open a route: null = not guarded by this registry.
     *
     * @return array<int, string>|null
     */
    public static function forRoute(string $method, string $uri, array $query = []): ?array
    {
        $path = $method === 'GET' || $method === 'HEAD' ? $uri : "{$method} {$uri}";
        // A path may need other permissions when a query parameter is present, e.g. products/create?id (= edit).
        foreach (array_keys($query) as $param) {
            if (is_string($param) && ($found = self::forRoute($method, "{$path}?{$param}")) !== null) {
                return $found;
            }
        }
        if (in_array($path, self::ALWAYS_ALLOWED, true)) {
            return [];
        }
        foreach (self::modules() as $key => $m) {
            if (isset($m['paths'][$path])) {
                return array_map(fn ($a) => "{$key}.{$a}", $m['paths'][$path]);
            }
        }

        return null;
    }

    /** Path used to look a route up: the real path for /m/{module} pages, otherwise the route pattern. */
    public static function pathOf(\Illuminate\Http\Request $request): ?string
    {
        $route = $request->route();
        if (! $route) {
            return null;
        }

        return $route->uri() === 'm/{module}' ? $request->path() : $route->uri();
    }

    /** Forget the per-request cache (after a module was added, renamed or removed). */
    public static function flush(): void
    {
        self::$modules = null;
        self::$keys = null;
    }

    /** Module key for a route (lets a page know which permissions apply to it). */
    public static function moduleFor(string $uri): ?string
    {
        foreach (self::modules() as $key => $m) {
            if (isset($m['paths'][$uri])) {
                return $key;
            }
        }

        return null;
    }

    /** Blocked keys for an allowed list (after the "any action implies view" rule). */
    public static function deniedFor(array $granted): array
    {
        return array_values(array_diff(self::keys(), self::normalize($granted)));
    }

    /** Keep only known keys; any action implies "view" when the module has it. */
    public static function normalize(array $permissions): array
    {
        $valid = array_flip(self::keys());
        $out = [];
        foreach ($permissions as $p) {
            if (! is_string($p) || ! isset($valid[$p])) {
                continue;
            }
            $out[$p] = true;
            $view = Str::before($p, '.').'.view';
            if (isset($valid[$view])) {
                $out[$view] = true;
            }
        }
        $keys = array_keys($out);
        sort($keys);

        return $keys;
    }

    /** Page paths (no leading slash) the user may open: drives the sidebar. */
    public static function allowedPaths(User $user): array
    {
        $paths = self::ALWAYS_ALLOWED;
        foreach (self::modules() as $key => $m) {
            foreach ($m['paths'] as $path => $actions) {
                if (! str_contains($path, ' ') && ! str_contains($path, '?') && collect($actions)->contains(fn ($a) => $user->hasPermission("{$key}.{$a}"))) {
                    $paths[] = $path;
                }
            }
        }

        return $paths;
    }

    /** Where to send the user after login. */
    public static function homePath(User $user, array $except = []): string
    {
        if ($user->isSuperAdmin()) {
            return '/dashboard';
        }
        $allowed = array_values(array_diff(self::allowedPaths($user), $except, ['products/create', 'expenses/create']));
        foreach (['dashboard', 'pos'] as $preferred) {
            if (in_array($preferred, $allowed, true)) {
                return "/{$preferred}";
            }
        }
        $first = collect($allowed)->diff(self::ALWAYS_ALLOWED)->first();

        return $first ? "/{$first}" : '/settings/profile';
    }

    /**
     * Modules whose "view" already lets the admin change something: selling on the POS,
     * clocking in, sending requests. A "view only" admin gets none of these.
     */
    private const VIEW_CHANGES_DATA = ['pos', 'attendance', 'approvals'];

    /** Actions a "view only" admin gets for a module: "view", or every action of a report-style module without one. */
    private static function readOnlyActions(string $key, array $m): array
    {
        if (in_array($key, self::VIEW_CHANGES_DATA, true)) {
            return [];
        }

        return isset($m['actions']['view']) ? ['view'] : array_keys($m['actions']);
    }

    /** Every "view only" key (the Viewer role and the View only setup). */
    public static function readOnlyKeys(): array
    {
        $keys = [];
        foreach (self::modules() as $key => $m) {
            foreach (self::readOnlyActions($key, $m) as $a) {
                $keys[] = "{$key}.{$a}";
            }
        }

        return $keys;
    }

    /** Modules grouped for the Permissions page. */
    public static function forPage(): array
    {
        $groups = [];
        foreach (self::modules() as $key => $m) {
            $groups[$m['group']][] = ['key' => $key, 'label' => $m['label'], 'actions' => $m['actions'], 'readOnly' => self::readOnlyActions($key, $m)];
        }

        return collect($groups)->map(fn ($modules, $group) => ['group' => $group, 'modules' => $modules])->values()->all();
    }
}
