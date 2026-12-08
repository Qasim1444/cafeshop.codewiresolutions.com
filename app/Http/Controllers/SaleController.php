<?php

namespace App\Http\Controllers;

use App\Http\Requests\StoreSaleRequest;
use App\Models\Sale;
use Illuminate\Http\RedirectResponse;
use Illuminate\Support\Facades\DB;

class SaleController extends Controller
{
    /** Save a completed POS sale. Totals are recalculated here, never taken from the browser. */
    public function store(StoreSaleRequest $request): RedirectResponse
    {
        $data = $request->validated();
        $lines = collect($data['items'])->map(fn (array $i) => [
            'product_id' => $i['product_id'] ?? null,
            'name' => $i['name'],
            'sku' => $i['sku'] ?? null,
            'unit_price' => round((float) $i['unit_price'], 2),
            'quantity' => (int) $i['quantity'],
            'line_total' => round((float) $i['unit_price'] * (int) $i['quantity'], 2),
        ]);

        $totals = self::totals(
            $lines->sum('line_total'),
            (float) $data['discount_percent'],
            (float) $data['service_rate'],
            (float) $data['tax_rate'],
            (bool) $data['tax_inclusive'],
            (bool) $data['round_totals'],
        );

        DB::transaction(function () use ($data, $lines, $totals, $request) {
            $sale = Sale::create([
                'reference' => $data['reference'],
                'user_id' => $request->user()->id,
                'customer_name' => $data['customer_name'] ?: null,
                'payment_method' => $data['payment_method'],
                'currency' => $data['currency'],
                'discount_percent' => $data['discount_percent'],
                'tax_rate' => $data['tax_rate'],
                'tax_inclusive' => $data['tax_inclusive'],
                'service_rate' => $data['service_rate'],
                ...$totals,
                'items_count' => $lines->sum('quantity'),
                'sold_at' => now(),
            ]);
            $sale->items()->createMany($lines->all());
        });

        return back();
    }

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
}
