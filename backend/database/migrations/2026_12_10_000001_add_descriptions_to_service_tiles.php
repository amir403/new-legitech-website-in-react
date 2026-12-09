<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Service features/deliverables change from plain titles to {heading, body}. Existing rows keep their titles; bodies are
 * filled from the seed copy when the title still matches, otherwise left empty for the admin to write.
 */
return new class extends Migration
{
    public function up(): void
    {
        $seed = collect(json_decode(file_get_contents(database_path('seeders/content.json')), true)['services'])->keyBy('slug');

        DB::table('services')->orderBy('id')->each(function ($row) use ($seed) {
            $update = [];
            foreach (['features', 'deliverables'] as $field) {
                $bodies = collect($seed[$row->slug][$field] ?? [])->pluck('body', 'heading');
                $update[$field] = json_encode(collect(json_decode($row->$field, true) ?? [])
                    ->map(fn ($item) => is_string($item) ? ['heading' => $item, 'body' => $bodies[$item] ?? ''] : $item)
                    ->all());
            }
            DB::table('services')->where('id', $row->id)->update($update);
        });
    }

    public function down(): void
    {
        DB::table('services')->orderBy('id')->each(fn ($row) => DB::table('services')->where('id', $row->id)->update(collect(['features', 'deliverables'])
            ->mapWithKeys(fn ($f) => [$f => json_encode(collect(json_decode($row->$f, true) ?? [])->map(fn ($i) => is_array($i) ? $i['heading'] : $i)->all())])
            ->all()));
    }
};
