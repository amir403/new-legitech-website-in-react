<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;

/**
 * The customer's order page: a private link (access_key), the project stage and due date,
 * what each item included at the time of purchase, and updates written for the customer.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('orders', function (Blueprint $table) {
            $table->string('access_key', 64)->nullable()->unique();
            $table->string('stage', 20)->default('received');
            $table->date('due_date')->nullable();
        });
        foreach (DB::table('orders')->whereNull('access_key')->pluck('id') as $id) {
            DB::table('orders')->where('id', $id)->update(['access_key' => Str::random(40)]);
        }

        Schema::table('order_items', fn (Blueprint $table) => $table->json('details')->nullable());

        Schema::create('order_updates', function (Blueprint $table) {
            $table->id();
            $table->foreignId('order_id')->constrained()->cascadeOnDelete();
            $table->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $table->string('stage', 20)->nullable();
            $table->text('body')->nullable();
            $table->timestamp('created_at')->useCurrent();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('order_updates');
        Schema::table('order_items', fn (Blueprint $table) => $table->dropColumn('details'));
        Schema::table('orders', fn (Blueprint $table) => $table->dropColumn(['access_key', 'stage', 'due_date']));
    }
};
