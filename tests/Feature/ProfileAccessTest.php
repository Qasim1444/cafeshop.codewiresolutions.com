<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class ProfileAccessTest extends TestCase
{
    use RefreshDatabase;

    public function test_admin_can_upload_replace_and_remove_profile_picture(): void
    {
        Storage::fake('public');
        $admin = User::factory()->create();

        $this->actingAs($admin)->post('/settings/avatar', ['avatar' => UploadedFile::fake()->image('me.jpg', 200, 200)])
            ->assertSessionHasNoErrors()->assertSessionHas('success');
        $first = $admin->fresh()->avatar;
        Storage::disk('public')->assertExists($first);

        $this->actingAs($admin)->post('/settings/avatar', ['avatar' => UploadedFile::fake()->image('new.png', 100, 100)]);
        Storage::disk('public')->assertMissing($first); // old picture deleted
        $this->actingAs($admin)->get('/pos')->assertInertia(fn ($p) => $p->where('auth.user.avatar', '/storage/'.$admin->fresh()->avatar));

        $this->actingAs($admin)->delete('/settings/avatar');
        $this->assertNull($admin->fresh()->avatar);
    }

    public function test_avatar_must_be_a_small_image(): void
    {
        Storage::fake('public');
        $admin = User::factory()->create();

        $this->actingAs($admin)->post('/settings/avatar', ['avatar' => UploadedFile::fake()->create('virus.php', 10, 'text/plain')])
            ->assertSessionHasErrors('avatar');
        $this->actingAs($admin)->post('/settings/avatar', ['avatar' => UploadedFile::fake()->image('big.jpg')->size(3000)])
            ->assertSessionHasErrors('avatar');
        $this->assertNull($admin->fresh()->avatar);
    }

    public function test_admin_cannot_change_own_login_email_but_super_admin_can(): void
    {
        $admin = User::factory()->create(['email' => 'admin@shop.test']);
        $this->actingAs($admin)->patch('/settings/profile', ['name' => 'New Name', 'email' => 'hacker@x.test'])->assertSessionHasNoErrors();
        $this->assertSame('New Name', $admin->fresh()->name);
        $this->assertSame('admin@shop.test', $admin->fresh()->email);

        $owner = User::factory()->superAdmin()->create();
        $this->actingAs($owner)->patch('/settings/profile', ['name' => 'Owner', 'email' => 'owner@shop.test'])->assertSessionHasNoErrors();
        $this->assertSame('owner@shop.test', $owner->fresh()->email);
    }

    public function test_add_product_page_needs_create_and_edit_page_needs_edit(): void
    {
        $editor = User::factory()->create(['permissions' => ['products.view', 'products.edit']]);
        $creator = User::factory()->create(['permissions' => ['products.view', 'products.create']]);

        $this->actingAs($editor)->get('/products/create')->assertForbidden();
        $this->actingAs($editor)->get('/products/create?id=1')->assertOk();
        $this->actingAs($creator)->get('/products/create')->assertOk();
        $this->actingAs($creator)->get('/products/create?id=1')->assertForbidden();

        // The sidebar only offers pages the admin may open.
        $this->actingAs($creator)->get('/products')->assertInertia(fn ($p) => $p
            ->where('auth.paths', fn ($paths) => collect($paths)->contains('products/create') && ! collect($paths)->contains('expenses')));
        $this->actingAs($editor)->get('/products')->assertInertia(fn ($p) => $p
            ->where('auth.paths', fn ($paths) => ! collect($paths)->contains('products/create')));
    }

    public function test_private_lists_need_the_matching_module(): void
    {
        $cashier = User::factory()->create(['permissions' => ['pos.view']]);

        $this->actingAs($cashier)->getJson('/data/products')->assertOk(); // POS needs the catalog
        foreach (['customers', 'suppliers', 'expenses', 'purchases', 'cashSessions', 'activity', 'employees', 'expenseCategories'] as $list) {
            $this->actingAs($cashier)->getJson("/data/{$list}")->assertForbidden();
        }
        foreach (['/customers', '/expenses', '/admins', '/permissions', '/system-settings', '/reports/daily'] as $page) {
            $this->actingAs($cashier)->get($page)->assertForbidden();
        }
    }
}
