<?php

namespace App\Services;

use App\Models\ActivityLog;
use App\Models\AttendanceRecord;
use App\Models\CashSession;
use App\Models\Customer;
use App\Models\Expense;
use App\Models\Product;
use App\Models\Purchase;
use App\Models\Sale;
use App\Models\SaleItem;
use App\Models\SaleReturn;
use App\Models\Setting;
use App\Models\StockAdjustment;
use App\Models\StockTransfer;
use App\Models\User;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Every POS action that changes money or stock. Each runs in one database transaction with the
 * affected product rows locked, and uses prices, costs and settings from the database, never
 * the values the browser sends.
 */
class PosService
{
    private static function fail(string $field, string $message): never
    {
        throw ValidationException::withMessages([$field => $message]);
    }

    private static function money(float $v): string
    {
        return 'USD '.number_format($v, 2);
    }

    /** Lock and return products by id; fails if any id is unknown. */
    private function lockProducts(Collection $ids): Collection
    {
        $products = Product::whereIn('id', $ids->unique()->all())->lockForUpdate()->get()->keyBy('id');
        foreach ($ids->unique() as $id) {
            if (! $products->has($id)) {
                self::fail('items', 'A product in this list no longer exists. Refresh and try again.');
            }
        }

        return $products;
    }

    /**
     * Change the stock of several products in ONE query ([id => change], negative takes out).
     * The database is far away in development, so one query per product made checkout slow.
     * Products already loaded (and locked) can be passed to keep their stock in step.
     */
    private function moveStock(array $changes, ?Collection $loaded = null): void
    {
        $changes = array_filter($changes, fn ($v) => round((float) $v, 3) != 0);
        if (! $changes) {
            return;
        }
        $case = '';
        $bindings = [];
        foreach ($changes as $id => $v) {
            $case .= ' WHEN ? THEN ?';
            array_push($bindings, (int) $id, round((float) $v, 3));
        }
        $ids = array_map('intval', array_keys($changes));
        DB::update(
            'UPDATE products SET stock = stock + (CASE id'.$case.' ELSE 0 END), updated_at = ? WHERE id IN ('.implode(',', array_fill(0, count($ids), '?')).')',
            [...$bindings, now(), ...$ids],
        );
        foreach ($loaded ?? [] as $p) {
            if (isset($changes[$p->id])) {
                $p->setRawAttributes(['stock' => round($p->stock + $changes[$p->id], 3)] + $p->getAttributes(), true);
            }
        }
    }

    /* ------------------------------------------------------------------ Sales */

    /** Same rules as the POS screen: discount → service → tax (inclusive or added) → optional 0.05 rounding. */
    public static function totals(float $subtotal, float $discountPct, float $serviceRate, float $taxRate, bool $taxInclusive, bool $round): array
    {
        $subtotal = round($subtotal, 2);
        $discount = round($subtotal * $discountPct / 100, 2);
        $net = $subtotal - $discount;
        $service = round($net * $serviceRate / 100, 2);
        $tax = round($taxInclusive ? $net * $taxRate / (100 + $taxRate) : $net * $taxRate / 100, 2);
        $total = $net + $service + ($taxInclusive ? 0 : $tax);
        if ($round) {
            $total = round($total * 20) / 20;
        }

        return compact('subtotal', 'discount', 'service', 'tax') + ['total' => round($total, 2)];
    }

