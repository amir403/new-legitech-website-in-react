<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** The team can show a file to the customer before the order is delivered, for example a draft. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('order_files', fn (Blueprint $table) => $table->boolean('shared')->default(false)->after('kind'));
    }

    public function down(): void
    {
        Schema::table('order_files', fn (Blueprint $table) => $table->dropColumn('shared'));
    }
};
