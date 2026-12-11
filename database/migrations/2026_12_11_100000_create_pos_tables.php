<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Every POS module that used to live in browser storage. Money is stored in the base
 * currency (USD) with 6 decimals, because prices are typed in the shop currency and
 * converted; stock allows 3 decimals (kg, litre).
 */
return new class extends Migration
{
    public function up(): void
    {
        $money = fn (Blueprint $t, string $col) => $t->decimal($col, 16, 6);

        Schema::create('settings', function (Blueprint $t) {
            $t->string('key', 60)->primary();
            $t->json('value')->nullable();
            $t->timestamps();
        });

        Schema::create('categories', function (Blueprint $t) {
            $t->id();
            $t->string('name', 120);
            $t->json('subs')->nullable();
            $t->timestamps();
        });
        foreach (['brands', 'variations'] as $name) {
            Schema::create($name, function (Blueprint $t) use ($name) {
                $t->id();
                $t->string('name', 120);
                if ($name === 'variations') {
                    $t->string('values', 500)->nullable();
                }
                $t->timestamps();
            });
        }
        Schema::create('units', function (Blueprint $t) {
            $t->id();
            $t->string('name', 60);
            $t->string('short', 20);
            $t->timestamps();
        });

        Schema::create('products', function (Blueprint $t) use ($money) {
            $t->id();
            $t->string('name', 160);
            $t->string('description', 500)->nullable();
            $t->string('sku', 60)->unique();
            $t->string('barcode', 60)->nullable()->unique();
            $t->foreignId('category_id')->nullable()->constrained()->nullOnDelete();
            $t->string('sub', 120)->nullable();
            $t->string('brand', 120)->nullable();
            $t->string('unit', 20)->nullable();
            $money($t, 'price');
            $money($t, 'cost')->default(0);
            $t->decimal('stock', 14, 3)->default(0);
            $t->decimal('alert_qty', 14, 3)->nullable();
            $t->string('image', 500)->nullable();
            $t->timestamps();
            $t->index('name');
        });

        foreach (['customers', 'suppliers'] as $name) {
            Schema::create($name, function (Blueprint $t) {
                $t->id();
                $t->string('name', 120)->index();
                $t->string('phone', 40)->nullable();
                $t->string('email', 160)->nullable();
                $t->string('address', 255)->nullable();
                $t->timestamps();
            });
        }
        Schema::create('stores', function (Blueprint $t) {
            $t->id();
            $t->string('name', 120);
            $t->string('address', 255)->nullable();
            $t->string('phone', 40)->nullable();
            $t->timestamps();
        });

        Schema::create('expense_categories', function (Blueprint $t) {
            $t->id();
            $t->string('name', 120);
            $t->string('type', 20); // staff | shop | assets
            $t->timestamps();
        });
        Schema::create('expenses', function (Blueprint $t) use ($money) {
            $t->id();
            $t->date('date')->index();
            $money($t, 'amount');
            $t->foreignId('expense_category_id')->nullable()->constrained()->nullOnDelete();
            $t->string('method', 10)->default('cash'); // cash | bank
            $t->string('description', 1000)->nullable();
            $t->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $t->timestamps();
        });

        Schema::create('purchases', function (Blueprint $t) use ($money) {
            $t->id();
            $t->foreignId('supplier_id')->nullable()->constrained()->nullOnDelete();
            $t->date('date')->index();
            $t->string('ref', 60)->nullable();
            $t->boolean('paid')->default(true);
            $money($t, 'total');
            $t->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $t->timestamps();
        });
        Schema::create('purchase_items', function (Blueprint $t) use ($money) {
            $t->id();
            $t->foreignId('purchase_id')->constrained()->cascadeOnDelete();
            $t->unsignedBigInteger('product_id')->nullable()->index();
            $t->string('name', 160);
            $t->decimal('qty', 14, 3);
            $money($t, 'cost');
            $t->timestamps();
        });

        Schema::create('stock_adjustments', function (Blueprint $t) {
            $t->id();
            $t->unsignedBigInteger('product_id')->nullable()->index();
            $t->string('name', 160);
            $t->decimal('delta', 14, 3);
            $t->decimal('after', 14, 3);
            $t->string('reason', 60);
            $t->string('note', 500)->nullable();
            $t->string('by', 120)->nullable();
            $t->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $t->timestamps();
        });
        Schema::create('stock_transfers', function (Blueprint $t) {
            $t->id();
            $t->unsignedBigInteger('product_id')->nullable()->index();
            $t->string('name', 160);
            $t->decimal('qty', 14, 3);
            $t->string('from', 120);
            $t->string('to', 120);
            $t->string('note', 500)->nullable();
            $t->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $t->timestamps();
        });

        // Sales: the existing table becomes the full POS order.
        Schema::table('sales', function (Blueprint $t) {
            $t->string('invoice_no', 20)->nullable()->unique()->after('id');
            // One id per checkout from the browser, so a retried request can't save the sale twice.
            $t->string('client_uid', 40)->nullable()->unique()->after('invoice_no');
            // The 4-digit order ref shown on screen repeats over time, so it is no longer unique.
            $t->dropUnique(['reference']);
            $t->foreignId('customer_id')->nullable()->after('user_id')->constrained()->nullOnDelete();
            $t->string('cashier', 120)->nullable()->after('customer_name');
            $t->string('terminal', 40)->nullable()->after('cashier');
            $t->string('status', 20)->default('completed')->after('terminal')->index();
            $t->json('returned')->nullable()->after('status'); // productId => qty returned
        });
        Schema::table('sale_items', function (Blueprint $t) {
            $t->decimal('unit_price', 16, 6)->change();
            $t->decimal('cost', 16, 6)->default(0)->after('unit_price');
            $t->decimal('quantity', 14, 3)->change();
        });
        Schema::create('sale_returns', function (Blueprint $t) use ($money) {
            $t->id();
            $t->foreignId('sale_id')->constrained()->cascadeOnDelete();
            $t->string('invoice_no', 20)->nullable();
            $t->json('items');
            $money($t, 'amount');
            $t->string('reason', 500)->nullable();
            $t->string('payment', 20);
            $t->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $t->timestamps();
        });
        Schema::create('held_orders', function (Blueprint $t) {
            $t->id();
            $t->string('ref', 32)->unique();
            $t->json('items');
            $t->decimal('discount', 5, 2)->default(0);
            $t->string('customer', 120)->nullable();
            $t->string('payment', 20)->nullable();
            $t->decimal('total', 16, 6)->default(0);
            $t->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $t->timestamps();
        });

        Schema::create('cash_sessions', function (Blueprint $t) use ($money) {
            $t->id();
            $t->timestamp('opened_at');
            $t->string('opened_by', 120);
            $money($t, 'opening');
            $t->timestamp('closed_at')->nullable();
            $t->string('closed_by', 120)->nullable();
            $t->decimal('counted', 16, 6)->nullable();
            $t->decimal('expected', 16, 6)->nullable();
            $t->decimal('difference', 16, 6)->nullable();
            $t->string('note', 500)->nullable();
            $t->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $t->timestamps();
        });

        Schema::create('employees', function (Blueprint $t) {
            $t->id();
            $t->string('name', 120);
            $t->string('position', 120)->nullable();
            $t->timestamps();
        });
        Schema::create('attendance_records', function (Blueprint $t) {
            $t->id();
            $t->foreignId('employee_id')->constrained()->cascadeOnDelete();
            $t->date('date')->index();
            $t->timestamp('in');
            $t->timestamp('out')->nullable();
            $t->timestamps();
        });

        Schema::create('approvals', function (Blueprint $t) {
            $t->id();
            $t->string('type', 30);
            $t->string('title', 160);
            $t->string('details', 2000)->nullable();
            $t->string('requested_by', 120)->nullable();
            $t->string('status', 20)->default('pending')->index();
            $t->string('note', 1000)->nullable();
            $t->timestamp('decided_at')->nullable();
            $t->string('decided_by', 120)->nullable();
            $t->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $t->timestamps();
        });

        Schema::create('activity_logs', function (Blueprint $t) {
            $t->id();
            $t->string('text', 500);
            $t->string('kind', 20)->default('info')->index();
            $t->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $t->timestamps();
            $t->index('created_at');
        });

        Schema::table('users', function (Blueprint $t) {
            $t->timestamp('notifications_read_at')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('users', fn (Blueprint $t) => $t->dropColumn('notifications_read_at'));
        foreach (['activity_logs', 'approvals', 'attendance_records', 'employees', 'cash_sessions', 'held_orders', 'sale_returns'] as $table) {
            Schema::dropIfExists($table);
        }
        Schema::table('sale_items', function (Blueprint $t) {
            $t->dropColumn('cost');
            $t->decimal('unit_price', 12, 2)->change();
            $t->unsignedInteger('quantity')->change();
        });
        Schema::table('sales', function (Blueprint $t) {
            $t->dropConstrainedForeignId('customer_id');
            $t->dropUnique(['invoice_no']);
            $t->dropIndex(['status']);
            $t->dropUnique(['client_uid']);
            $t->dropColumn(['invoice_no', 'client_uid', 'cashier', 'terminal', 'status', 'returned']);
            $t->unique('reference');
        });
        foreach (['stock_transfers', 'stock_adjustments', 'purchase_items', 'purchases', 'expenses', 'expense_categories', 'stores',
            'suppliers', 'customers', 'products', 'units', 'variations', 'brands', 'categories', 'settings'] as $table) {
            Schema::dropIfExists($table);
        }
    }
};
