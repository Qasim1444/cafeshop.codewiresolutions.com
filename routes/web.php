<?php

use App\Http\Controllers\AdminController;
use App\Http\Controllers\CustomModuleController;
use App\Http\Controllers\DailyReportController;
use App\Http\Controllers\DataController;
use App\Http\Controllers\ImportController;
use App\Http\Controllers\NotificationController;
use App\Http\Controllers\PermissionController;
use App\Http\Controllers\SettingsController;
use App\Support\Permissions;
use Illuminate\Support\Facades\Route;
use Inertia\Inertia;

/*
|--------------------------------------------------------------------------
| POS frontend pages
|--------------------------------------------------------------------------
| Every page needs a login. There is no public sign-up: the first Super Admin
| is created with `php artisan pos:create-super-admin`, and the Super Admin
| creates admin accounts on the Admins page. Pages not yet moved to the
| backend still keep their data in the browser.
*/

// Home: POS terminal if allowed, otherwise the user's first permitted page (guests go to login).
Route::get('/', function () {
    $user = auth()->user();
    if (! $user) {
        return redirect()->route('login');
    }

    return redirect($user->hasPermission('pos.view') ? '/pos' : Permissions::homePath($user));
})->name('home');

// `permission` checks each page against App\Support\Permissions (Super Admin passes).
// A new page route added in this group appears on the Permissions page automatically.
Route::middleware(['auth', 'permission'])->group(function () {

    // POS dashboard (sidebar + navbar layout)
    Route::get('dashboard', fn () => Inertia::render('dashboard'))->name('dashboard');

    // Page URL => [Inertia page, props]. All of these work on browser-saved data for now.
    $pages = [
        'orders' => ['orders/index'],
        'orders/held' => ['orders/held'],
        'orders/returns' => ['orders/returns'],
        'customers' => ['customers'],
        'cash-register' => ['cash-register'],
        'products' => ['products/index'],
        'products/create' => ['products/create'],
        'products/variations' => ['products/variations'],
        'products/categories' => ['products/categories'],
        'products/brands' => ['products/brands'],
        'products/units' => ['products/units'],
        'products/barcodes' => ['products/barcodes'],
        'stock' => ['stock/index'],
        'stock/adjustments' => ['stock/adjustments'],
        'stock/transfers' => ['stock/transfers'],
        'purchases' => ['purchases'],
        'suppliers' => ['suppliers'],
        'reports/sales' => ['reports/report', ['kind' => 'sales']],
        'reports/products' => ['reports/report', ['kind' => 'products']],
        'reports/profit-loss' => ['reports/report', ['kind' => 'profit-loss']],
        'reports/tax' => ['reports/report', ['kind' => 'tax']],
        'reports/expenses' => ['reports/report', ['kind' => 'expenses']],
        'reports/stock' => ['reports/report', ['kind' => 'stock']],
        'expenses' => ['expenses/index'],
        'expenses/create' => ['expenses/create'],
        'expenses/staff' => ['expenses/index', ['type' => 'staff', 'title' => 'Staff Expenses']],
        'expenses/shop' => ['expenses/index', ['type' => 'shop', 'title' => 'Shop Expenses']],
        'expenses/assets' => ['expenses/index', ['type' => 'assets', 'title' => 'Furniture & Equipment']],
        'expenses/categories' => ['expenses/categories'],
        'stores' => ['stores'],
        'activity-log' => ['activity-log'],
        'notifications' => ['notifications'],
        'faq' => ['faq'],
    ];

    foreach ($pages as $path => $def) {
        [$page, $props] = $def + [1 => []];
        Route::get($path, fn () => Inertia::render($page, $props))
            ->name('pos.'.str_replace(['/', '-'], ['.', '_'], $path));
    }

    Route::get('pos', fn () => Inertia::render('pos'))->name('pos.pos');
    // Back-office home: Dashboard, or the first page this admin may open.
    Route::get('menu', fn () => redirect(Permissions::homePath(auth()->user(), except: ['pos'])))->name('pos.menu');
    Route::get('attendance', fn () => Inertia::render('attendance'))->name('pos.attendance');
    Route::get('approvals', fn () => Inertia::render('approvals'))->name('pos.approvals');
    // Pages of Super Admin-built modules; permission custom_{slug}.view (see Permissions::pathOf).
    Route::get('m/{module}', [CustomModuleController::class, 'show'])->where('module', '[a-z0-9-]+')->name('modules.show');

    // Super Admin only: settings, admin accounts, daily PDF reports.
    Route::middleware('can:super-admin')->group(function () {
        Route::get('system-settings', fn () => Inertia::render('system-settings'))->name('pos.system_settings');

        Route::get('admins', [AdminController::class, 'index'])->name('admins.index');
        Route::post('admins', [AdminController::class, 'store'])->middleware('throttle:30,1')->name('admins.store');
        Route::put('admins/{admin}', [AdminController::class, 'update'])->middleware('throttle:30,1')->name('admins.update');
        Route::delete('admins/{admin}', [AdminController::class, 'destroy'])->middleware('throttle:30,1')->name('admins.destroy');

        Route::get('permissions', [PermissionController::class, 'index'])->name('permissions.index');
        Route::put('permissions/{admin}', [PermissionController::class, 'update'])->middleware('throttle:60,1')->name('permissions.update');

        Route::get('modules', [CustomModuleController::class, 'index'])->name('modules.index');
        Route::get('modules/create', [CustomModuleController::class, 'create'])->name('modules.create');
        Route::get('modules/{module}/edit', [CustomModuleController::class, 'edit'])->name('modules.edit');
        Route::post('modules', [CustomModuleController::class, 'store'])->middleware('throttle:30,1')->name('modules.store');
        Route::put('modules/{module}', [CustomModuleController::class, 'update'])->middleware('throttle:30,1')->name('modules.update');
        Route::delete('modules/{module}', [CustomModuleController::class, 'destroy'])->middleware('throttle:30,1')->name('modules.destroy');

        Route::put('data/settings', [SettingsController::class, 'update'])->middleware('throttle:30,1')->name('settings.update');
        Route::get('data/import', [ImportController::class, 'status'])->name('import.status');
        Route::post('data/import', [ImportController::class, 'store'])->middleware('throttle:5,1')->name('import.store');
        Route::delete('data/activity', [DataController::class, 'clearActivity'])->name('activity.clear');

        Route::get('reports/daily', [DailyReportController::class, 'index'])->name('reports.daily');
        Route::get('reports/daily/{dailyReport}/download', [DailyReportController::class, 'download'])->name('reports.daily.download');
    });
});

