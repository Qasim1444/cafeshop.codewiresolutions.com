<?php

namespace App\Models;

use App\Models\Concerns\ApiShape;
use Illuminate\Database\Eloquent\Model;

class Brand extends Model
{
    use ApiShape;

    protected $guarded = ['id'];
}
