<?php

namespace Tests\Feature;

use App\Models\Sale;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class AdminManagementTest extends TestCase
{
    use RefreshDatabase;

    private function newAdmin(array $overrides = []): array
    {
        return array_merge([
            'name' => 'Shop Keeper',
            'email' => 'Keeper@Shop.test',
            'password' => 'secret-pass-123',
            'password_confirmation' => 'secret-pass-123',
            'role' => 'manager',
        ], $overrides);
    }

    public function test_public_registration_is_disabled(): void
    {
        $this->get('/register')->assertNotFound();
        $this->post('/register', $this->newAdmin())->assertNotFound();
        $this->assertDatabaseCount('users', 0);
    }

    public function test_create_super_admin_command_runs_only_once(): void
    {
        $this->artisan('pos:create-super-admin')
            ->expectsQuestion('Name', 'Owner')
            ->expectsQuestion('Email', 'owner@shop.test')
            ->expectsQuestion('Password (min 8 characters)', 'owner-pass-123')
            ->expectsQuestion('Confirm password', 'owner-pass-123')
            ->assertSuccessful();

        $owner = User::where('email', 'owner@shop.test')->firstOrFail();
        $this->assertTrue($owner->isSuperAdmin());
        $this->assertTrue($owner->is_active);

        $this->artisan('pos:create-super-admin')->assertFailed();
        $this->assertSame(1, User::where('role', User::ROLE_SUPER_ADMIN)->count());
    }

    public function test_super_admin_creates_admin_who_can_then_log_in(): void
    {
        $owner = User::factory()->superAdmin()->create();

        $this->actingAs($owner)->get('/admins')->assertOk();
        $this->actingAs($owner)->post('/admins', $this->newAdmin(['role' => 'owner']))->assertSessionHasErrors('role'); // unknown role
        $this->actingAs($owner)->post('/admins', $this->newAdmin())
            ->assertSessionHasNoErrors()->assertSessionHas('success');

        $admin = User::where('email', 'keeper@shop.test')->firstOrFail(); // email stored lower-case
        $this->assertTrue($admin->isAdmin());
        $this->assertSame('manager', $admin->staffRole());
        $this->assertSame($owner->id, $admin->created_by);

        auth()->logout();
        $this->post('/login', ['email' => 'keeper@shop.test', 'password' => 'secret-pass-123'])->assertRedirect('/dashboard');
        $this->assertAuthenticatedAs($admin);
        $this->assertNotNull($admin->fresh()->last_login_at);
    }

    public function test_admin_cannot_manage_admins(): void
    {
        $admin = User::factory()->create();
        $other = User::factory()->create();

        $this->actingAs($admin)->get('/admins')->assertForbidden();
        $this->actingAs($admin)->post('/admins', $this->newAdmin())->assertForbidden();
        $this->actingAs($admin)->delete("/admins/{$other->id}")->assertForbidden();
        $this->actingAs($admin)->get('/system-settings')->assertForbidden();
        $this->assertNotNull($other->fresh());
    }

    public function test_create_validates_input(): void
    {
        $owner = User::factory()->superAdmin()->create();
        User::factory()->create(['email' => 'taken@shop.test']);

        $this->actingAs($owner)->post('/admins', $this->newAdmin(['email' => 'TAKEN@shop.test', 'password_confirmation' => 'nope']))
            ->assertSessionHasErrors(['email', 'password']);
        $this->assertSame(0, User::where('created_by', $owner->id)->count());
    }

    public function test_disabled_admin_cannot_log_in_and_is_logged_out(): void
    {
        $owner = User::factory()->superAdmin()->create();
        $admin = User::factory()->create();

        $this->actingAs($owner)->put("/admins/{$admin->id}", ['name' => $admin->name, 'email' => $admin->email, 'is_active' => false])
            ->assertSessionHasNoErrors();
        $this->assertFalse($admin->fresh()->is_active);

        auth()->logout();
        $this->post('/login', ['email' => $admin->email, 'password' => 'password'])->assertSessionHasErrors('email');
        $this->assertGuest();

        // Already signed in when disabled: logged out on the next request.
        $this->actingAs($admin->fresh())->get('/dashboard')->assertRedirect('/login');
        $this->assertGuest();
    }

    public function test_super_admin_can_reset_admin_password(): void
    {
        $owner = User::factory()->superAdmin()->create();
        $admin = User::factory()->create();

        $this->actingAs($owner)->put("/admins/{$admin->id}", [
            'name' => 'Renamed', 'email' => $admin->email, 'is_active' => true,
            'password' => 'new-pass-456', 'password_confirmation' => 'new-pass-456',
        ])->assertSessionHasNoErrors();

        $this->assertSame('Renamed', $admin->fresh()->name);
        auth()->logout();
        $this->post('/login', ['email' => $admin->email, 'password' => 'new-pass-456'])->assertRedirect('/dashboard');
    }

    public function test_own_account_cannot_be_changed_here_but_a_co_owner_can(): void
    {
        $owner = User::factory()->superAdmin()->create();
        $other = User::factory()->superAdmin()->create();

        // Your own account: only in Profile, so the shop can never lose its last Super Admin.
        $this->actingAs($owner)->put("/admins/{$owner->id}", ['name' => 'x', 'email' => $owner->email, 'is_active' => false, 'role' => 'viewer'])->assertNotFound();
        $this->actingAs($owner)->delete("/admins/{$owner->id}")->assertNotFound();
        $this->assertTrue($owner->fresh()->isSuperAdmin());

        // A co-owner can be moved to a staff role.
        $this->actingAs($owner)->put("/admins/{$other->id}", ['name' => $other->name, 'email' => $other->email, 'is_active' => true, 'role' => 'cashier'])
            ->assertSessionHasNoErrors();
        $other->refresh();
        $this->assertTrue($other->isAdmin());
        $this->assertTrue($other->hasPermission('pos.view'));
        $this->assertFalse($other->hasPermission('expenses.view'));
    }

    public function test_roles_set_permissions_and_super_admin_role_makes_a_co_owner(): void
    {
        $owner = User::factory()->superAdmin()->create();
        $this->actingAs($owner)->post('/admins', $this->newAdmin(['role' => 'viewer']))->assertRedirect();
        $viewer = User::where('email', 'keeper@shop.test')->first();
        $this->assertTrue($viewer->hasPermission('orders.view'));
        $this->assertFalse($viewer->hasPermission('pos.view'));
        $this->assertFalse($viewer->hasPermission('products.create'));

        // Same role on edit keeps fine-tuning; ticking on the Permissions page turns it into Custom.
        $this->actingAs($owner)->put("/permissions/{$viewer->id}", ['permissions' => ['orders.view']]);
        $this->assertSame('custom', $viewer->fresh()->staffRole());

        $this->actingAs($owner)->post('/admins', $this->newAdmin(['email' => 'co@shop.test', 'role' => 'super_admin']))->assertRedirect('/admins');
        $this->assertTrue(User::where('email', 'co@shop.test')->first()->isSuperAdmin());
    }

    public function test_admin_with_sales_cannot_be_deleted_but_others_can(): void
    {
        $owner = User::factory()->superAdmin()->create();
        $busy = User::factory()->create();
        $idle = User::factory()->create();
        Sale::forceCreate([
            'reference' => '1001', 'user_id' => $busy->id, 'payment_method' => 'cash', 'currency' => 'USD',
            'subtotal' => 1, 'discount_percent' => 0, 'discount' => 0, 'service_rate' => 0, 'service' => 0,
            'tax_rate' => 0, 'tax_inclusive' => false, 'tax' => 0, 'total' => 1, 'items_count' => 1, 'sold_at' => now(),
        ]);

        $this->actingAs($owner)->delete("/admins/{$busy->id}")->assertSessionHas('error');
        $this->assertNotNull($busy->fresh());

        $this->actingAs($owner)->delete("/admins/{$idle->id}")->assertSessionHas('success');
        $this->assertNull($idle->fresh());
    }

    public function test_pages_require_login(): void
    {
        $this->get('/pos')->assertRedirect('/login');
        $this->get('/products')->assertRedirect('/login');
        $this->get('/admins')->assertRedirect('/login');
    }
}
