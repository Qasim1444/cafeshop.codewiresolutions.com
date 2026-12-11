<?php

namespace App\Http\Controllers;

use App\Models;
use App\Models\ActivityLog;
use App\Models\Setting;
use App\Support\ProductImages;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Arr;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Throwable;

/**
 * One-time move of the data the POS kept in the Super Admin's browser into MySQL.
 * Only runs while the database has no products and no sales, in one transaction:
 * either everything is imported or nothing is. Ids are re-numbered and links remapped.
 */
class ImportController extends Controller
{
    private array $map = [];

    private int $skipped = 0;

    public function status(): JsonResponse
    {
        return response()->json(['needed' => $this->isEmpty()]);
    }

    public function store(Request $request): JsonResponse
    {
        abort_unless($request->user()->isSuperAdmin(), 403);
        if (! $this->isEmpty()) {
            throw ValidationException::withMessages(['import' => 'The database already has data, so nothing was imported.']);
        }
        $data = $request->validate([
            'collections' => ['required', 'array'],
            'collections.*' => ['array', 'max:50000'],
            'settings' => ['nullable', 'array'],
        ]);
        $c = fn (string $key) => array_values(array_filter($data['collections'][$key] ?? [], 'is_array'));

        $counts = DB::transaction(function () use ($c, $data) {
            $n = [];
            $n['categories'] = $this->each($c('categories'), 'categories', fn ($r) => Models\Category::create([
                'name' => $this->str($r['name'] ?? null, 120) ?? 'Category', 'subs' => array_values(array_filter((array) ($r['subs'] ?? []), 'is_string')),
            ]));
            foreach (['brands' => Models\Brand::class, 'variations' => Models\Variation::class] as $key => $model) {
                $n[$key] = $this->each($c($key), $key, fn ($r) => $model::create(array_filter([
                    'name' => $this->str($r['name'] ?? null, 120) ?? '—', 'values' => $key === 'variations' ? $this->str($r['values'] ?? null, 500) : null,
                ], fn ($v) => $v !== null)));
            }
            $n['units'] = $this->each($c('units'), 'units', fn ($r) => Models\Unit::create([
                'name' => $this->str($r['name'] ?? null, 60) ?? 'Unit', 'short' => $this->str($r['short'] ?? null, 20) ?? 'pcs',
            ]));
            foreach (['customers' => Models\Customer::class, 'suppliers' => Models\Supplier::class] as $key => $model) {
                $n[$key] = $this->each($c($key), $key, fn ($r) => $model::create([
                    'name' => $this->str($r['name'] ?? null, 120) ?? '—', 'phone' => $this->str($r['phone'] ?? null, 40),
                    'email' => filter_var($r['email'] ?? '', FILTER_VALIDATE_EMAIL) ?: null, 'address' => $this->str($r['address'] ?? null, 255),
                ]));
            }
            $n['stores'] = $this->each($c('stores'), 'stores', fn ($r) => Models\Store::create([
                'name' => $this->str($r['name'] ?? null, 120) ?? 'Store', 'address' => $this->str($r['address'] ?? null, 255), 'phone' => $this->str($r['phone'] ?? null, 40),
            ]));
            $n['expenseCategories'] = $this->each($c('expenseCategories'), 'expenseCategories', fn ($r) => Models\ExpenseCategory::create([
                'name' => $this->str($r['name'] ?? null, 120) ?? 'Other', 'type' => in_array($r['type'] ?? '', ['staff', 'shop', 'assets'], true) ? $r['type'] : 'shop',
            ]));
            $n['employees'] = $this->each($c('employees'), 'employees', fn ($r) => Models\Employee::create([
                'name' => $this->str($r['name'] ?? null, 120) ?? '—', 'position' => $this->str($r['position'] ?? null, 120),
            ]));

            $skus = [];
            $barcodes = [];
            $n['products'] = $this->each($c('products'), 'products', function ($r) use (&$skus, &$barcodes) {
                $sku = $this->str($r['sku'] ?? null, 60) ?? 'SKU-'.($r['id'] ?? uniqid());
                $sku = isset($skus[$sku]) ? $sku.'-'.count($skus) : $sku;
                $barcode = $this->str($r['barcode'] ?? null, 60);
                $barcode = $barcode && ! isset($barcodes[$barcode]) ? $barcode : null;
                $skus[$sku] = $barcode ? $barcodes[$barcode] = true : true;
                try {
                    $image = ProductImages::store(is_string($r['image'] ?? null) ? $r['image'] : null);
                } catch (Throwable) {
                    $image = null;
                }

                return Models\Product::create([
                    'name' => $this->str($r['name'] ?? null, 160) ?? 'Product', 'description' => $this->str($r['desc'] ?? null, 500),
                    'sku' => $sku, 'barcode' => $barcode, 'category_id' => $this->id('categories', $r['cat'] ?? null),
                    'sub' => $this->str($r['sub'] ?? null, 120), 'brand' => $this->str($r['brand'] ?? null, 120), 'unit' => $this->str($r['unit'] ?? null, 20),
                    'price' => $this->num($r['price'] ?? 0), 'cost' => $this->num($r['cost'] ?? 0), 'stock' => $this->num($r['stock'] ?? 0),
                    'alert_qty' => isset($r['alertQty']) && $r['alertQty'] !== '' ? $this->num($r['alertQty']) : null, 'image' => $image,
                ]);
            });

            $n['expenses'] = $this->each($c('expenses'), 'expenses', fn ($r) => $this->dated(Models\Expense::create([
                'date' => $this->date($r['date'] ?? null), 'amount' => $this->num($r['amount'] ?? 0),
                'expense_category_id' => $this->id('expenseCategories', $r['categoryId'] ?? null),
                'method' => ($r['method'] ?? 'cash') === 'bank' ? 'bank' : 'cash', 'description' => $this->str($r['description'] ?? null, 1000),
            ]), $r));

            $n['orders'] = $this->each(array_reverse($c('orders')), 'orders', function ($r) {
                $sale = Models\Sale::create([
                    'reference' => $this->str($r['ref'] ?? null, 32) ?? '0', 'customer_name' => $this->str($r['customer'] ?? null, 120),
                    'cashier' => $this->str($r['cashier'] ?? null, 120), 'terminal' => $this->str($r['terminal'] ?? null, 40),
                    'status' => in_array($r['status'] ?? '', ['completed', 'refunded', 'partly refunded'], true) ? $r['status'] : 'completed',
                    'payment_method' => in_array($r['payment'] ?? '', ['cash', 'card', 'wallet'], true) ? $r['payment'] : 'cash',
                    'currency' => config('pos.base_currency'), 'discount_percent' => $this->num($r['discountPct'] ?? 0),
                    'tax_rate' => $this->num($r['taxRate'] ?? 0), 'tax_inclusive' => (bool) ($r['taxInclusive'] ?? false), 'service_rate' => $this->num($r['serviceRate'] ?? 0),
                    'subtotal' => $this->num($r['subtotal'] ?? 0), 'discount' => $this->num($r['discount'] ?? 0), 'service' => $this->num($r['service'] ?? 0),
                    'tax' => $this->num($r['tax'] ?? 0), 'total' => $this->num($r['total'] ?? 0),
                    'items_count' => (int) ceil(collect($r['items'] ?? [])->sum('qty')), 'sold_at' => $this->time($r['createdAt'] ?? null),
                ]);
                $returned = [];
                foreach ((array) ($r['returned'] ?? []) as $pid => $qty) {
                    if ($new = $this->id('products', $pid)) {
                        $returned[$new] = $this->num($qty);
                    }
                }
                $sale->forceFill(['invoice_no' => str_pad((string) $sale->id, 6, '0', STR_PAD_LEFT), 'returned' => $returned ?: null])->save();
                foreach ((array) ($r['items'] ?? []) as $i) {
                    $sale->items()->create([
                        'product_id' => $this->id('products', $i['productId'] ?? null), 'name' => $this->str($i['name'] ?? null, 120) ?? 'Item',
                        'sku' => $this->str($i['sku'] ?? null, 40), 'unit_price' => $this->num($i['price'] ?? 0), 'cost' => $this->num($i['cost'] ?? 0),
                        'quantity' => $this->num($i['qty'] ?? 0), 'line_total' => $this->num($i['price'] ?? 0) * $this->num($i['qty'] ?? 0),
                    ]);
                }

                return $sale;
            });

            $n['returns'] = $this->each($c('returns'), 'returns', fn ($r) => ($sale = $this->id('orders', $r['orderId'] ?? null)) ? $this->dated(Models\SaleReturn::create([
                'sale_id' => $sale, 'invoice_no' => Models\Sale::find($sale)?->invoice_no,
                'items' => collect($r['items'] ?? [])->map(fn ($i) => ['productId' => $this->id('products', $i['productId'] ?? null), 'name' => $i['name'] ?? '', 'qty' => $this->num($i['qty'] ?? 0), 'price' => $this->num($i['price'] ?? 0)])->all(),
                'amount' => $this->num($r['amount'] ?? 0), 'reason' => $this->str($r['reason'] ?? null, 500), 'payment' => $r['payment'] ?? 'cash',
            ]), $r) : null);

            $n['purchases'] = $this->each($c('purchases'), 'purchases', function ($r) {
                $p = $this->dated(Models\Purchase::create([
                    'supplier_id' => $this->id('suppliers', $r['supplierId'] ?? null), 'date' => $this->date($r['date'] ?? null),
                    'ref' => $this->str($r['ref'] ?? null, 60), 'paid' => (bool) ($r['paid'] ?? true), 'total' => $this->num($r['total'] ?? 0),
                ]), $r);
                foreach ((array) ($r['items'] ?? []) as $i) {
                    $p->items()->create(['product_id' => $this->id('products', $i['productId'] ?? null), 'name' => $this->str($i['name'] ?? null, 160) ?? 'Item', 'qty' => $this->num($i['qty'] ?? 0), 'cost' => $this->num($i['cost'] ?? 0)]);
                }

                return $p;
            });
            $n['adjustments'] = $this->each($c('adjustments'), 'adjustments', fn ($r) => $this->dated(Models\StockAdjustment::create([
                'product_id' => $this->id('products', $r['productId'] ?? null), 'name' => $this->str($r['name'] ?? null, 160) ?? '—',
                'delta' => $this->num($r['delta'] ?? 0), 'after' => $this->num($r['after'] ?? 0), 'reason' => $this->str($r['reason'] ?? null, 60) ?? 'Other',
                'note' => $this->str($r['note'] ?? null, 500), 'by' => $this->str($r['by'] ?? null, 120),
            ]), $r));
            $n['transfers'] = $this->each($c('transfers'), 'transfers', fn ($r) => $this->dated(Models\StockTransfer::create([
                'product_id' => $this->id('products', $r['productId'] ?? null), 'name' => $this->str($r['name'] ?? null, 160) ?? '—',
                'qty' => $this->num($r['qty'] ?? 0), 'from' => $this->str($r['from'] ?? null, 120) ?? '—', 'to' => $this->str($r['to'] ?? null, 120) ?? '—',
                'note' => $this->str($r['note'] ?? null, 500),
            ]), $r));
            $n['cashSessions'] = $this->each($c('cashSessions'), 'cashSessions', fn ($r) => Models\CashSession::create([
                'opened_at' => $this->time($r['openedAt'] ?? null), 'opened_by' => $this->str($r['openedBy'] ?? null, 120) ?? '—', 'opening' => $this->num($r['opening'] ?? 0),
                'closed_at' => ! empty($r['closedAt']) ? $this->time($r['closedAt']) : null, 'closed_by' => $this->str($r['closedBy'] ?? null, 120),
                'counted' => isset($r['counted']) ? $this->num($r['counted']) : null, 'expected' => isset($r['expected']) ? $this->num($r['expected']) : null,
                'difference' => isset($r['difference']) ? $this->num($r['difference']) : null, 'note' => $this->str($r['note'] ?? null, 500),
            ]));
            $n['attendance'] = $this->each($c('attendance'), 'attendance', fn ($r) => ($emp = $this->id('employees', $r['employeeId'] ?? null)) ? Models\AttendanceRecord::create([
                'employee_id' => $emp, 'date' => $this->date($r['date'] ?? null), 'in' => $this->time($r['in'] ?? null), 'out' => ! empty($r['out']) ? $this->time($r['out']) : null,
            ]) : null);
            $n['held'] = $this->each($c('held'), 'held', fn ($r) => Models\HeldOrder::firstOrCreate(['ref' => $this->str($r['ref'] ?? null, 32) ?? uniqid()], [
                'items' => collect($r['items'] ?? [])->map(fn ($i) => ['id' => $this->id('products', $i['id'] ?? null), 'qty' => $this->num($i['qty'] ?? 1)])->filter(fn ($i) => $i['id'])->values()->all(),
                'discount' => $this->num($r['discount'] ?? 0), 'customer' => $this->str($r['customer'] ?? null, 120), 'payment' => $r['payment'] ?? null, 'total' => $this->num($r['total'] ?? 0),
            ]));
            $n['approvals'] = $this->each($c('approvals'), 'approvals', fn ($r) => $this->dated(Models\Approval::create([
                'type' => $this->str($r['type'] ?? null, 30) ?? 'other', 'title' => $this->str($r['title'] ?? null, 160) ?? '—', 'details' => $this->str($r['details'] ?? null, 2000),
                'requested_by' => $this->str($r['requestedBy'] ?? null, 120), 'status' => in_array($r['status'] ?? '', ['pending', 'approved', 'rejected'], true) ? $r['status'] : 'pending',
                'note' => $this->str($r['note'] ?? null, 1000), 'decided_at' => ! empty($r['decidedAt']) ? $this->time($r['decidedAt']) : null, 'decided_by' => $this->str($r['decidedBy'] ?? null, 120),
            ]), $r));

            if (! empty($data['settings'])) {
                Setting::put(Arr::only($data['settings'], array_keys(config('pos.settings'))));
            }

            return $n;
        });

        ActivityLog::record('Browser data imported into the database', 'info');

        return response()->json(['imported' => $counts, 'skipped' => $this->skipped]);
    }

