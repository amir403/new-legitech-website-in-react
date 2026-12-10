<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** Optional search-engine title and description for pages that have their own URL (services, insights). */
return new class extends Migration
{
    public function up(): void
    {
        foreach (['services', 'insights'] as $table) {
            Schema::table($table, function (Blueprint $table) {
                $table->string('seo_title', 70)->nullable();
                $table->string('seo_description', 170)->nullable();
            });
        }
    }

    public function down(): void
    {
        foreach (['services', 'insights'] as $table) {
            Schema::table($table, fn (Blueprint $table) => $table->dropColumn(['seo_title', 'seo_description']));
        }
    }
};