    /** @return array{row: array, products: array} */
    public function createSale(User $user, array $d): array
    {
        // Same checkout sent twice (double click, retry after a network error): return the first one.
        if ($existing = Sale::with('items')->where('client_uid', $d['uid'])->first()) {
            return ['row' => $existing->toApi(), 'products' => []];
        }

        $s = Setting::shop();
        $customer = trim((string) ($d['customer'] ?? ''));
        $discountPct = (float) ($d['discountPct'] ?? 0);
        if ($s['requireCustomer'] && $customer === '') {
            self::fail('customer', 'Enter the buyer name first.');
        }
        if ($discountPct > 0) {
            if (! $s['allowDiscounts'] || ! $user->hasPermission('pos.discount')) {
                self::fail('discountPct', 'You are not allowed to give a discount.');
            }
            if ($discountPct > (float) $s['maxDiscount']) {
                self::fail('discountPct', "The maximum discount is {$s['maxDiscount']}%.");
            }
        }

        [$sale, $products] = DB::transaction(function () use ($user, $d, $s, $customer, $discountPct) {
            $wanted = collect($d['items'])->groupBy('productId')->map(fn ($g) => round($g->sum('qty'), 3));
            $products = $this->lockProducts($wanted->keys());

            if (! $s['allowNegativeStock']) {
                foreach ($wanted as $id => $qty) {
                    if ($products[$id]->stock < $qty) {
                        self::fail('items', "Only {$products[$id]->stock} × {$products[$id]->name} left in stock.");
                    }
                }
            }

            $lines = $wanted->map(fn ($qty, $id) => [
                'product_id' => $id,
                'name' => $products[$id]->name,
                'sku' => $products[$id]->sku,
                'unit_price' => $products[$id]->price,
                'cost' => $products[$id]->cost,
                'quantity' => $qty,
                'line_total' => round($products[$id]->price * $qty, 6),
            ])->values();

            $totals = self::totals(
                $lines->sum('line_total'), $discountPct, (float) $s['serviceCharge'], (float) $s['taxRate'], (bool) $s['taxInclusive'], (bool) $s['roundTotals'],
            );

            $customerId = $this->customerId($customer);

            $sale = Sale::create([
                'client_uid' => $d['uid'],
                'reference' => $d['ref'],
                'user_id' => $user->id,
                'customer_id' => $customerId,
                'customer_name' => $customer ?: null,
                'cashier' => $user->name,
                'terminal' => $d['terminal'] ?? null,
                'status' => 'completed',
                'payment_method' => $d['payment'],
                'currency' => config('pos.base_currency'),
                'discount_percent' => $discountPct,
                'tax_rate' => $s['taxRate'],
                'tax_inclusive' => $s['taxInclusive'],
                'service_rate' => $s['serviceCharge'],
                ...$totals,
                'items_count' => (int) ceil($lines->sum('quantity')),
                'sold_at' => now(),
            ]);
            $sale->forceFill(['invoice_no' => str_pad((string) $sale->id, 6, '0', STR_PAD_LEFT)])->save();
            // All lines in one insert, all stock in one update (not one query per item).
            $stamp = now();
            SaleItem::insert($lines->map(fn ($l) => $l + ['sale_id' => $sale->id, 'created_at' => $stamp, 'updated_at' => $stamp])->all());
            $sale->setRelation('items', $lines->map(fn ($l) => new SaleItem($l)));
            $this->moveStock($wanted->map(fn ($q) => -$q)->all(), $products);
            ActivityLog::record("Sale #{$sale->invoice_no} · {$sale->items_count} items · ".self::money($sale->total), 'sale');

            return [$sale, $products];
        });

        // New stock comes from the locked rows (no extra query).
        return ['row' => $sale->toApi(), 'products' => $products->map->toApi()->values()->all()];
    }

