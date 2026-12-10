<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** Admin media library (phase B), plus an optional cover image on insights. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('media', function (Blueprint $table) {
            $table->id();
            // Re-encoded WebP files on the public disk: up to 1600px wide, and a 600px thumbnail.
            $table->string('path');
            $table->string('thumb_path');
            $table->string('original_name');
            $table->unsignedInteger('size');
            $table->unsignedSmallInteger('width');
            $table->unsignedSmallInteger('height');
            $table->string('alt', 255)->nullable();
            $table->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $table->timestamps();
        });

        Schema::table('insights', fn (Blueprint $table) => $table->string('cover_image', 500)->nullable()->after('teaser_art'));
    }

    public function down(): void
    {
        Schema::table('insights', fn (Blueprint $table) => $table->dropColumn('cover_image'));
        Schema::dropIfExists('media');
    }
};
