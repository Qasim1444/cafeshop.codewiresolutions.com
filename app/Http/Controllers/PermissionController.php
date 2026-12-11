<?php

namespace App\Http\Controllers;

use App\Models\User;
use App\Support\Permissions;
use App\Support\StaffRoles;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

/** Super Admin ticks which modules/actions each admin may use. Routes are behind `can:super-admin`. */
class PermissionController extends Controller
{
    public function index(Request $request): Response
    {
        $admins = User::admins()->orderBy('name')->get(['id', 'name', 'email', 'role', 'staff_role', 'is_active', 'denied_permissions'])
            ->map(fn (User $u) => [
                'id' => $u->id,
                'name' => $u->name,
                'email' => $u->email,
                'is_active' => $u->is_active,
                'role' => $u->staffRole(),
                'permissions' => $u->permissions, // allowed = every key not blocked
            ]);

        return Inertia::render('permissions/index', [
            'groups' => Permissions::forPage(),
            // Roles from the Admins page, used as one-click setups.
            'roles' => collect(StaffRoles::forPage())->whereNotNull('permissions')->values(),
            'admins' => $admins,
            'selected' => $request->integer('admin') ?: $admins->first()['id'] ?? null,
        ]);
    }

    public function update(Request $request, User $admin): RedirectResponse
    {
        abort_unless($admin->isAdmin(), 404);

        $data = $request->validate([
            'permissions' => ['present', 'array'],
            'permissions.*' => ['string', Rule::in(Permissions::keys())],
        ]);

        $permissions = Permissions::normalize($data['permissions']);
        // Ticks that match a role keep (or get) that role's name; anything else is Custom.
        $admin->forceFill(['permissions' => $permissions, 'staff_role' => StaffRoles::matching($permissions)])->save();

        return back()->with('success', "Permissions saved for {$admin->name}.");
    }
}
