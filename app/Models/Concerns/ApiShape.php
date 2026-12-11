<?php

namespace App\Models\Concerns;

use Illuminate\Support\Str;

/**
 * Converts a model to the camelCase shape the React pages use, and request data back to columns.
 * Fields whose names differ (e.g. "cat" => category_id) are listed in apiAliases().
 */
trait ApiShape
{
    /** @return array<string, string> frontend name => column */
    protected static function apiAliases(): array
    {
        return [];
    }

    public function toApi(): array
    {
        $byColumn = array_flip(static::apiAliases());
        $out = [];
        foreach ($this->attributesToArray() as $column => $value) {
            if (in_array($column, ['updated_at', 'user_id'], true)) {
                continue;
            }
            $out[$byColumn[$column] ?? Str::camel($column)] = $value;
        }

        return $out;
    }

    /** Validated frontend data => column values. */
    public static function fromApi(array $data): array
    {
        $aliases = static::apiAliases();
        $out = [];
        foreach ($data as $key => $value) {
            $out[$aliases[$key] ?? Str::snake($key)] = $value;
        }

        return $out;
    }
}
