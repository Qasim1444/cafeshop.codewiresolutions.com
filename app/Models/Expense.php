<?php

namespace App\Models;

use App\Models\Concerns\ApiShape;
use Illuminate\Database\Eloquent\Model;

class Expense extends Model
{
    use ApiShape;

    protected $guarded = ['id'];

    protected static function apiAliases(): array
    {
        return ['categoryId' => 'expense_category_id'];
    }

    protected function casts(): array
    {
        return ['amount' => 'float', 'date' => 'date:Y-m-d'];
    }

    public function category()
    {
        return $this->belongsTo(ExpenseCategory::class, 'expense_category_id');
    }
}
