<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('roles', function (Blueprint $table) {
            $table->id();
            $table->string('name')->unique();
            $table->json('permissions');
            $table->timestamps();
        });

        // Before roles, all existing accounts had administrator access.
        Schema::table('users', fn (Blueprint $table) => $table->unsignedBigInteger('role_id')->nullable()->index());
        DB::table('users')->update(['role_id' => 0]);
    }

    public function down(): void
    {
        Schema::table('users', fn (Blueprint $table) => $table->dropColumn('role_id'));
        Schema::dropIfExists('roles');
    }
};
