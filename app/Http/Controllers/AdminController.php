<?php

namespace App\Http\Controllers;

use App\Http\Requests\StoreAdminRequest;
use App\Http\Requests\UpdateAdminRequest;
use App\Models\User;
use App\Support\StaffRoles;
use Illuminate\Http\Request;
use Illuminate\Http\RedirectResponse;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;
use Inertia\Response;

/**
 * Super Admin manages shop admin accounts. Admins cannot register themselves:
 * the Super Admin creates the account and gives them the email + password.
 * Routes are behind the `can:super-admin` gate.
 */
class AdminController extends Controller
{
    public function index(Request $request): Response
    {
        // Every account except your own (you edit yourself in Profile), so co-owners are listed too.
        $admins = User::whereKeyNot($request->user()->id)
            ->with('creator:id,name')
            ->withCount('sales')
            ->latest()
            ->get(['id', 'name', 'email', 'role', 'staff_role', 'is_active', 'created_by', 'last_login_at', 'created_at'])
            ->map(fn (User $u) => [
                'id' => $u->id,
                'role' => $u->staffRole(),
                'name' => $u->name,
                'email' => $u->email,
                'is_active' => $u->is_active,
                'created_by' => $u->creator?->name,
                'sales_count' => $u->sales_count,
                'last_login_at' => $u->last_login_at?->toIso8601String(),
                'created_at' => $u->created_at?->toIso8601String(),
            ]);

        return Inertia::render('admins/index', ['admins' => $admins, 'roles' => StaffRoles::forPage()]);
    }

    public function store(StoreAdminRequest $request): RedirectResponse
    {
        $data = $request->validated();

        $admin = new User(['name' => $data['name'], 'email' => $data['email'], 'password' => $data['password']]);
        // Owner and flags are never taken from the request; the role is checked against StaffRoles.
        $admin->forceFill([
            'is_active' => true,
            'created_by' => $request->user()->id,
            'email_verified_at' => now(),
        ]);
        $this->applyRole($admin, $data['role'], true);
        $admin->save();
        $label = StaffRoles::all()[$data['role']][0];

        if ($admin->isSuperAdmin()) {
            return to_route('admins.index')->with('success', "{$admin->name} created as Super Admin.");
        }

        return redirect()->route('permissions.index', ['admin' => $admin->id])
            ->with('success', "{$admin->name} created as {$label}. Fine-tune their permissions here if needed.");
    }

    public function update(UpdateAdminRequest $request, User $admin): RedirectResponse
    {
        $this->abortIfSelf($request, $admin);

        $data = $request->validated();

        DB::transaction(function () use ($admin, $data) {
            $admin->fill(['name' => $data['name'], 'email' => $data['email']]);
            $admin->forceFill(['is_active' => $data['is_active']]);
            // A new role replaces the permissions; the same role keeps any fine-tuning.
            if (isset($data['role']) && $data['role'] !== $admin->staffRole()) {
                $this->applyRole($admin, $data['role'], false);
            }

            $passwordChanged = filled($data['password']);
            if ($passwordChanged) {
                $admin->password = $data['password'];
            }

            // New password or disabled account: end their open sessions and "remember me" logins.
            if ($passwordChanged || ! $admin->is_active) {
                $admin->setRememberToken(null);
                $this->endSessions($admin);
            }

            $admin->save();
        });

        return back()->with('success', "Admin {$admin->name} updated.");
    }

    public function destroy(Request $request, User $admin): RedirectResponse
    {
        $this->abortIfSelf($request, $admin);

        // Keep the sales history traceable: an admin who has made sales can only be disabled.
        if ($admin->sales()->exists()) {
            return back()->with('error', "{$admin->name} has sales on record, so the account can't be deleted. Disable it instead.");
        }

        DB::transaction(function () use ($admin) {
            $this->endSessions($admin);
            $admin->delete();
        });

        return back()->with('success', "Admin {$admin->name} deleted.");
    }

    /** Your own account is managed in Profile, so you can never lock yourself out (there is always a Super Admin). */
    private function abortIfSelf(Request $request, User $user): void
    {
        abort_if($user->is($request->user()), 404);
    }

    /** Set the account type and the role's permissions. Custom keeps the current ticks (all open for a new account). */
    private function applyRole(User $user, string $role, bool $isNew): void
    {
        if ($role === StaffRoles::SUPER_ADMIN) {
            $user->forceFill(['role' => User::ROLE_SUPER_ADMIN, 'staff_role' => null, 'denied_permissions' => []]);

            return;
        }
        $wasSuper = ! $isNew && $user->isSuperAdmin();
        $user->forceFill(['role' => User::ROLE_ADMIN, 'staff_role' => $role]);
        $preset = StaffRoles::permissions($role);
        if ($preset !== null) {
            $user->forceFill(['permissions' => $preset]);
        } elseif ($isNew || $wasSuper) {
            $user->forceFill(['denied_permissions' => []]);
        }
    }

    private function endSessions(User $user): void
    {
        if (config('session.driver') === 'database') {
            DB::table(config('session.table', 'sessions'))->where('user_id', $user->id)->delete();
        }
    }
}
