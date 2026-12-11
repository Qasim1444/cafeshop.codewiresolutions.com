<?php

namespace App\Http\Middleware;

use App\Support\Permissions;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Guards every route in the `permission` group using App\Support\Permissions.
 * Super Admin passes; an admin needs one of the permissions mapped to the route.
 * Routes the registry doesn't know are denied (fail closed), except Super Admin-only
 * routes, which their own `can:super-admin` check handles.
 */
class CheckModulePermission
{
    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();
        if (! $user || $user->isSuperAdmin()) {
            return $next($request);
        }

        $route = $request->route();
        if (in_array('can:super-admin', $route->gatherMiddleware(), true)) {
            return $next($request);
        }

        $needed = Permissions::forRoute($request->method(), Permissions::pathOf($request), $request->query());
        abort_if($needed === null || ($needed !== [] && ! $user->hasAnyPermission($needed)), 403, 'You do not have permission to open this page.');

        return $next($request);
    }
}
