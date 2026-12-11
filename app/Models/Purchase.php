<?php

namespace App\Models;

use App\Models\Concerns\ApiShape;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Purchase extends Model
{
    use ApiShape {
        toApi as baseApi;
    }

    protected $guarded = ['id'];

    protected function casts(): array
    {
        return ['paid' => 'boolean', 'total' => 'float', 'date' => 'date:Y-m-d'];
    }

    public function items(): HasMany
    {
        return $this->hasMany(PurchaseItem::class);
    }

    public function toApi(): array
    {
        return $this->baseApi() + [
            'items' => $this->items->map(fn (PurchaseItem $i) => ['productId' => $i->product_id, 'name' => $i->name, 'qty' => $i->qty, 'cost' => $i->cost])->all(),
        ];
    }

    public function supplier()
    {
        return $this->belongsTo(Supplier::class);
    }
}
