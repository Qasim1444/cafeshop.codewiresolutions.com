<?php

namespace App\Models;

use App\Models\Concerns\ApiShape;
use Illuminate\Database\Eloquent\Model;

class HeldOrder extends Model
{
    use ApiShape;

    protected $guarded = ['id'];

    protected static function apiAliases(): array
    {
        return ['heldAt' => 'created_at'];
    }

    protected function casts(): array
    {
        return ['items' => 'array', 'discount' => 'float', 'total' => 'float'];
    }
}
