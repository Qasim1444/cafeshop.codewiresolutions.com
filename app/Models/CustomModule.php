<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Facades\Cache;

/**
 * A module built by the Super Admin on the Modules page: a list of fields (text, number, date,
 * long text, choice) whose records are kept in custom_records. Each one gets a page at
 * /m/{slug} and the permissions custom_{slug}.view/create/edit/delete.
 */
class CustomModule extends Model
{
    public const TYPES = ['text' => 'Text', 'number' => 'Number', 'date' => 'Date', 'textarea' => 'Long text', 'select' => 'Choice list'];

    private const CACHE = 'pos.custom_modules';

    protected $guarded = ['id'];

    protected function casts(): array
    {
        return ['fields' => 'array'];
    }

    protected static function booted(): void
    {
        $forget = fn () => Cache::forget(self::CACHE);
        static::saved($forget);
        static::deleted($forget);
    }

    public function records(): HasMany
    {
        return $this->hasMany(CustomRecord::class);
    }

    public function permissionKey(): string
    {
        return 'custom_'.str_replace('-', '_', $this->slug);
    }

    /**
     * All modules as plain arrays, cached (permissions are checked on every request).
     * Empty before the table exists, so `php artisan migrate` and fresh installs still boot.
     */
    public static function cached(): array
    {
        try {
            return Cache::rememberForever(self::CACHE, fn () => static::orderBy('name')->get()
                ->map(fn (self $m) => $m->only(['id', 'slug', 'name', 'group', 'description', 'fields']) + ['key' => $m->permissionKey()])
                ->all());
        } catch (\Illuminate\Database\QueryException) {
            // Table not migrated yet: remember that for a minute instead of asking the database on every request.
            Cache::put(self::CACHE, [], 60);

            return [];
        }
    }

    public function toApi(): array
    {
        return $this->only(['id', 'slug', 'name', 'group', 'description', 'fields']) + [
            'key' => $this->permissionKey(),
            'records' => $this->records_count ?? $this->records()->count(),
            'createdAt' => $this->created_at?->toJSON(),
        ];
    }
}
