<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** What a file is for, in the words of whoever uploaded it. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('order_files', fn (Blueprint $table) => $table->string('note', 500)->nullable()->after('original_name'));
    }

    public function down(): void
    {
        Schema::table('order_files', fn (Blueprint $table) => $table->dropColumn('note'));
    }
};
