<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Who corrected or voided a sale, and why (the activity log keeps the full history).
        Schema::table('sales', function (Blueprint $t) {
            $t->timestamp('edited_at')->nullable()->after('returned');
            $t->string('edited_by', 120)->nullable()->after('edited_at');
            $t->timestamp('voided_at')->nullable()->after('edited_by');
            $t->string('voided_by', 120)->nullable()->after('voided_at');
            $t->string('void_reason', 500)->nullable()->after('voided_by');
        });

        // Job role picked on the Admins page (manager, cashier, ...): a starting set of permissions.
        Schema::table('users', function (Blueprint $t) {
            $t->string('staff_role', 30)->nullable()->after('role');
        });

        // Modules the Super Admin builds on the Modules page: a name plus a list of fields.
        Schema::create('custom_modules', function (Blueprint $t) {
            $t->id();
            $t->string('slug', 60)->unique(); // fixed at creation: URL /m/{slug} and permission key custom_{slug}
            $t->string('name', 80);
            $t->string('group', 60)->default('Custom modules');
            $t->string('description', 255)->nullable();
            $t->json('fields');
            $t->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $t->timestamps();
        });

        Schema::create('custom_records', function (Blueprint $t) {
            $t->id();
            $t->foreignId('custom_module_id')->constrained()->cascadeOnDelete();
            $t->json('data');
            $t->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $t->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('custom_records');
        Schema::dropIfExists('custom_modules');
        Schema::table('users', function (Blueprint $t) {
            $t->dropColumn('staff_role');
        });
        Schema::table('sales', function (Blueprint $t) {
            $t->dropColumn(['edited_at', 'edited_by', 'voided_at', 'voided_by', 'void_reason']);
        });
    }
};
