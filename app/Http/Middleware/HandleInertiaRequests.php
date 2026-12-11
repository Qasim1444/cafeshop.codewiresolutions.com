<?php

namespace App\Http\Middleware;

use App\Models\Setting;
use App\Models\CustomModule;
use App\Support\Permissions;
use Illuminate\Foundation\Inspiring;
use Illuminate\Http\Request;
use Inertia\Middleware;

class HandleInertiaRequests extends Middleware
{
    /**
     * The root template that's loaded on the first page visit.
     *
     * @see https://inertiajs.com/server-side-setup#root-template
     *
     * @var string
     */
    protected $rootView = 'app';

    /**
     * Determines the current asset version.
     *
     * @see https://inertiajs.com/asset-versioning
     */
    public function version(Request $request): ?string
    {
        return parent::version($request);
    }

    /** Logged-in user, their permissions and the pages they may open (drives sidebar and buttons). */
    private function auth(Request $request): array
    {
        $user = $request->user();
        if (! $user) {
            return ['user' => null, 'permissions' => [], 'paths' => [], 'module' => null, 'customModules' => []];
        }

        return [
            'user' => $user->only(['id', 'name', 'email', 'role', 'is_active', 'email_verified_at']) + ['avatar' => $user->avatarUrl()],
            'permissions' => $user->isSuperAdmin() ? ['*'] : $user->permissions,
            'paths' => $user->isSuperAdmin() ? ['*'] : Permissions::allowedPaths($user),
            // Module of the current page, so shared components (e.g. CrudPage) know which permissions apply.
            'module' => $request->route() ? Permissions::moduleFor(Permissions::pathOf($request)) : null,
            // Super Admin-built modules for the sidebar (filtered by `paths` there).
            'customModules' => collect(CustomModule::cached())->map(fn ($m) => ['slug' => $m['slug'], 'name' => $m['name'], 'group' => $m['group']])->values(),
        ];
    }

    /**
     * Define the props that are shared by default.
     *
     * @see https://inertiajs.com/shared-data
     *
     * @return array<string, mixed>
     */
    public function share(Request $request): array
    {
        [$message, $author] = str(Inspiring::quotes()->random())->explode('-');

        return array_merge(parent::share($request), [
            ...parent::share($request),
            'name' => config('app.name'),
            'quote' => ['message' => trim($message), 'author' => trim($author)],
            'auth' => fn () => $this->auth($request),
            // Shop settings from the database (System Settings page); every page reads them.
            'settings' => fn () => Setting::shop(),
            'flash' => [
                'success' => fn () => $request->session()->get('success'),
                'error' => fn () => $request->session()->get('error'),
            ],
        ]);
    }
}
