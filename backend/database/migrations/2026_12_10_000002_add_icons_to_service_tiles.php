<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/** Service tiles gain an optional `icon` (a name from frontend/src/lib/tile-icons.ts), filled from the seed copy by heading. */
return new class extends Migration
{
    public function up(): void
    {
        $seed = collect(json_decode(file_get_contents(database_path('seeders/content.json')), true)['services'])->keyBy('slug');

        DB::table('services')->orderBy('id')->each(function ($row) use ($seed) {
            $update = [];
            foreach (['features', 'deliverables'] as $field) {
                $icons = collect($seed[$row->slug][$field] ?? [])->pluck('icon', 'heading');
                $update[$field] = json_encode(collect(json_decode($row->$field, true) ?? [])
                    ->map(fn ($tile) => ['icon' => $tile['icon'] ?? $icons[$tile['heading']] ?? null, ...$tile])
                    ->all());
            }
            DB::table('services')->where('id', $row->id)->update($update);
        });
    }

    public function down(): void
    {
        DB::table('services')->orderBy('id')->each(fn ($row) => DB::table('services')->where('id', $row->id)->update(collect(['features', 'deliverables'])
            ->mapWithKeys(fn ($f) => [$f => json_encode(collect(json_decode($row->$f, true) ?? [])->map(fn ($t) => collect($t)->except('icon')->all())->all())])
            ->all()));
    }
};
