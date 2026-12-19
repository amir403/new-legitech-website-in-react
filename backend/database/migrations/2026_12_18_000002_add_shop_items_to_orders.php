<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** Shop products in orders: a product line has a quantity, and the customer picks how the final files reach them. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('order_items', function (Blueprint $table) {
            // package | bundle | addon | product. A string, so a new kind needs no enum change.
            $table->string('item_type', 20)->change();
            // amount is the line total (unit price × quantity).
            $table->unsignedTinyInteger('quantity')->default(1)->after('item_id');
        });
        Schema::table('orders', function (Blueprint $table) {
            // email | link; only set for shop orders.
            $table->string('delivery_method', 10)->nullable()->after('notes');
        });
    }

    public function down(): void
    {
        Schema::table('orders', fn (Blueprint $table) => $table->dropColumn('delivery_method'));
        Schema::table('order_items', fn (Blueprint $table) => $table->dropColumn('quantity'));
    }
};
