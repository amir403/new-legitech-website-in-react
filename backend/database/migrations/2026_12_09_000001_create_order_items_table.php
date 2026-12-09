<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/** One order can now hold several items (the cart). orders.item_name stays as a readable summary; amount is the total. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('order_items', function (Blueprint $table) {
            $table->id();
            $table->foreignId('order_id')->constrained()->cascadeOnDelete();
            // Copied at purchase time so later price or name edits don't rewrite history.
            $table->enum('item_type', ['package', 'bundle', 'addon']);
            $table->unsignedBigInteger('item_id');
            $table->string('name');
            $table->decimal('amount', 10, 2);
        });

        DB::table('orders')->orderBy('id')->each(fn ($o) => DB::table('order_items')->insert([
            'order_id' => $o->id, 'item_type' => $o->item_type, 'item_id' => $o->item_id, 'name' => $o->item_name, 'amount' => $o->amount,
        ]));

        Schema::table('orders', fn (Blueprint $table) => $table->dropColumn(['item_type', 'item_id']));
    }

    public function down(): void
    {
        Schema::table('orders', function (Blueprint $table) {
            $table->enum('item_type', ['package', 'bundle', 'addon'])->default('package')->after('reference');
            $table->unsignedBigInteger('item_id')->default(0)->after('item_type');
        });
        DB::table('order_items')->orderBy('id')->each(fn ($i) => DB::table('orders')->where('id', $i->order_id)->update(['item_type' => $i->item_type, 'item_id' => $i->item_id]));
        Schema::dropIfExists('order_items');
    }
};