    /** Refund items of an order: restocks them; the refund is the share of what the customer actually paid. */
    public function createReturn(User $user, array $d): array
    {
        $result = DB::transaction(function () use ($user, $d) {
            $sale = Sale::with('items')->lockForUpdate()->findOrFail($d['orderId']);
            if ($sale->status === 'void') {
                self::fail('orderId', 'This sale was voided; there is nothing to refund.');
            }
            $returned = $sale->returned ?? [];
            $sold = $sale->items->groupBy('product_id');
            $ratio = $sale->subtotal > 0 ? $sale->total / $sale->subtotal : 0; // spreads discount, service and tax
            $items = [];
            $amount = 0.0;
            $back = [];

            foreach (collect($d['items'])->groupBy('productId') as $productId => $group) {
                $qty = round($group->sum('qty'), 3);
                $line = $sold->get($productId)?->first();
                if (! $line) {
                    self::fail('items', 'That product is not on this order.');
                }
                $left = $sold[$productId]->sum('quantity') - ($returned[$productId] ?? 0);
                if ($qty > $left + 0.0001) {
                    self::fail('items', "Only {$left} × {$line->name} can still be returned.");
                }
                $returned[$productId] = round(($returned[$productId] ?? 0) + $qty, 3);
                $items[] = ['productId' => (int) $productId, 'name' => $line->name, 'qty' => $qty, 'price' => $line->unit_price];
                $amount += $line->unit_price * $qty * $ratio;
                $back[$productId] = $qty;
            }

            $this->moveStock($back);
            $fully = $sale->items->every(fn ($i) => ($returned[$i->product_id] ?? 0) >= $sold[$i->product_id]->sum('quantity'));
            $sale->forceFill(['returned' => $returned, 'status' => $fully ? 'refunded' : 'partly refunded'])->save();

            $ret = SaleReturn::create([
                'sale_id' => $sale->id, 'invoice_no' => $sale->invoice_no, 'items' => $items, 'amount' => round($amount, 2),
                'reason' => $d['reason'] ?? null, 'payment' => $sale->payment_method, 'user_id' => $user->id,
            ]);
            ActivityLog::record("Return on #{$sale->invoice_no} · ".self::money($ret->amount), 'return');

            return [$ret, $sale->load('items')];
        });

        return [
            'row' => $result[0]->toApi(),
            'order' => $result[1]->toApi(),
            'products' => $this->stockOf(collect($d['items'])->pluck('productId')),
        ];
    }

    /** Find the customer by name (case-insensitive) or add them; null for a walk-in. */
    private function customerId(string $name): ?int
    {
        if ($name === '') {
            return null;
        }

        return (Customer::whereRaw('LOWER(TRIM(name)) = ?', [mb_strtolower($name)])->first() ?? Customer::create(['name' => $name]))->id;
    }

    /** A sale can be corrected or voided only while nothing on it was refunded (refunds are corrected with returns). */
    private function assertCorrectable(Sale $sale): void
    {
        if ($sale->status === 'void') {
            self::fail('id', "Sale #{$sale->invoice_no} was already voided.");
        }
        if (! empty($sale->returned) && array_sum($sale->returned) > 0) {
            self::fail('id', "Sale #{$sale->invoice_no} has refunds, so it can't be changed. Use Refund for the remaining items.");
        }
    }

