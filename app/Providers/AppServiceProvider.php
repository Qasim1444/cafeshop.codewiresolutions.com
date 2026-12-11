<?php

namespace App\Providers;

use App\Models\User;
use App\Support\DataCache;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        //
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        Gate::define('super-admin', fn (User $user) => $user->isSuperAdmin());

        // Any saved or deleted model makes the cached /data lists out of date.
        Event::listen(['eloquent.saved: *', 'eloquent.deleted: *'], fn () => DataCache::bump());
    }
}
