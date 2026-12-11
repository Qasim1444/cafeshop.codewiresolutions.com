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
 * Modules (Super Admin only): create a module from a name, slug and sidebar group on its own page.
 * A new module appears at once in the sidebar, on the Permissions page (view / create / edit /
 * delete, open to admins until the Super Admin unticks it) and at /m/{slug}, with ready-made
 * record fields (title, details, amount, date).
 */
class CustomModuleController extends Controller
{
    /** Fields every new module's records have. */
    private const DEFAULT_FIELDS = [
        ['key' => 'title', 'label' => 'Title', 'type' => 'text', 'required' => true],
        ['key' => 'details', 'label' => 'Details', 'type' => 'textarea', 'required' => false],
        ['key' => 'amount', 'label' => 'Amount', 'type' => 'number', 'required' => false],
        ['key' => 'date', 'label' => 'Date', 'type' => 'date', 'required' => false],
    ];

    public function index(): Response
    {
        return Inertia::render('modules/index', [
            'modules' => CustomModule::withCount('records')->orderBy('name')->get()->map->toApi(),
        ]);
    }

    public function create(): Response
    {
        return Inertia::render('modules/form', ['module' => null, 'groups' => $this->groups()]);
    }

    public function edit(CustomModule $module): Response
    {
        return Inertia::render('modules/form', ['module' => $module->toApi(), 'groups' => $this->groups()]);
    }

    /** The module's own page: list, add, edit, delete records (checked by the `permission` middleware). */
    public function show(string $module): Response
    {
        $m = CustomModule::where('slug', $module)->firstOrFail();

        return Inertia::render('modules/records', ['module' => $m->toApi()]);
    }

    public function store(Request $request): RedirectResponse
    {
        $request->merge(['slug' => Str::slug((string) ($request->input('slug') ?: $request->input('name')))]);
        $data = $this->validated($request, [
            // URL /m/{slug} and permission key custom_{slug}: fixed once created.
            'slug' => ['required', 'string', 'max:50', 'regex:/^[a-z0-9]+(?:-[a-z0-9]+)*$/', Rule::unique('custom_modules', 'slug')],
        ]);

        CustomModule::create([...$data, 'fields' => self::DEFAULT_FIELDS, 'user_id' => $request->user()->id]);
        ActivityLog::record("Module created: {$data['name']}", 'info');

        return to_route('modules.index')->with('success', "{$data['name']} created. It is in the sidebar and on the Permissions page.");
    }

    public function update(Request $request, CustomModule $module): RedirectResponse
    {
        $module->update($this->validated($request)); // the slug never changes (URL and permission keys)
        ActivityLog::record("Module updated: {$module->name}", 'info');

        return to_route('modules.index')->with('success', "{$module->name} saved.");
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

    private function validated(Request $request, array $extra = []): array
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:80'],
            'group' => ['nullable', 'string', 'max:60'],
            'description' => ['nullable', 'string', 'max:255'],
            ...$extra,
        ], ['slug.unique' => 'Another module already uses this slug.', 'slug.regex' => 'Use only small letters, numbers and dashes.']);

        $data['group'] = trim((string) ($data['group'] ?? '')) ?: 'Custom modules';

        return $data;
    }

    /** Sidebar groups to pick from: the built-in ones plus those already used by modules. */
    private function groups(): array
    {
        return collect(Permissions::forPage())->pluck('group')->merge(CustomModule::pluck('group'))
            ->push('Custom modules')->unique()->values()->all();
    }
}
