<?php

namespace App\Support;

use Illuminate\Support\Facades\Cache;

/**
 * Server-side cache of the /data lists. The database is far away in development (about 270 ms a
 * query), so lists are kept in the cache and rebuilt only after something changed: any model save
 * or delete, and every write through the data API, moves the version on and old entries are ignored.
 */
class DataCache
{
    private const VERSION = 'pos.data.version';

    private const TTL = 600; // seconds; a safety net, changes already reset the cache

    public static function version(): int
    {
        return (int) Cache::get(self::VERSION, 1);
    }

    public static function bump(): void
    {
        Cache::forever(self::VERSION, self::version() + 1);
    }

    public static function remember(string $key, \Closure $build): mixed
    {
        return Cache::remember('pos.data.'.self::version().'.'.$key, self::TTL, $build);
    }
}
