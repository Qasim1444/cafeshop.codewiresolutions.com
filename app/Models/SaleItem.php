<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class SaleItem extends Model
{
    protected $fillable = ['product_id', 'name', 'sku', 'unit_price', 'cost', 'quantity', 'line_total'];

    protected function casts(): array
    {
        return [
            'unit_price' => 'float',
            'cost' => 'float',
            'quantity' => 'float',
            'line_total' => 'float',
        ];
    }

    public function sale(): BelongsTo
    {
        return $this->belongsTo(Sale::class);
    }
}
