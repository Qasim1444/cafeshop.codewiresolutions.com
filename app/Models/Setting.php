<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\Cache;

/** Shop-wide settings (System Settings page) as key => JSON value. */
class Setting extends Model
{
    protected $primaryKey = 'key';

    public $incrementing = false;

    protected $keyType = 'string';

    protected $guarded = [];

    protected function casts(): array
    {
        return ['value' => 'array'];
    }

    /** Saved settings merged over the defaults. */
    public static function shop(): array
    {
        return Cache::rememberForever('pos.settings', function () {
            $saved = self::query()->pluck('value', 'key')->all();

            return array_merge(config('pos.settings'), $saved);
        });
    }

    public static function of(string $key, mixed $default = null): mixed
    {
        return self::shop()[$key] ?? $default;
    }

    public static function put(array $values): void
    {
        foreach ($values as $key => $value) {
            self::query()->updateOrCreate(['key' => $key], ['value' => $value]);
        }
        Cache::forget('pos.settings');
    }
}
