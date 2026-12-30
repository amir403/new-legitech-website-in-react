<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** Customer accounts (never the admin `users` table) and cancellation requests on orders. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('customers', function (Blueprint $table) {
            $table->id();
            $table->string('email')->unique(); // lower case, ASCII
            $table->string('name');
            $table->string('company')->nullable();
            $table->timestamps();
        });
        Schema::table('orders', function (Blueprint $table) {
            $table->timestamp('cancel_requested_at')->nullable()->after('delivered_at');
            $table->text('cancel_reason')->nullable()->after('cancel_requested_at');
            // Set when the team has dealt with the request.
            $table->timestamp('cancel_closed_at')->nullable()->after('cancel_reason');
        });
    }

    public function down(): void
    {
        Schema::table('orders', fn (Blueprint $table) => $table->dropColumn(['cancel_requested_at', 'cancel_reason', 'cancel_closed_at']));
        Schema::dropIfExists('customers');
    }
};
