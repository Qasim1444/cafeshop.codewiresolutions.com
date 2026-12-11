<?php

namespace Tests\Feature;

use App\Models\Category;
use App\Models\Customer;
use App\Models\Product;
use App\Models\Sale;
use App\Models\Setting;
use App\Models\Supplier;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class PosApiTest extends TestCase
{
    use RefreshDatabase;

    private Product $milk;

    private Product $bread;

    protected function setUp(): void
    {
        parent::setUp();
        Setting::put(['taxRate' => 10, 'taxInclusive' => false, 'serviceCharge' => 0, 'roundTotals' => false, 'maxDiscount' => 20]);
        $cat = Category::create(['name' => 'Grocery', 'subs' => ['Dairy']]);
        $this->milk = Product::create(['name' => 'Milk', 'sku' => 'M1', 'category_id' => $cat->id, 'price' => 2, 'cost' => 1.2, 'stock' => 10]);
        $this->bread = Product::create(['name' => 'Bread', 'sku' => 'B1', 'category_id' => $cat->id, 'price' => 1.5, 'cost' => 1, 'stock' => 5]);
    }

    private function cashier(array $permissions = ['pos.view']): User
    {
        return User::factory()->create(['permissions' => $permissions]);
    }

    private function sell(User $user, array $overrides = [])
    {
        return $this->actingAs($user)->postJson('/data/orders', array_merge([
            'uid' => 'uid-'.uniqid(), 'ref' => '4821', 'payment' => 'cash', 'customer' => 'Ahmed Ali',
            'items' => [['productId' => $this->milk->id, 'qty' => 3], ['productId' => $this->bread->id, 'qty' => 2]],
        ], $overrides));
    }

    public function test_sale_uses_database_prices_reduces_stock_and_creates_customer(): void
    {
        $res = $this->sell($this->cashier(), ['items' => [
            ['productId' => $this->milk->id, 'qty' => 3, 'price' => 0.01], // a browser price is ignored
            ['productId' => $this->bread->id, 'qty' => 2],
        ]])->assertCreated();

        $res->assertJsonPath('row.subtotal', 9)->assertJsonPath('row.tax', 0.9)->assertJsonPath('row.total', 9.9)
            ->assertJsonPath('row.invoiceNo', '000001')->assertJsonPath('row.customer', 'Ahmed Ali');
        $this->assertEquals(7, $this->milk->fresh()->stock);
        $this->assertEquals(3, $this->bread->fresh()->stock);
        $this->assertSame(1, Customer::where('name', 'Ahmed Ali')->count());
        $this->assertEquals(1.2, Sale::first()->items()->where('product_id', $this->milk->id)->value('cost'));
        $this->assertCount(2, $res->json('products'));

        // Same buyer again (different case) does not create a duplicate customer.
        $this->sell($this->cashier(), ['customer' => '  ahmed ali '])->assertCreated();
        $this->assertSame(1, Customer::count());
    }

    public function test_the_same_checkout_is_never_saved_twice(): void
    {
        $user = $this->cashier();
        $this->sell($user, ['uid' => 'same'])->assertCreated();
        $this->sell($user, ['uid' => 'same'])->assertCreated();

        $this->assertSame(1, Sale::count());
        $this->assertEquals(7, $this->milk->fresh()->stock);
    }

    public function test_sale_is_refused_without_stock_or_permission(): void
    {
        $this->sell($this->cashier(), ['items' => [['productId' => $this->bread->id, 'qty' => 6]]])->assertJsonValidationErrors('items');
        $this->assertEquals(5, $this->bread->fresh()->stock);

        $this->sell($this->cashier(['orders.view']))->assertForbidden();
        $this->sell($this->cashier(), ['discountPct' => 10])->assertJsonValidationErrors('discountPct'); // needs pos.discount
        $this->sell($this->cashier(['pos.view', 'pos.discount']), ['discountPct' => 50])->assertJsonValidationErrors('discountPct'); // above max
        $this->sell($this->cashier(['pos.view', 'pos.discount']), ['discountPct' => 10])->assertCreated()->assertJsonPath('row.discount', 0.9);
        $this->assertSame(1, Sale::count());
    }

    public function test_refund_restocks_and_returns_the_share_actually_paid(): void
    {
        $order = $this->sell($this->cashier(['pos.view', 'pos.discount']), ['discountPct' => 10])->json('row'); // total 8.91 for subtotal 9
        $admin = $this->cashier(['orders.view', 'orders.refund']);

        $res = $this->actingAs($admin)->postJson('/data/returns', ['orderId' => $order['id'], 'items' => [['productId' => $this->milk->id, 'qty' => 1]], 'reason' => 'Spoiled'])
            ->assertCreated();
        $res->assertJsonPath('row.amount', 1.98)->assertJsonPath('order.status', 'partly refunded');
        $this->assertEquals(8, $this->milk->fresh()->stock);

        $this->actingAs($admin)->postJson('/data/returns', ['orderId' => $order['id'], 'items' => [['productId' => $this->milk->id, 'qty' => 3]]])
            ->assertJsonValidationErrors('items'); // only 2 left to return
        $this->actingAs($this->cashier(['orders.view']))->postJson('/data/returns', ['orderId' => $order['id'], 'items' => [['productId' => $this->milk->id, 'qty' => 1]]])
            ->assertForbidden();
    }

    public function test_purchase_adds_stock_and_updates_cost_adjustment_blocks_negative_stock(): void
    {
        $supplier = Supplier::create(['name' => 'FreshCo']);
        $admin = $this->cashier(['purchases.view', 'purchases.create', 'stock_adjustments.view', 'stock_adjustments.create']);

        $this->actingAs($admin)->postJson('/data/purchases', [
            'supplierId' => $supplier->id, 'date' => '2026-12-11', 'paid' => false,
            'items' => [['productId' => $this->milk->id, 'qty' => 20, 'cost' => 1.1]],
        ])->assertCreated()->assertJsonPath('row.total', 22);
        $this->assertEquals(30, $this->milk->fresh()->stock);
        $this->assertEquals(1.1, $this->milk->fresh()->cost);

        $this->actingAs($admin)->postJson('/data/adjustments', ['productId' => $this->bread->id, 'direction' => 'remove', 'qty' => 9, 'reason' => 'Damaged'])
            ->assertJsonValidationErrors('qty');
        $this->actingAs($admin)->postJson('/data/adjustments', ['productId' => $this->bread->id, 'direction' => 'remove', 'qty' => 2, 'reason' => 'Damaged'])
            ->assertCreated()->assertJsonPath('row.after', 3)->assertJsonPath('row.by', $admin->name);
    }

    public function test_cash_register_expected_cash_is_calculated_on_the_server(): void
    {
        $admin = $this->cashier(['pos.view', 'cash_register.view', 'cash_register.manage']);
        $session = $this->actingAs($admin)->postJson('/data/cashSessions', ['opening' => 50])->assertCreated()->json('row');
        $this->actingAs($admin)->postJson('/data/cashSessions', ['opening' => 10])->assertJsonValidationErrors('opening'); // already open

        $this->sell($admin)->assertCreated(); // 9.90 cash
        $this->sell($admin, ['payment' => 'card'])->assertCreated(); // not cash

        $this->actingAs($admin)->putJson("/data/cashSessions/{$session['id']}", ['counted' => 59, 'expected' => 1000])
            ->assertOk()->assertJsonPath('row.expected', 59.9)->assertJsonPath('row.difference', -0.9);
    }

    public function test_generic_crud_checks_permissions_and_validation(): void
    {
        Storage::fake('public');
        $viewer = $this->cashier(['products.view']);
        $editor = $this->cashier(['products.view', 'products.create', 'products.edit', 'products.delete']);
        $png = 'data:image/png;base64,'.base64_encode(base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII='));
        $product = ['name' => 'Tea', 'sku' => 'T1', 'price' => 3, 'stock' => 4, 'cat' => null, 'image' => $png];

        $this->actingAs($viewer)->getJson('/data/products')->assertOk()->assertJsonCount(2);
        $this->actingAs($viewer)->postJson('/data/products', $product)->assertForbidden();
        $this->actingAs($editor)->postJson('/data/products', array_merge($product, ['sku' => 'M1']))->assertJsonValidationErrors('sku');

        $row = $this->actingAs($editor)->postJson('/data/products', $product)->assertCreated()->json('row');
        $this->assertStringStartsWith('/storage/products/uploads/', $row['image']);
        Storage::disk('public')->assertExists(str_replace('/storage/', '', $row['image']));

        $this->actingAs($editor)->putJson("/data/products/{$row['id']}", ['price' => 3.5])->assertOk()->assertJsonPath('row.price', 3.5)->assertJsonPath('row.name', 'Tea');
        $this->actingAs($editor)->deleteJson("/data/products/{$row['id']}")->assertOk();
        Storage::disk('public')->assertMissing(str_replace('/storage/', '', $row['image']));

        // Sales are only changed through the checked correction action: a total from the browser is never accepted.
        $this->actingAs(User::factory()->superAdmin()->create())->putJson('/data/orders/1', ['total' => 0])->assertJsonValidationErrors(['items', 'reason']);
        $this->app['auth']->forgetGuards();
        $this->getJson('/data/products')->assertUnauthorized();
    }

    public function test_settings_are_shared_and_only_super_admin_can_change_them(): void
    {
        $owner = User::factory()->superAdmin()->create();
        $this->actingAs($this->cashier())->putJson('/data/settings', ['taxRate' => 0])->assertForbidden();
        $this->actingAs($owner)->putJson('/data/settings', ['taxRate' => 150])->assertJsonValidationErrors('taxRate');
        $this->actingAs($owner)->putJson('/data/settings', ['taxRate' => 5, 'storeName' => 'Corner Shop', 'unknown' => 'x'])
            ->assertOk()->assertJsonPath('taxRate', 5)->assertJsonPath('storeName', 'Corner Shop')->assertJsonMissingPath('unknown');

        $this->actingAs($this->cashier())->get('/pos')->assertInertia(fn ($page) => $page->where('settings.storeName', 'Corner Shop'));
        $this->sell($this->cashier(), ['items' => [['productId' => $this->milk->id, 'qty' => 1]]])->assertJsonPath('row.tax', 0.1); // 5% now
    }

    public function test_browser_data_import_runs_once_and_remaps_ids(): void
    {
        Product::query()->delete();
        Category::query()->delete();
        $owner = User::factory()->superAdmin()->create();
        $payload = ['collections' => [
            'categories' => [['id' => 'grocery', 'name' => 'Grocery', 'subs' => ['Dairy']]],
            'products' => [['id' => 7, 'name' => 'Cola', 'sku' => 'C1', 'cat' => 'grocery', 'price' => 1, 'cost' => 0.5, 'stock' => 9]],
            'orders' => [['id' => 99, 'invoiceNo' => '000042', 'ref' => '1234', 'items' => [['productId' => 7, 'name' => 'Cola', 'price' => 1, 'qty' => 2]],
                'subtotal' => 2, 'total' => 2, 'payment' => 'cash', 'createdAt' => '2026-12-10T10:00:00.000Z']],
            'returns' => [['orderId' => 99, 'items' => [['productId' => 7, 'qty' => 1, 'price' => 1]], 'amount' => 1, 'payment' => 'cash']],
        ], 'settings' => ['storeName' => 'Imported Shop', 'evil' => 'x']];

        $this->actingAs($this->cashier())->postJson('/data/import', $payload)->assertForbidden();
        $this->actingAs($owner)->postJson('/data/import', $payload)->assertOk()->assertJsonPath('imported.products', 1)->assertJsonPath('imported.returns', 1);

        $cola = Product::sole();
        $this->assertSame(Category::where('name', 'Grocery')->value('id'), $cola->category_id);
        $this->assertSame($cola->id, Sale::sole()->items()->value('product_id'));
        $this->assertSame('Imported Shop', Setting::of('storeName'));
        $this->assertNull(Setting::of('evil'));

        $this->actingAs($owner)->postJson('/data/import', $payload)->assertJsonValidationErrors('import'); // only once
    }

    public function test_batch_returns_several_lists_and_null_for_lists_the_user_may_not_read(): void
    {
        $res = $this->actingAs($this->cashier(['pos.view']))->getJson('/data/batch?keys=products,categories,customers,nope')->assertOk();

        $this->assertCount(2, $res->json('products'));
        $this->assertCount(1, $res->json('categories'));
        $this->assertNull($res->json('customers')); // needs customers.view
        $this->assertNull($res->json('nope'));
    }
}
