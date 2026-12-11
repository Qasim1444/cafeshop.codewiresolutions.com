<?php

namespace App\Http\Requests;

use App\Support\StaffRoles;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Password;

class UpdateAdminRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->can('super-admin') ?? false;
    }

    protected function prepareForValidation(): void
    {
        $this->merge([
            'name' => trim((string) $this->input('name')),
            'email' => strtolower(trim((string) $this->input('email'))),
            'password' => $this->filled('password') ? $this->input('password') : null,
        ]);
    }

    public function rules(): array
    {
        return [
            'name' => ['required', 'string', 'max:120'],
            'email' => ['required', 'string', 'email', 'max:255', Rule::unique('users', 'email')->ignore($this->route('admin'))],
            // Leave empty to keep the current password.
            'password' => ['nullable', 'confirmed', Password::defaults()],
            'is_active' => ['required', 'boolean'],
            // Optional: the enable/disable button sends no role and keeps the current one.
            // Super Admin is not offered, but an existing co-owner may keep it.
            'role' => ['sometimes', 'required', Rule::in([
                ...StaffRoles::keys(), ...($this->route('admin')?->isSuperAdmin() ? [StaffRoles::SUPER_ADMIN] : []),
            ])],
        ];
    }
}
