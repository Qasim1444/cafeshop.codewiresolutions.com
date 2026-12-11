<?php

namespace App\Models;

use App\Models\Concerns\ApiShape;
use Illuminate\Database\Eloquent\Model;

class SaleReturn extends Model
{
    use ApiShape;

    protected $guarded = ['id'];

    protected static function apiAliases(): array
    {
        return ['orderId' => 'sale_id'];
    }

    protected function casts(): array
    {
        return ['items' => 'array', 'amount' => 'float'];
    }
}
