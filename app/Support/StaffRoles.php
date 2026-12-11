<?php

namespace App\Support;

/**
 * Roles picked on the Admins page: Admin and Manager.
 *  - Manager: every module and action (not System Settings, Admins, Permissions or Modules).
 *  - Admin: the Super Admin chooses what they can do on the Permissions page.
 * Super Admin (the owner) is not offered here; an existing co-owner just keeps that role.
 */
class StaffRoles
{
    public const SUPER_ADMIN = 'super_admin';

    public const ADMIN = 'admin';

    public const MANAGER = 'manager';

    /** key => [label, description] in dropdown order. */
    public static function all(): array
    {
        return [
            self::ADMIN => ['Admin', 'Shop staff: you choose what they can see and do on the Permissions page'],
            self::MANAGER => ['Manager', 'Runs the shop: every module and action, but no system settings or admin accounts'],
        ];
    }

    public static function keys(): array
    {
        return array_keys(self::all());
    }

    /** Permissions the role sets (null = chosen on the Permissions page). */
    public static function permissions(string $role): ?array
    {
        return $role === self::MANAGER ? Permissions::keys() : null;
    }

    /** After the Super Admin changes ticks: a Manager without every permission becomes an Admin. */
    public static function afterPermissions(?string $role, array $permissions): string
    {
        $all = Permissions::normalize(Permissions::keys());

        return $role === self::MANAGER && Permissions::normalize($permissions) === $all ? self::MANAGER : self::ADMIN;
    }

    /** For the Admins page dropdown: [{value, label, description}]. */
    public static function forPage(): array
    {
        return collect(self::all())->map(fn ($d, $k) => ['value' => $k, 'label' => $d[0], 'description' => $d[1]])->values()->all();
    }
}
