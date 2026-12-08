<?php

namespace Tests\Feature;

use App\Models\Sale;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class SaleTest extends TestCase
{
    use RefreshDatabase;

    private function payload(array $overrides = []): array
    {
        return array_merge([
            'reference' => '4821',
            'customer_name' => 'Walk-in',
            'payment_method' => 'cash',
            'currency' => 'PKR',
            'discount_percent' => 10,
            'tax_rate' => 8,
            'tax_inclusive' => false,
            'service_rate' => 0,
            'round_totals' => false,
            'items' => [
                ['product_id' => 1, 'name' => 'Fresh milk', 'sku' => 'SKU-0001', 'unit_price' => 1.2, 'quantity' => 2],
                ['product_id' => 5, 'name' => 'Brown bread', 'sku' => 'SKU-0005', 'unit_price' => 1.5, 'quantity' => 1],
            ],
        ], $overrides);
    }

    public function test_guests_cannot_save_sales(): void
    {
        $this->post('/sales', $this->payload())->assertRedirect('/login');
        $this->assertDatabaseCount('sales', 0);
    }

    public function test_sale_is_saved_with_totals_calculated_on_the_server(): void
    {
        $user = User::factory()->create();

        // A tampered total from the browser must be ignored.
        $this->actingAs($user)->post('/sales', $this->payload(['total' => 0.01]))->assertSessionHasNoErrors();

        $sale = Sale::with('items')->sole();
        $this->assertSame($user->id, $sale->user_id);
        $this->assertEquals(3.90, (float) $sale->subtotal);   // 2×1.20 + 1.50
        $this->assertEquals(0.39, (float) $sale->discount);   // 10%
        $this->assertEquals(0.28, (float) $sale->tax);        // 8% of 3.51
        $this->assertEquals(3.79, (float) $sale->total);
        $this->assertSame(3, $sale->items_count);
        $this->assertCount(2, $sale->items);
        $this->assertEquals(2.40, (float) $sale->items->firstWhere('sku', 'SKU-0001')->line_total);
    }

    public function test_invalid_sales_are_rejected(): void
    {
        $user = User::factory()->create();

        $this->actingAs($user)->post('/sales', $this->payload(['items' => [], 'payment_method' => 'bitcoin']))
            ->assertSessionHasErrors(['items', 'payment_method']);

        $this->actingAs($user)->post('/sales', $this->payload(['items' => [['name' => 'X', 'unit_price' => -5, 'quantity' => 0]]]))
            ->assertSessionHasErrors(['items.0.unit_price', 'items.0.quantity']);

        $this->assertDatabaseCount('sales', 0);
    }

    public function test_the_same_order_cannot_be_saved_twice(): void
    {
        $user = User::factory()->create();
        $this->actingAs($user)->post('/sales', $this->payload());
        $this->actingAs($user)->post('/sales', $this->payload())->assertSessionHasErrors('reference');

        $this->assertDatabaseCount('sales', 1);
    }

    public function test_inclusive_tax_and_rounding(): void
    {
        $totals = \App\Http\Controllers\SaleController::totals(10.0, 0, 0, 8, true, true);

        $this->assertEquals(0.74, $totals['tax']);   // 10 × 8/108
        $this->assertEquals(10.0, $totals['total']); // tax already inside the price
    }
}
