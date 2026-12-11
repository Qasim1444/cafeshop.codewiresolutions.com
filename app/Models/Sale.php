<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Carbon;

/** A completed POS order. Totals are always calculated on the server. */
class Sale extends Model
{
    protected $guarded = ['id'];

    protected function casts(): array
    {
        return [
            'tax_inclusive' => 'boolean',
            'discount_percent' => 'float',
            'tax_rate' => 'float',
            'service_rate' => 'float',
            'subtotal' => 'float',
            'discount' => 'float',
            'service' => 'float',
            'tax' => 'float',
            'total' => 'float',
            'returned' => 'array',
            'sold_at' => 'datetime',
            'edited_at' => 'datetime',
            'voided_at' => 'datetime',
        ];
    }

    public function items(): HasMany
    {
        return $this->hasMany(SaleItem::class);
    }

    public function returns(): HasMany
    {
        return $this->hasMany(SaleReturn::class);
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    /** Sales made on the given calendar day (app timezone). */
    public function scopeOnDate(Builder $query, Carbon $day): Builder
    {
        return $query->where('sold_at', '>=', $day->copy()->startOfDay())
            ->where('sold_at', '<', $day->copy()->addDay()->startOfDay());
    }

    /** Sales that count as money taken (voided sales are kept for the record only). */
    public function scopeCounted(Builder $query): Builder
    {
        return $query->where('status', '!=', 'void');
    }

    /** Shape used by the Orders, Reports and Cash Register pages. */
    public function toApi(): array
    {
        return [
            'id' => $this->id,
            'invoiceNo' => $this->invoice_no,
            'ref' => $this->reference,
            'items' => $this->items->map(fn (SaleItem $i) => [
                'productId' => $i->product_id, 'name' => $i->name, 'sku' => $i->sku,
                'price' => $i->unit_price, 'cost' => $i->cost, 'qty' => $i->quantity,
            ])->all(),
            'subtotal' => $this->subtotal,
            'discountPct' => $this->discount_percent,
            'discount' => $this->discount,
            'service' => $this->service,
            'tax' => $this->tax,
            'total' => $this->total,
            'taxRate' => $this->tax_rate,
            'taxInclusive' => $this->tax_inclusive,
            'serviceRate' => $this->service_rate,
            'currency' => $this->currency,
            'payment' => $this->payment_method,
            'customer' => $this->customer_name ?? '',
            'cashier' => $this->cashier,
            'terminal' => $this->terminal ?? '',
            'status' => $this->status,
            'returned' => $this->returned ?? (object) [],
            'editedAt' => $this->edited_at?->toJSON(),
            'editedBy' => $this->edited_by,
            'voidedAt' => $this->voided_at?->toJSON(),
            'voidedBy' => $this->voided_by,
            'voidReason' => $this->void_reason,
            'createdAt' => $this->sold_at?->toJSON(),
        ];
    }
}
