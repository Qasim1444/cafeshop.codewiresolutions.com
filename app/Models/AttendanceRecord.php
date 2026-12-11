<?php

namespace App\Models;

use App\Models\Concerns\ApiShape;
use Illuminate\Database\Eloquent\Model;

class AttendanceRecord extends Model
{
    use ApiShape;

    protected $guarded = ['id'];

    protected function casts(): array
    {
        return ['date' => 'date:Y-m-d', 'in' => 'datetime', 'out' => 'datetime'];
    }
}
