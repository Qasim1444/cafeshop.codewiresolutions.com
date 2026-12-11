<?php

namespace Tests\Feature;

use App\Models\Product;
use App\Models\User;
use App\Support\Permissions;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Route;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class PermissionTest extends TestCase
{
    use RefreshDatabase;

    public function test_new_admin_gets_every_module_and_super_admin_is_sent_to_permissions_page(): void
    {
        $owner = User::factory()->superAdmin()->create();

        $this->actingAs($owner)->post('/admins', [
            'name' => 'Ali', 'email' => 'ali@shop.test', 'password' => 'secret-pass-123', 'password_confirmation' => 'secret-pass-123', 'role' => 'manager',
        ])->assertRedirect('/permissions?admin='.User::where('email', 'ali@shop.test')->value('id'));

        $ali = User::where('email', 'ali@shop.test')->first();
        $this->assertEqualsCanonicalizing(Permissions::keys(), $ali->permissions);
        $this->flushSession(); // a new login, not the owner's session
        $this->actingAs($ali)->get('/expenses')->assertOk();
    }

    public function test_admin_can_only_open_permitted_pages(): void
    {
        $admin = User::factory()->create(['permissions' => ['products.view', 'reports.sales']]);

        $this->actingAs($admin)->get('/products')->assertOk();
        $this->actingAs($admin)->get('/reports/sales')->assertOk();
        $this->actingAs($admin)->get('/reports/tax')->assertForbidden();
        $this->actingAs($admin)->get('/expenses')->assertForbidden();
        $this->actingAs($admin)->get('/products/create')->assertForbidden(); // needs create or edit
        $this->actingAs($admin)->get('/faq')->assertOk(); // always allowed
        $this->actingAs($admin)->get('/settings/profile')->assertOk();
        $this->actingAs($admin)->postJson('/data/orders', [])->assertForbidden(); // selling needs pos.view
    }

    public function test_super_admin_opens_everything(): void
    {
        $owner = User::factory()->superAdmin()->create(['permissions' => []]);

        foreach (['/products', '/expenses', '/reports/tax', '/permissions', '/admins'] as $url) {
            $this->actingAs($owner)->get($url)->assertOk();
        }
    }

    public function test_super_admin_saves_permissions_with_view_implied_and_unknown_rejected(): void
    {
        $owner = User::factory()->superAdmin()->create();
        $admin = User::factory()->create(['permissions' => []]);

        $this->actingAs($owner)->put("/permissions/{$admin->id}", ['permissions' => ['products.delete', 'reports.tax']])
            ->assertSessionHasNoErrors()->assertSessionHas('success');
        $this->assertSame(['products.delete', 'products.view', 'reports.tax'], $admin->fresh()->permissions);

        $this->actingAs($owner)->put("/permissions/{$admin->id}", ['permissions' => ['admins.create']])
            ->assertSessionHasErrors('permissions.0');

        $this->actingAs($owner)->put("/permissions/{$admin->id}", ['permissions' => []])->assertSessionHasNoErrors();
        $this->assertSame([], $admin->fresh()->permissions);
    }

    public function test_admin_cannot_change_permissions(): void
    {
        $admin = User::factory()->create(['permissions' => Permissions::keys()]);

        $this->actingAs($admin)->get('/permissions')->assertForbidden();
        $this->actingAs($admin)->put("/permissions/{$admin->id}", ['permissions' => Permissions::keys()])->assertForbidden();
        $this->actingAs($admin)->get('/system-settings')->assertForbidden();
    }

    public function test_permissions_page_lists_modules_and_shares_access_with_frontend(): void
    {
        $owner = User::factory()->superAdmin()->create();
        $admin = User::factory()->create(['permissions' => ['customers.view', 'customers.create']]);

        $this->actingAs($owner)->get('/permissions?admin='.$admin->id)->assertInertia(fn (Assert $page) => $page
            ->component('permissions/index')
            ->where('selected', $admin->id)
            ->has('groups')
            ->where('admins.0.permissions', ['customers.create', 'customers.view']));

        $this->actingAs($admin)->get('/customers')->assertInertia(fn (Assert $page) => $page
            ->where('auth.module', 'customers')
            ->where('auth.permissions', ['customers.create', 'customers.view'])
            ->where('auth.paths', fn ($paths) => collect($paths)->contains('customers') && ! collect($paths)->contains('products')));
    }

    public function test_login_sends_admin_to_first_permitted_page(): void
    {
        $admin = User::factory()->create(['email' => 'x@shop.test', 'permissions' => ['stock.view']]);

        $this->post('/login', ['email' => 'x@shop.test', 'password' => 'password'])->assertRedirect('/stock');
        $this->get('/')->assertRedirect('/stock');
        $this->get('/menu')->assertRedirect('/stock');
    }

    public function test_new_page_route_is_added_to_permissions_automatically(): void
    {
        Route::middleware(['web', 'auth', 'permission'])->get('loyalty-cards', fn () => 'ok');
        Route::getRoutes()->refreshNameLookups();
        (new \ReflectionProperty(Permissions::class, 'modules'))->setValue(null, null);

        $this->assertContains('loyalty_cards.view', Permissions::keys());
        $this->assertSame('Other', collect(Permissions::forPage())->firstWhere('group', 'Other')['group']);

        // Admins who were not restricted get the new module straight away.
        $this->actingAs(User::factory()->create())->get('/loyalty-cards')->assertOk();

        $admin = User::factory()->create(['permissions' => []]);
        $this->actingAs($admin)->get('/loyalty-cards')->assertForbidden();
        $admin->forceFill(['permissions' => ['loyalty_cards.view']])->save();
        $this->actingAs($admin->fresh())->get('/loyalty-cards')->assertOk();
    }

    public function test_action_from_a_tab_showing_another_user_is_refused(): void
    {
        // The admin's tab is open; then the Super Admin logs in in the same browser (one shared login).
        $admin = User::factory()->create(['permissions' => array_values(array_diff(Permissions::keys(), ['products.delete']))]);
        $owner = User::factory()->superAdmin()->create();
        $product = Product::create(['name' => 'Paper', 'sku' => 'P1', 'price' => 1, 'stock' => 1]);

        // Clicking Delete in the old admin tab must not run with the Super Admin's rights.
        $this->actingAs($owner)->deleteJson("/data/products/{$product->id}", [], ['X-User-Id' => (string) $admin->id])->assertStatus(409);
        $this->assertNotNull($product->fresh());

        // Page forms too (e.g. the profile form would otherwise rename the Super Admin).
        $this->actingAs($owner)->patch('/settings/profile', ['name' => 'Hacked', 'email' => $owner->email], ['X-User-Id' => (string) $admin->id, 'X-Inertia' => 'true'])
            ->assertStatus(409);
        $this->assertNotSame('Hacked', $owner->fresh()->name);

        // The real admin is refused by permission; matching user + permission works.
        $this->flushSession();
        $this->actingAs($admin)->deleteJson("/data/products/{$product->id}", [], ['X-User-Id' => (string) $admin->id])->assertForbidden();
        $this->flushSession();
        $this->actingAs($owner)->deleteJson("/data/products/{$product->id}", [], ['X-User-Id' => (string) $owner->id])->assertOk();
    }
}
