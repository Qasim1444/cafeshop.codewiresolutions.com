<?php

use App\Http\Middleware\CheckModulePermission;
use App\Http\Middleware\EnsureSameUser;
use App\Http\Middleware\EnsureUserIsActive;
use App\Http\Middleware\HandleInertiaRequests;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Middleware\AddLinkHeadersForPreloadedAssets;
use Illuminate\Session\Middleware\AuthenticateSession;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware) {
        $middleware->alias(['permission' => CheckModulePermission::class]);

        $middleware->web(append: [
            // Changing a password (or the Super Admin resetting it) logs that user out on every other device.
            AuthenticateSession::class,
            EnsureUserIsActive::class,
            // Refuse actions sent from a tab that shows another user than the one logged in.
            EnsureSameUser::class,
            HandleInertiaRequests::class,
            AddLinkHeadersForPreloadedAssets::class,
        ]);
    })
    ->withExceptions(function (Exceptions $exceptions) {
        //
    })->create();
