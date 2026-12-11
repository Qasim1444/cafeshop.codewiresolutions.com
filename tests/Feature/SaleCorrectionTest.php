<?php

namespace Tests\Feature;

use App\Models\ActivityLog;
use App\Models\CashSession;
use App\Models\Category;
use App\Models\CustomModule;
use App\Models\Product;
use App\Models\Purchase;
use App\Models\Sale;
use App\Models\Setting;
use App\Models\StockAdjustment;
use App\Models\Supplier;
use App\Models\User;
use App\Services\PosService;
use App\Support\Permissions;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class SaleCorrectionTest extends TestCase
{
    use RefreshDatabase;

    private Product $milk;

    private Product $bread;

    private Product $eggs;

    protected function setUp(): void
    {
        parent::setUp();
        Setting::put(['taxRate' => 10, 'taxInclusive' => false, 'serviceCharge' => 0, 'roundTotals' => false, 'maxDiscount' => 20]);
        $cat = Category::create(['name' => 'Grocery']);
        $this->milk = Product::create(['name' => 'Milk', 'sku' => 'M1', 'category_id' => $cat->id, 'price' => 2, 'cost' => 1, 'stock' => 10]);
        $this->bread = Product::create(['name' => 'Bread', 'sku' => 'B1', 'category_id' => $cat->id, 'price' => 1.5, 'cost' => 1, 'stock' => 5]);
        $this->eggs = Product::create(['name' => 'Eggs', 'sku' => 'E1', 'category_id' => $cat->id, 'price' => 3, 'cost' => 2, 'stock' => 4]);
    }

    /** Admin with every permission except the ones listed. */
    private function admin(array $without = []): User
    {
        return User::factory()->create(['permissions' => array_diff(Permissions::keys(), $without)]);
    }

    /** Milk × 3 + Bread × 2 = 9 + 10% tax = 9.90 */
    private function sale(User $user): array
    {
        return $this->actingAs($user)->postJson('/data/orders', [
            'uid' => uniqid(), 'ref' => '1', 'payment' => 'cash', 'customer' => '',
            'items' => [['productId' => $this->milk->id, 'qty' => 3], ['productId' => $this->bread->id, 'qty' => 2]],
        ])->assertCreated()->json('row');
    }

    public function test_remove_a_wrong_item_change_qty_and_add_one_restocks_and_recalculates(): void
    {
        $user = $this->admin();
        $sale = $this->sale($user);

        // Bread was added by mistake, milk was 2 not 3, eggs were forgotten, paid by card.
        $res = $this->actingAs($user)->putJson("/data/orders/{$sale['id']}", [
            'items' => [['productId' => $this->milk->id, 'qty' => 2], ['productId' => $this->eggs->id, 'qty' => 1]],
            'payment' => 'card', 'customer' => 'Sara', 'reason' => 'wrong item scanned',
        ])->assertOk();

        // 2×2 + 1×3 = 7 + 10% = 7.70; was 9.90 → give back 2.20
        $res->assertJsonPath('row.total', 7.7)->assertJsonPath('row.payment', 'card')->assertJsonPath('row.customer', 'Sara')
            ->assertJsonPath('difference', -2.2)->assertJsonPath('row.editedBy', $user->name);
        $this->assertEquals(8, $this->milk->fresh()->stock);
        $this->assertEquals(5, $this->bread->fresh()->stock);
        $this->assertEquals(3, $this->eggs->fresh()->stock);
        $this->assertCount(2, Sale::first()->items);
        $this->assertTrue(ActivityLog::where('text', 'like', '%corrected%removed 2 × Bread%wrong item scanned%')->exists());
    }

    public function test_correction_needs_permission_a_reason_and_no_refunds(): void
    {
        $sale = $this->sale($this->admin());
        $body = ['items' => [['productId' => $this->milk->id, 'qty' => 1]], 'payment' => 'cash'];

        $this->actingAs($this->admin(['orders.edit']))->putJson("/data/orders/{$sale['id']}", $body + ['reason' => 'x'])->assertForbidden();
        $this->actingAs($this->admin())->putJson("/data/orders/{$sale['id']}", $body)->assertJsonValidationErrors('reason');

        $this->actingAs($this->admin())->postJson('/data/returns', ['orderId' => $sale['id'], 'items' => [['productId' => $this->milk->id, 'qty' => 1]]])->assertCreated();
        $this->actingAs($this->admin())->putJson("/data/orders/{$sale['id']}", $body + ['reason' => 'x'])->assertJsonValidationErrors('id');
        $this->actingAs($this->admin())->deleteJson("/data/orders/{$sale['id']}", ['reason' => 'x'])->assertJsonValidationErrors('id');
    }

    public function test_adding_more_than_stock_is_refused(): void
    {
        $user = $this->admin();
        $sale = $this->sale($user);
        $this->actingAs($user)->putJson("/data/orders/{$sale['id']}", [
            'items' => [['productId' => $this->eggs->id, 'qty' => 9]], 'payment' => 'cash', 'reason' => 'x',
        ])->assertJsonValidationErrors('items');
        $this->assertEquals(7, $this->milk->fresh()->stock); // nothing changed
    }

    public function test_void_restocks_keeps_the_record_and_stops_counting_it(): void
    {
        $user = $this->admin();
        $session = CashSession::create(['opened_at' => now()->subMinute(), 'opened_by' => 'x', 'opening' => 50]);
        $sale = $this->sale($user);

        $this->actingAs($this->admin(['orders.delete']))->deleteJson("/data/orders/{$sale['id']}", ['reason' => 'x'])->assertForbidden();
        $this->actingAs($user)->deleteJson("/data/orders/{$sale['id']}")->assertJsonValidationErrors('reason');
        $this->actingAs($user)->deleteJson("/data/orders/{$sale['id']}", ['reason' => 'rung up twice'])
            ->assertOk()->assertJsonPath('row.status', 'void')->assertJsonPath('row.voidReason', 'rung up twice');

        $this->assertEquals(10, $this->milk->fresh()->stock);
        $this->assertEquals(5, $this->bread->fresh()->stock);
        $this->assertSame(1, Sale::count());
        $this->assertEquals(50, PosService::expectedCash($session)['expected']);
        // A voided sale can't be refunded or voided again.
        $this->actingAs($user)->postJson('/data/returns', ['orderId' => $sale['id'], 'items' => [['productId' => $this->milk->id, 'qty' => 1]]])
            ->assertJsonValidationErrors('orderId');
        $this->actingAs($user)->deleteJson("/data/orders/{$sale['id']}", ['reason' => 'x'])->assertJsonValidationErrors('id');
    }

    public function test_delete_purchase_and_undo_adjustment_reverse_stock(): void
    {
        $user = $this->admin();
        $supplier = Supplier::create(['name' => 'Dairy Co']);
        $pid = $this->actingAs($user)->postJson('/data/purchases', [
            'supplierId' => $supplier->id, 'date' => today()->toDateString(), 'paid' => true,
            'items' => [['productId' => $this->milk->id, 'qty' => 5, 'cost' => 1]],
        ])->assertCreated()->json('row.id');
        $this->assertEquals(15, $this->milk->fresh()->stock);

        $this->actingAs($this->admin(['purchases.delete']))->deleteJson("/data/purchases/{$pid}")->assertForbidden();
        $this->actingAs($user)->deleteJson("/data/purchases/{$pid}")->assertOk()->assertJsonPath('products.0.stock', 10);
        $this->assertSame(0, Purchase::count());

        $aid = $this->actingAs($user)->postJson('/data/adjustments', [
            'productId' => $this->bread->id, 'direction' => 'remove', 'qty' => 2, 'reason' => 'Damaged',
        ])->assertCreated()->json('row.id');
        $this->assertEquals(3, $this->bread->fresh()->stock);
        $this->actingAs($user)->deleteJson("/data/adjustments/{$aid}")->assertOk();
        $this->assertEquals(5, $this->bread->fresh()->stock);
        $this->assertSame(0, StockAdjustment::count());
    }

    public function test_purchase_whose_stock_was_already_sold_cannot_be_deleted(): void
    {
        $user = $this->admin();
        $supplier = Supplier::create(['name' => 'Dairy Co']);
        $pid = $this->actingAs($user)->postJson('/data/purchases', [
            'supplierId' => $supplier->id, 'date' => today()->toDateString(), 'paid' => true,
            'items' => [['productId' => $this->eggs->id, 'qty' => 2, 'cost' => 2]],
        ])->json('row.id');
        $this->eggs->update(['stock' => 1]); // sold meanwhile
        $this->actingAs($user)->deleteJson("/data/purchases/{$pid}")->assertJsonValidationErrors('id');
        $this->assertSame(1, Purchase::count());
    }

    public function test_view_only_admin_sees_lists_but_cannot_change_anything(): void
    {
        $readOnly = collect(Permissions::forPage())->flatMap(fn ($g) => $g['modules'])
            ->flatMap(fn ($m) => array_map(fn ($a) => "{$m['key']}.{$a}", $m['readOnly']))->all();
        $this->assertContains('orders.view', $readOnly);
        $this->assertNotContains('pos.view', $readOnly); // selling is not viewing
        $this->assertNotContains('orders.edit', $readOnly);

        $viewer = User::factory()->create(['permissions' => $readOnly]);
        $this->actingAs($viewer)->get('/orders')->assertOk();
        $this->actingAs($viewer)->get('/pos')->assertForbidden();
        $this->actingAs($viewer)->getJson('/data/products')->assertOk();
        $this->actingAs($viewer)->postJson('/data/customers', ['name' => 'X'])->assertForbidden();
        $this->actingAs($viewer)->postJson('/data/orders', ['uid' => 'a', 'ref' => '1', 'payment' => 'cash', 'items' => [['productId' => $this->milk->id, 'qty' => 1]]])->assertForbidden();
    }

    public function test_cached_lists_change_after_a_sale_and_checkout_uses_few_queries(): void
    {
        $user = $this->admin();
        $this->actingAs($user)->getJson('/data/products')->assertJsonPath('2.stock', 10); // newest first: eggs, bread, milk

        \Illuminate\Support\Facades\DB::enableQueryLog();
        $this->actingAs($user)->postJson('/data/orders', [
            'uid' => 'q', 'ref' => '1', 'payment' => 'cash', 'customer' => '',
            'items' => [['productId' => $this->milk->id, 'qty' => 1], ['productId' => $this->bread->id, 'qty' => 1], ['productId' => $this->eggs->id, 'qty' => 1]],
        ])->assertCreated()->assertJsonCount(3, 'products');
        $writes = collect(\Illuminate\Support\Facades\DB::getQueryLog())->pluck('query')
            ->filter(fn ($q) => preg_match('/^(insert|update)/i', $q) && ! str_contains($q, 'users'))->count();
        // sale, invoice number, all lines, all stock, activity log: same count for 3 items as for 1
        $this->assertSame(5, $writes);

        $this->actingAs($user)->getJson('/data/products')->assertJsonPath('2.stock', 9);
    }

    public function test_super_admin_builds_a_module_which_appears_in_permissions_and_works(): void
    {
        $boss = User::factory()->superAdmin()->create();
        $admin = $this->admin();

        $this->actingAs($admin)->post('/modules', ['name' => 'Repairs'])->assertForbidden();
        $this->actingAs($boss)->get('/modules/create')->assertOk();
        $this->actingAs($boss)->post('/modules', ['name' => 'Repairs', 'slug' => 'Bad Slug!', 'group' => 'Service'])->assertRedirect('/modules');
        $m = CustomModule::firstOrFail();
        $this->assertSame('bad-slug', $m->slug); // cleaned to letters, numbers, dashes
        $m->delete();

        $this->actingAs($boss)->post('/modules', ['name' => 'Repairs', 'slug' => 'repairs', 'group' => 'Service'])->assertRedirect('/modules');
        $this->actingAs($boss)->post('/modules', ['name' => 'Other', 'slug' => 'repairs'])->assertSessionHasErrors('slug');
        $m = CustomModule::firstOrFail();
        $this->assertSame(['title', 'details', 'amount', 'date'], array_column($m->fields, 'key'));
        $this->actingAs($boss)->get("/modules/{$m->id}/edit")->assertOk();
        $this->actingAs($boss)->put("/modules/{$m->id}", ['name' => 'Repairs desk', 'slug' => 'changed', 'group' => 'Service'])->assertRedirect('/modules');
        $this->assertSame('repairs', $m->fresh()->slug); // the slug never changes

        Permissions::flush();
        $this->assertContains('custom_repairs.create', Permissions::keys());
        $this->assertContains('custom_repairs.view', $admin->fresh()->permissions); // open to admins by default

        $this->actingAs($admin)->get('/m/repairs')->assertOk();
        $res = "/data/mod{$m->id}";
        $this->actingAs($admin)->postJson($res, ['amount' => 5])->assertJsonValidationErrors('title');
        $this->actingAs($admin)->postJson($res, ['title' => 'Fan', 'amount' => 'lots'])->assertJsonValidationErrors('amount');
        $id = $this->actingAs($admin)->postJson($res, ['title' => 'Fan', 'amount' => 5])->assertCreated()->json('row.id');
        $this->actingAs($admin)->putJson("{$res}/{$id}", ['amount' => 7])->assertOk()->assertJsonPath('row.amount', 7)->assertJsonPath('row.title', 'Fan');
        $this->actingAs($admin)->getJson($res)->assertOk()->assertJsonCount(1);

        // Unticked by the Super Admin: hidden and blocked.
        $blocked = $this->admin(['custom_repairs.view', 'custom_repairs.create', 'custom_repairs.edit', 'custom_repairs.delete']);
        $this->actingAs($blocked)->get('/m/repairs')->assertForbidden();
        $this->actingAs($blocked)->getJson($res)->assertForbidden();

        // Deleting the module removes its records and its key.
        $this->actingAs($boss)->delete("/modules/{$m->id}")->assertRedirect('/modules');
        Permissions::flush();
        $this->assertNotContains('custom_repairs.view', Permissions::keys());
        $this->actingAs($boss)->getJson($res)->assertNotFound();
    }
}
