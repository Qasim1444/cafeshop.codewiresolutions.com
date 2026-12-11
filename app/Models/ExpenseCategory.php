<?php

namespace App\Models;

use App\Models\Concerns\ApiShape;
use Illuminate\Database\Eloquent\Model;

class ExpenseCategory extends Model
{
    use ApiShape;

    protected $guarded = ['id'];
}
