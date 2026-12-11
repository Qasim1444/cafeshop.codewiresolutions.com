<?php

namespace App\Models;

// use Illuminate\Contracts\Auth\MustVerifyEmail;
use App\Support\Permissions;
use Database\Factories\UserFactory;
use Illuminate\Database\Eloquent\Casts\Attribute;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;

class User extends Authenticatable
{
    /** @use HasFactory<UserFactory> */
    use HasFactory, Notifiable;

    public const ROLE_SUPER_ADMIN = 'super_admin';

    public const ROLE_ADMIN = 'admin';

    /** Shop owner: the only role allowed into System Settings and daily reports. */
    public function isSuperAdmin(): bool
    {
        return $this->role === self::ROLE_SUPER_ADMIN;
    }

    /** Super Admin has everything; an admin has every module permission the Super Admin did not untick. */
    public function hasPermission(string $permission): bool
    {
        return $this->isSuperAdmin()
            || (in_array($permission, Permissions::keys(), true) && ! in_array($permission, $this->denied_permissions ?? [], true));
    }

    /**
     * Allowed permission keys (what the Permissions page shows as ticked). Setting it stores
     * the rest as blocked, so modules added later are allowed until the Super Admin unticks them.
     */
    protected function permissions(): Attribute
    {
        return Attribute::make(
            get: function () {
                $allowed = array_values(array_diff(Permissions::keys(), $this->denied_permissions ?? []));
                sort($allowed);

                return $allowed;
            },
            set: fn ($granted) => ['denied_permissions' => json_encode(Permissions::deniedFor((array) $granted))],
        );
    }

    public function hasAnyPermission(array $permissions): bool
    {
        foreach ($permissions as $permission) {
            if ($this->hasPermission($permission)) {
                return true;
            }
        }

        return false;
    }

    /** Public URL of the profile picture, or null. */
    public function avatarUrl(): ?string
    {
        return $this->avatar ? '/storage/'.$this->avatar : null; // same-site path, works on any domain
    }

    public function isAdmin(): bool
    {
        return $this->role === self::ROLE_ADMIN;
    }

    /** Role shown on the Admins page: super_admin, manager or admin. */
    public function staffRole(): string
    {
        return match (true) {
            $this->isSuperAdmin() => \App\Support\StaffRoles::SUPER_ADMIN,
            $this->staff_role === \App\Support\StaffRoles::MANAGER => \App\Support\StaffRoles::MANAGER,
            default => \App\Support\StaffRoles::ADMIN,
        };
    }

    /** Shop staff accounts (role admin). */
    public function scopeAdmins($query)
    {
        return $query->where('role', self::ROLE_ADMIN);
    }

    public function creator()
    {
        return $this->belongsTo(self::class, 'created_by');
    }

    public function sales()
    {
        return $this->hasMany(Sale::class);
    }

    /**
     * The attributes that are mass assignable.
     *
     * @var list<string>
     */
    protected $fillable = [
        'name',
        'email',
        'password',
    ];

    /**
     * The attributes that should be hidden for serialization.
     *
     * @var list<string>
     */
    protected $hidden = [
        'password',
        'remember_token',
    ];

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'password' => 'hashed',
            'is_active' => 'boolean',
            'denied_permissions' => 'array',
            'last_login_at' => 'datetime',
            'notifications_read_at' => 'datetime',
        ];
    }
}
