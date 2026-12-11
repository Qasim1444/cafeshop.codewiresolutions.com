<?php

namespace App\Http\Controllers;

use App\Models\ActivityLog;
use App\Models\CustomModule;
use App\Models\User;
use App\Support\Permissions;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

/**
 * Modules page (Super Admin only): build a new module from a name and a list of fields.
 * A new module appears at once in the sidebar, on the Permissions page (view / create / edit /
 * delete, open to admins until the Super Admin unticks it) and at /m/{slug}.
 */
class CustomModuleController extends Controller
{
    public function index(): Response
    {
        return Inertia::render('modules/index', [
            'modules' => CustomModule::withCount('records')->orderBy('name')->get()->map->toApi(),
            'types' => CustomModule::TYPES,
        ]);
    }

    /** The module's own page: list, add, edit, delete records (checked by the `permission` middleware). */
    public function show(string $module): Response
    {
        $m = CustomModule::where('slug', $module)->firstOrFail();

        return Inertia::render('modules/records', ['module' => $m->toApi()]);
    }

    public function store(Request $request): RedirectResponse
    {
        $data = $this->validated($request);
        $slug = $this->uniqueSlug($data['name']);

        CustomModule::create([
            ...$data,
            'slug' => $slug,
            'fields' => $this->fields($data['fields']),
            'user_id' => $request->user()->id,
        ]);
        ActivityLog::record("Module created: {$data['name']}", 'info');

        return to_route('modules.index')->with('success', "{$data['name']} created. It is in the sidebar and on the Permissions page.");
    }

    public function update(Request $request, CustomModule $module): RedirectResponse
    {
        $data = $this->validated($request);
        $module->update([...$data, 'fields' => $this->fields($data['fields'], $module->fields)]);
        ActivityLog::record("Module updated: {$module->name}", 'info');

        return back()->with('success', "{$module->name} saved.");
    }

    /** Delete a module, its records and any admin blocks on its permissions. */
    public function destroy(CustomModule $module): RedirectResponse
    {
        $prefix = $module->permissionKey().'.';
        DB::transaction(function () use ($module, $prefix) {
            User::admins()->whereNotNull('denied_permissions')->get()->each(function (User $u) use ($prefix) {
                $kept = array_values(array_filter($u->denied_permissions ?? [], fn ($k) => ! str_starts_with($k, $prefix)));
                if (count($kept) !== count($u->denied_permissions ?? [])) {
                    $u->forceFill(['denied_permissions' => $kept])->save();
                }
            });
            $module->delete(); // records go with it (cascade)
        });
        Permissions::flush();
        ActivityLog::record("Module deleted: {$module->name}", 'info');

        return to_route('modules.index')->with('success', "{$module->name} deleted.");
    }

    private function validated(Request $request): array
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:80'],
            'group' => ['nullable', 'string', 'max:60'],
            'description' => ['nullable', 'string', 'max:255'],
            'fields' => ['required', 'array', 'min:1', 'max:20'],
            'fields.*.label' => ['required', 'string', 'max:60', 'distinct:ignore_case'],
            'fields.*.type' => ['required', Rule::in(array_keys(CustomModule::TYPES))],
            'fields.*.required' => ['boolean'],
            'fields.*.key' => ['nullable', 'string', 'max:40'],
            'fields.*.options' => ['nullable', 'array', 'max:50'],
            'fields.*.options.*' => ['string', 'max:60'],
        ], [
            'fields.required' => 'Add at least one field.',
            'fields.*.label.distinct' => 'Two fields have the same name.',
        ]);

        $data['group'] = trim((string) ($data['group'] ?? '')) ?: 'Custom modules';

        return $data;
    }

    /**
     * Clean field definitions. Existing fields keep their key (so saved records keep their values
     * when a field is renamed); new ones get a key made from the label.
     */
    private function fields(array $fields, array $existing = []): array
    {
        $known = collect($existing)->pluck('key')->all();
        $kept = array_values(array_intersect(array_filter(array_column($fields, 'key')), $known));
        $taken = array_merge($known, $kept); // a new field never reuses an old key (old records would show under it)
        $out = [];
        foreach ($fields as $f) {
            $key = in_array($f['key'] ?? null, $kept, true) ? $f['key'] : null;
            if (! $key) {
                $base = preg_replace('/[^a-z0-9_]/', '', Str::limit(Str::snake(Str::ascii($f['label'])), 30, '')) ?: 'field';
                $base = $base === 'id' ? 'id_value' : $base;
                $key = $base;
                for ($n = 2; in_array($key, $taken, true); $n++) {
                    $key = "{$base}_{$n}";
                }
                $taken[] = $key;
            }
            $options = $f['type'] === 'select' ? array_values(array_unique(array_filter(array_map('trim', $f['options'] ?? [])))) : [];
            if ($f['type'] === 'select' && ! $options) {
                throw \Illuminate\Validation\ValidationException::withMessages(['fields' => "Add at least one choice for “{$f['label']}”."]);
            }
            $out[] = ['key' => $key, 'label' => trim($f['label']), 'type' => $f['type'], 'required' => (bool) ($f['required'] ?? false)]
                + ($options ? ['options' => $options] : []);
        }

        return $out;
    }

    private function uniqueSlug(string $name): string
    {
        $base = Str::limit(Str::slug($name), 50, '') ?: 'module';
        $slug = $base;
        for ($n = 2; CustomModule::where('slug', $slug)->exists(); $n++) {
            $slug = "{$base}-{$n}";
        }

        return $slug;
    }
}
