<?php

namespace App\Models;

use App\Models\Concerns\ApiShape;
use Illuminate\Database\Eloquent\Model;

class CashSession extends Model
{
    use ApiShape;

    protected $guarded = ['id'];

    protected function casts(): array
    {
        return [
            'opened_at' => 'datetime', 'closed_at' => 'datetime',
            'opening' => 'float', 'counted' => 'float', 'expected' => 'float', 'difference' => 'float',
        ];
    }
}
