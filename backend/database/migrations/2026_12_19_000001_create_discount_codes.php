<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** Discount codes typed at checkout, and the discount each order got. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('discount_codes', function (Blueprint $table) {
            $table->id();
            $table->string('code', 40)->unique(); // stored upper-case
            $table->string('type', 10); // percent | fixed
            $table->decimal('value', 10, 2);
            $table->string('applies_to', 10)->default('all'); // all | shop | packages
            $table->decimal('min_order', 10, 2)->nullable();
            $table->timestamp('starts_at')->nullable();
            $table->timestamp('ends_at')->nullable();
            $table->unsignedInteger('max_uses')->default(0); // 0 = no limit
            $table->unsignedInteger('used_count')->default(0); // paid orders only
            $table->boolean('is_active')->default(false);
            $table->timestamps();
        });

        Schema::table('orders', function (Blueprint $table) {
            $table->string('discount_code', 40)->nullable()->after('amount');
            $table->decimal('discount_amount', 10, 2)->default(0)->after('discount_code');
        });
    }

    public function down(): void
    {
        Schema::table('orders', fn (Blueprint $table) => $table->dropColumn(['discount_code', 'discount_amount']));
        Schema::dropIfExists('discount_codes');
    }
};
