<?php

namespace App\Models;

use App\Models\Concerns\ApiShape;
use Illuminate\Database\Eloquent\Model;

class PurchaseItem extends Model
{
    use ApiShape;

    protected $guarded = ['id'];

    protected function casts(): array
    {
        return ['qty' => 'float', 'cost' => 'float'];
    }
}
