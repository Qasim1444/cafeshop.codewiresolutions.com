<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** One row of a Super Admin-built module; its values live in `data` keyed by field key. */
class CustomRecord extends Model
{
    protected $guarded = ['id'];

    protected function casts(): array
    {
        return ['data' => 'array'];
    }

    public function module(): BelongsTo
    {
        return $this->belongsTo(CustomModule::class, 'custom_module_id');
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function toApi(): array
    {
        return ($this->data ?? []) + [
            'id' => $this->id,
            'addedBy' => $this->user?->name,
            'createdAt' => $this->created_at?->toJSON(),
            'updatedAt' => $this->updated_at?->toJSON(),
        ];
    }

    /** Validated values => columns. */
    public static function fromApi(array $data): array
    {
        return ['data' => $data];
    }
}
