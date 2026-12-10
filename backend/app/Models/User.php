<?php

namespace App\Models;

// use Illuminate\Contracts\Auth\MustVerifyEmail;
use Database\Factories\UserFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;

#[Fillable(['name', 'email', 'password', 'role_id'])]
#[Hidden(['password', 'remember_token', 'two_factor_secret'])]
class User extends Authenticatable
{
    public function role(): BelongsTo
    {
        return $this->belongsTo(Role::class);
    }

    public function hasModule(string $module, bool $write = false): bool
    {
        if ($this->role_id === 0) {
            return true;
        }

        $permission = $this->role?->permissions[$module] ?? null;

        return $permission === 'manage' || (! $write && $permission === 'view');
    }

    public function canManageRole(?int $roleId, ?Role $role): bool
    {
        if ($this->role_id === 0 || $roleId === null) {
            return true;
        }
        if ($roleId === 0 || ! $role) {
            return false;
        }
        foreach ($role->permissions as $module => $permission) {
            if (! $this->hasModule($module, $permission === 'manage')) {
                return false;
            }
        }

        return true;
    }

    /** @use HasFactory<UserFactory> */
    use HasFactory, Notifiable;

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
            'role_id' => 'integer',
            // Stored encrypted with APP_KEY, so a database leak alone does not expose the codes.
            'two_factor_secret' => 'encrypted',
            'two_factor_confirmed_at' => 'datetime',
        ];
    }
}