require __DIR__.'/settings.php';
require __DIR__.'/auth.php';

/*
| JSON data API used by the POS pages. Not in the `permission` page group: every call is
| checked against App\Support\DataResources (read / create / edit / delete per resource).
*/
Route::middleware(['auth', 'throttle:600,1'])->prefix('data')->group(function () {
    Route::get('notifications', [NotificationController::class, 'index'])->name('notifications.index');
    Route::post('notifications/read', [NotificationController::class, 'markRead'])->name('notifications.read');
    Route::put('shift', [SettingsController::class, 'shift'])->name('settings.shift');

    Route::get('batch', [DataController::class, 'batch'])->name('data.batch');
    Route::get('{resource}', [DataController::class, 'index'])->where('resource', '[A-Za-z0-9]+')->name('data.index');
    Route::post('{resource}', [DataController::class, 'store'])->where('resource', '[A-Za-z0-9]+')->name('data.store');
    Route::put('{resource}/{id}', [DataController::class, 'update'])->where(['resource' => '[A-Za-z0-9]+', 'id' => '[0-9]+'])->name('data.update');
    Route::delete('{resource}/{id}', [DataController::class, 'destroy'])->where(['resource' => '[A-Za-z0-9]+', 'id' => '[0-9]+'])->name('data.destroy');
});
