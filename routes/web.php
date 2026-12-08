<?php

use App\Http\Controllers\DailyReportController;
use App\Http\Controllers\SaleController;
use Illuminate\Support\Facades\Route;
use Inertia\Inertia;


/*
|--------------------------------------------------------------------------
| POS frontend pages
|--------------------------------------------------------------------------
| FRONTEND PHASE: these pages are open (no login) and keep their data in the
| browser. When the backend takes over, wrap them in auth middleware and
| give each one a controller.
*/

// Home page = POS dashboard (sidebar + navbar layout)
Route::get('/', function () {
    return Inertia::render('dashboard');
})->name('home');

// Old URL still works (login redirects here) — sends you to the home page
Route::redirect('dashboard', '/')->name('dashboard');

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
    'users' => ['users'],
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

// Admin can open everything except System Settings (Super Admin only, checked in the page until backend roles exist).
Route::get('system-settings', fn () => Inertia::render('system-settings'))->name('pos.system_settings');
Route::get('pos', fn () => Inertia::render('pos'))->name('pos.pos');
Route::get('menu', fn () => Inertia::render('menu'))->name('pos.menu');
Route::get('attendance', fn () => Inertia::render('attendance'))->name('pos.attendance');
Route::get('approvals', fn () => Inertia::render('approvals'))->name('pos.approvals');

// Backend: completed POS sales (any logged-in user) and daily PDF reports (Super Admin only).
Route::middleware('auth')->group(function () {
    Route::post('sales', [SaleController::class, 'store'])->middleware('throttle:120,1')->name('sales.store');

    Route::middleware('can:super-admin')->group(function () {
        Route::get('reports/daily', [DailyReportController::class, 'index'])->name('reports.daily');
        Route::get('reports/daily/{dailyReport}/download', [DailyReportController::class, 'download'])->name('reports.daily.download');
    });
});

require __DIR__.'/settings.php';
require __DIR__.'/auth.php';