    /**
     * Correct a completed sale: remove an item added by mistake, change a quantity, add a forgotten
     * item, fix the payment method or the customer. Stock moves by the difference only. Lines already
     * on the sale keep the price they were sold at; added items use today's price. The sale keeps its
     * own discount %, tax and service rates, so the new total follows the same rules as the original.
     *
     * @return array{row: array, products: array, difference: float}
     */
    public function editSale(User $user, int $saleId, array $d): array
    {
        $s = Setting::shop();
        $customer = trim((string) ($d['customer'] ?? ''));
        if ($s['requireCustomer'] && $customer === '') {
            self::fail('customer', 'Enter the buyer name first.');
        }

        [$sale, $before, $ids] = DB::transaction(function () use ($user, $saleId, $d, $s, $customer) {
            $sale = Sale::with('items')->lockForUpdate()->findOrFail($saleId);
            $this->assertCorrectable($sale);
            $before = $sale->total;

            $current = $sale->items->whereNotNull('product_id')->keyBy('product_id');
            $old = $sale->items->whereNotNull('product_id')->groupBy('product_id')->map(fn ($g) => round($g->sum('quantity'), 3));
            $wanted = collect($d['items'])->groupBy('productId')->map(fn ($g) => round($g->sum('qty'), 3))->filter(fn ($q) => $q > 0);
            $kept = $sale->items->whereNull('product_id'); // old imported lines without a product: left as they are
            if ($wanted->isEmpty() && $kept->isEmpty()) {
                self::fail('items', 'A sale needs at least one item. Void the sale instead.');
            }

            $ids = $old->keys()->merge($wanted->keys())->unique()->values();
            $products = Product::whereIn('id', $ids->all())->lockForUpdate()->get()->keyBy('id');
            $changes = [];
            $stock = [];

            foreach ($ids as $id) {
                $delta = round(($wanted[$id] ?? 0) - ($old[$id] ?? 0), 3);
                if ($delta == 0) {
                    continue;
                }
                $product = $products->get($id);
                $name = $current->get($id)?->name ?? $product?->name ?? "#{$id}";
                if (! $product) {
                    if ($delta > 0) {
                        self::fail('items', "{$name} no longer exists in Products, so it can't be added.");
                    }
                } else {
                    if ($delta > 0 && ! $s['allowNegativeStock'] && $product->stock < $delta) {
                        self::fail('items', "Only {$product->stock} × {$product->name} left in stock.");
                    }
                    $stock[$id] = -$delta; // a removed item (negative delta) goes back into stock
                }
                $changes[] = match (true) {
                    ! isset($old[$id]) => "added {$wanted[$id]} × {$name}",
                    ! isset($wanted[$id]) => "removed {$old[$id]} × {$name}",
                    default => "{$name} {$old[$id]} → {$wanted[$id]}",
                };
            }

            $lines = $wanted->map(function ($qty, $id) use ($current, $products) {
                $line = $current->get($id);
                $p = $products[$id] ?? null;

                return [
                    'product_id' => $id,
                    'name' => $line?->name ?? $p->name,
                    'sku' => $line?->sku ?? $p->sku,
                    'unit_price' => $line?->unit_price ?? $p->price,
                    'cost' => $line?->cost ?? $p->cost,
                    'quantity' => $qty,
                    'line_total' => round(($line?->unit_price ?? $p->price) * $qty, 6),
                ];
            })->values();

            $totals = self::totals(
                $lines->sum('line_total') + $kept->sum('line_total'), (float) $sale->discount_percent, (float) $sale->service_rate,
                (float) $sale->tax_rate, (bool) $sale->tax_inclusive, (bool) $s['roundTotals'],
            );

            if ($sale->payment_method !== $d['payment']) {
                $changes[] = "payment {$sale->payment_method} → {$d['payment']}";
            }
            if (($sale->customer_name ?? '') !== $customer) {
                $changes[] = 'customer '.($sale->customer_name ?: 'walk-in').' → '.($customer ?: 'walk-in');
            }
            if (! $changes) {
                self::fail('items', 'Nothing was changed.');
            }

            $this->moveStock($stock);
            $sale->items()->whereNotNull('product_id')->delete();
            $sale->items()->createMany($lines->all());
            $sale->update([
                ...$totals,
                'payment_method' => $d['payment'],
                'customer_name' => $customer ?: null,
                'customer_id' => $this->customerId($customer),
                'items_count' => (int) ceil($lines->sum('quantity') + $kept->sum('quantity')),
                'edited_at' => now(),
                'edited_by' => $user->name,
            ]);
            ActivityLog::record("Sale #{$sale->invoice_no} corrected: ".implode(', ', $changes)
                .' · total '.self::money($before).' → '.self::money($sale->total)." · reason: {$d['reason']}", 'sale');

            return [$sale, $before, $ids];
        });

        return [
            'row' => $sale->load('items')->toApi(),
            'products' => $this->stockOf($ids),
            // > 0: the customer still owes this; < 0: give this back to the customer.
            'difference' => round($sale->total - $before, 2),
        ];
    }

    /**
     * Void a whole sale (rung up by mistake, customer walked away, duplicate checkout). Everything goes
     * back into stock; the sale stays in the list as "void" for the record but no longer counts as money.
     */
    public function voidSale(User $user, int $saleId, string $reason): array
    {
        $sale = DB::transaction(function () use ($user, $saleId, $reason) {
            $sale = Sale::with('items')->lockForUpdate()->findOrFail($saleId);
            $this->assertCorrectable($sale);

            $qty = $sale->items->whereNotNull('product_id')->groupBy('product_id')->map(fn ($g) => round($g->sum('quantity'), 3));
            $this->moveStock($qty->all());
            $sale->update(['status' => 'void', 'voided_at' => now(), 'voided_by' => $user->name, 'void_reason' => $reason]);
            ActivityLog::record("Sale #{$sale->invoice_no} voided · ".self::money($sale->total)." · {$sale->items_count} items back in stock · reason: {$reason}", 'sale');

            return $sale;
        });

        return ['row' => $sale->load('items')->toApi(), 'products' => $this->stockOf($sale->items->pluck('product_id'))];
    }

