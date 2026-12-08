<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class DailyReport extends Model
{
    protected $fillable = ['report_date', 'path', 'sales_count', 'total', 'emailed_at'];

    protected function casts(): array
    {
        return [
            'report_date' => 'date',
            'total' => 'decimal:2',
            'emailed_at' => 'datetime',
        ];
    }
}
