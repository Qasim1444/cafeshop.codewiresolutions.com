<?php

use App\Support\Permissions;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Admins now have every module unless the Super Admin unticks it, so we store what is
 * BLOCKED instead of what is allowed. New modules are then open to admins automatically.
 * Admins still on the old starter set (Dashboard + POS only) get full access.
 */
return new class extends Migration
{
    private const OLD_DEFAULTS = ['dashboard.view', 'pos.view'];

    public function up(): void
    {
        Schema::table('users', fn (Blueprint $t) => $t->json('denied_permissions')->nullable()->after('is_active'));

        $all = Permissions::keys();
        foreach (DB::table('users')->where('role', 'admin')->get(['id', 'permissions']) as $u) {
            $granted = json_decode($u->permissions ?? 'null', true);
            $untouched = ! is_array($granted) || array_values(array_diff(Permissions::normalize($granted), self::OLD_DEFAULTS)) === [];
            $denied = $untouched ? [] : array_values(array_diff($all, Permissions::normalize($granted)));
            DB::table('users')->where('id', $u->id)->update(['denied_permissions' => json_encode($denied)]);
        }

        Schema::table('users', fn (Blueprint $t) => $t->dropColumn('permissions'));
    }

    public function down(): void
    {
        Schema::table('users', fn (Blueprint $t) => $t->json('permissions')->nullable()->after('is_active'));
        $all = Permissions::keys();
        foreach (DB::table('users')->where('role', 'admin')->get(['id', 'denied_permissions']) as $u) {
            $denied = json_decode($u->denied_permissions ?? '[]', true) ?: [];
            DB::table('users')->where('id', $u->id)->update(['permissions' => json_encode(array_values(array_diff($all, $denied)))]);
        }
        Schema::table('users', fn (Blueprint $t) => $t->dropColumn('denied_permissions'));
    }
};