    /* ------------------------------------------------------------------ Stock */

    public function createPurchase(User $user, array $d): array
    {
        $purchase = DB::transaction(function () use ($user, $d) {
            $products = $this->lockProducts(collect($d['items'])->pluck('productId'));
            $purchase = Purchase::create([
                'supplier_id' => $d['supplierId'], 'date' => $d['date'], 'ref' => $d['ref'] ?? null,
                'paid' => $d['paid'], 'total' => 0, 'user_id' => $user->id,
            ]);
            $total = 0;
            foreach ($d['items'] as $i) {
                $p = $products[$i['productId']];
                $purchase->items()->create(['product_id' => $p->id, 'name' => $p->name, 'qty' => $i['qty'], 'cost' => $i['cost']]);
                $p->increment('stock', $i['qty'], ['cost' => $i['cost']]);
                $total += $i['qty'] * $i['cost'];
            }
            $purchase->update(['total' => round($total, 6)]);
            ActivityLog::record('Purchase received · '.count($d['items']).' products · '.self::money($total), 'stock');

            return $purchase;
        });

        return ['row' => $purchase->load('items')->toApi(), 'products' => $this->stockOf(collect($d['items'])->pluck('productId'))];
    }

    public function createAdjustment(User $user, array $d): array
    {
        $adj = DB::transaction(function () use ($user, $d) {
            $p = Product::lockForUpdate()->findOrFail($d['productId']);
            $delta = $d['direction'] === 'add' ? $d['qty'] : -$d['qty'];
            $after = round($p->stock + $delta, 3);
            if ($after < 0 && ! Setting::of('allowNegativeStock')) {
                self::fail('qty', "Only {$p->stock} {$p->name} in stock.");
            }
            $p->update(['stock' => $after]);
            ActivityLog::record("Stock {$delta} {$p->name} ({$d['reason']})", 'stock');

            return StockAdjustment::create([
                'product_id' => $p->id, 'name' => $p->name, 'delta' => $delta, 'after' => $after,
                'reason' => $d['reason'], 'note' => $d['note'] ?? null, 'by' => $user->name, 'user_id' => $user->id,
            ]);
        });

        return ['row' => $adj->toApi(), 'products' => $this->stockOf(collect([$d['productId']]))];
    }

    public function createTransfer(User $user, array $d): array
    {
        $p = Product::findOrFail($d['productId']);
        $t = StockTransfer::create([
            'product_id' => $p->id, 'name' => $p->name, 'qty' => $d['qty'], 'from' => $d['from'], 'to' => $d['to'],
            'note' => $d['note'] ?? null, 'user_id' => $user->id,
        ]);
        ActivityLog::record("Transfer {$d['qty']} × {$p->name}: {$d['from']} → {$d['to']}", 'stock');

        return ['row' => $t->toApi()];
    }

    /** Delete a purchase entered by mistake: its quantities are taken back out of stock. */
    public function deletePurchase(User $user, int $id): array
    {
        $ids = DB::transaction(function () use ($id) {
            $purchase = Purchase::with('items')->lockForUpdate()->findOrFail($id);
            $qty = $purchase->items->whereNotNull('product_id')->groupBy('product_id')->map(fn ($g) => round($g->sum('qty'), 3));
            $products = Product::whereIn('id', $qty->keys()->all())->lockForUpdate()->get();
            foreach ($products as $p) {
                if (! Setting::of('allowNegativeStock') && $p->stock < $qty[$p->id]) {
                    self::fail('id', "Only {$p->stock} × {$p->name} left in stock (some were already sold), so this purchase can't be deleted. Use a stock adjustment instead.");
                }
            }
            $this->moveStock($qty->map(fn ($q) => -$q)->all());
            $purchase->items()->delete();
            $purchase->delete();
            ActivityLog::record("Purchase #{$purchase->id} deleted · ".self::money($purchase->total).' · stock taken back out', 'stock');

            return $qty->keys();
        });

        return ['deleted' => $id, 'products' => $this->stockOf($ids)];
    }

