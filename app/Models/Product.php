<?php

namespace App\Models;

use App\Models\Concerns\ApiShape;
use Illuminate\Database\Eloquent\Model;

class Product extends Model
{
    use ApiShape;

    protected $guarded = ['id'];

    protected static function apiAliases(): array
    {
        return ['cat' => 'category_id', 'desc' => 'description'];
    }

    protected function casts(): array
    {
        return ['price' => 'float', 'cost' => 'float', 'stock' => 'float', 'alert_qty' => 'float'];
    }
}