    private function isEmpty(): bool
    {
        return ! Models\Product::exists() && ! Models\Sale::exists();
    }

    /** Create each row, remembering old id => new id. Bad rows are skipped, not fatal. */
    private function each(array $rows, string $key, callable $make): int
    {
        $count = 0;
        foreach ($rows as $r) {
            try {
                $row = DB::transaction(fn () => $make($r));
            } catch (Throwable) {
                $row = null;
            }
            if (! $row) {
                $this->skipped++;

                continue;
            }
            if (isset($r['id'])) {
                $this->map[$key][(string) $r['id']] = $row->getKey();
            }
            $count++;
        }

        return $count;
    }

    private function id(string $key, mixed $old): ?int
    {
        return $old === null || $old === '' ? null : ($this->map[$key][(string) $old] ?? null);
    }

    private function dated($model, array $r)
    {
        if (! empty($r['createdAt'])) {
            $model->forceFill(['created_at' => $this->time($r['createdAt'])])->saveQuietly();
        }

        return $model;
    }

    private function str(mixed $v, int $max): ?string
    {
        $v = is_scalar($v) ? trim((string) $v) : '';

        return $v === '' ? null : mb_substr($v, 0, $max);
    }

    private function num(mixed $v): float
    {
        return is_numeric($v) ? (float) $v : 0.0;
    }

    private function time(mixed $v): Carbon
    {
        try {
            return is_string($v) && $v !== '' ? Carbon::parse($v)->setTimezone(config('app.timezone')) : now();
        } catch (Throwable) {
            return now();
        }
    }

    private function date(mixed $v): string
    {
        return $this->time($v)->toDateString();
    }
}