    /** Undo a stock adjustment made by mistake: the change is reversed and the entry removed. */
    public function undoAdjustment(User $user, int $id): array
    {
        $productId = DB::transaction(function () use ($id) {
            $adj = StockAdjustment::lockForUpdate()->findOrFail($id);
            $p = Product::lockForUpdate()->find($adj->product_id);
            if ($p) {
                $after = round($p->stock - $adj->delta, 3);
                if ($after < 0 && ! Setting::of('allowNegativeStock')) {
                    self::fail('id', "Only {$p->stock} {$p->name} in stock, so this adjustment can't be undone.");
                }
                $p->update(['stock' => $after]);
            }
            $adj->delete();
            ActivityLog::record("Stock adjustment undone: {$adj->delta} {$adj->name} ({$adj->reason})", 'stock');

            return $adj->product_id;
        });

        return ['deleted' => $id, 'products' => $this->stockOf(collect([$productId]))];
    }

    /** Current stock of the given products, so the browser can update its list. */
    private function stockOf(Collection $ids): array
    {
        return Product::whereIn('id', $ids->filter()->unique()->all())->get()->map->toApi()->values()->all();
    }

    /* ------------------------------------------------------------------ Cash register */

    public function openCash(User $user, float $opening): array
    {
        $session = DB::transaction(function () use ($user, $opening) {
            if (CashSession::whereNull('closed_at')->lockForUpdate()->exists()) {
                self::fail('opening', 'The register is already open.');
            }
            ActivityLog::record('Register opened with '.self::money($opening), 'cash');

            return CashSession::create(['opened_at' => now(), 'opened_by' => $user->name, 'opening' => $opening, 'user_id' => $user->id]);
        });

        return ['row' => $session->toApi()];
    }

    /** Cash that should be in the drawer: opening + cash sales − cash refunds − cash expenses. */
    public static function expectedCash(CashSession $s): array
    {
        $to = $s->closed_at ?? now();
        $sales = (float) Sale::counted()->where('payment_method', 'cash')->whereBetween('sold_at', [$s->opened_at, $to])->sum('total');
        $refunds = (float) SaleReturn::where('payment', 'cash')->whereBetween('created_at', [$s->opened_at, $to])->sum('amount');
        $spent = (float) Expense::where('method', 'cash')->whereBetween('created_at', [$s->opened_at, $to])->sum('amount');

        return compact('sales', 'refunds', 'spent') + ['expected' => round($s->opening + $sales - $refunds - $spent, 6)];
    }

    public function closeCash(User $user, CashSession $session, float $counted, ?string $note): array
    {
        DB::transaction(function () use ($user, $session, $counted, $note) {
            $session = CashSession::lockForUpdate()->findOrFail($session->id);
            if ($session->closed_at) {
                self::fail('counted', 'This register is already closed.');
            }
            $expected = self::expectedCash($session)['expected'];
            $session->update([
                'closed_at' => now(), 'closed_by' => $user->name, 'counted' => $counted, 'expected' => $expected,
                'difference' => round($counted - $expected, 6), 'note' => $note,
            ]);
            ActivityLog::record('Register closed · counted '.self::money($counted).', expected '.self::money($expected), 'cash');
        });

        return ['row' => $session->fresh()->toApi()];
    }

    /* ------------------------------------------------------------------ Attendance */

    public function clockIn(int $employeeId): array
    {
        $record = DB::transaction(function () use ($employeeId) {
            $open = AttendanceRecord::where('employee_id', $employeeId)->whereDate('date', today())->whereNull('out')->lockForUpdate()->exists();
            if ($open) {
                self::fail('employeeId', 'Already clocked in.');
            }

            return AttendanceRecord::create(['employee_id' => $employeeId, 'date' => today(), 'in' => now()]);
        });

        return ['row' => $record->toApi()];
    }

    public function clockOut(AttendanceRecord $record): array
    {
        if ($record->out) {
            self::fail('id', 'Already clocked out.');
        }
        $record->update(['out' => now()]);

        return ['row' => $record->toApi()];
    }
}
