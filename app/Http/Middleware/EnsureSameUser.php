<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Symfony\Component\HttpFoundation\Response;

/**
 * A browser keeps one login for all its tabs. If someone logs in as another user in a second tab,
 * an older tab still shows the first user's screen and buttons. Each data request says which user
 * the screen belongs to (X-User-Id); if that is not the logged-in user, the action is refused so it
 * can never run with someone else's rights. The page then reloads as the real user.
 */
class EnsureSameUser
{
    public function handle(Request $request, Closure $next): Response
    {
        $expected = $request->header('X-User-Id');
        // Only actions matter (reading a page as the real user is fine).
        if ($request->isMethodSafe() || $expected === null || ! $request->user() || (string) $request->user()->id === $expected) {
            return $next($request);
        }
        if ($request->header('X-Inertia')) {
            return Inertia::location(url()->previous()); // full reload, now showing the real user
        }

        return response()->json([
            'message' => 'You are logged in as a different user in this browser. The page will reload.',
        ], 409);
    }
}
