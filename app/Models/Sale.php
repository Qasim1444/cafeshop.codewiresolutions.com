<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Carbon;

class Sale extends Model
{
    protected $fillable = [
        'reference', 'user_id', 'customer_name', 'payment_method', 'currency',
        'discount_percent', 'tax_rate', 'tax_inclusive', 'service_rate',
        'subtotal', 'discount', 'service', 'tax', 'total', 'items_count', 'sold_at',
    ];

    protected function casts(): array
    {
        return [
            'tax_inclusive' => 'boolean',
            'discount_percent' => 'decimal:2',
            'tax_rate' => 'decimal:2',
            'service_rate' => 'decimal:2',
            'subtotal' => 'decimal:2',
            'discount' => 'decimal:2',
            'service' => 'decimal:2',
            'tax' => 'decimal:2',
            'total' => 'decimal:2',
            'sold_at' => 'datetime',
        ];
    }

    public function items(): HasMany
    {
        return $this->hasMany(SaleItem::class);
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
}
