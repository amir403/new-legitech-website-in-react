<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\DB;

/**
 * An uploaded image. Content stores the public URL ("/storage/media/…webp"), so USES lists
 * every column that may hold one; a file still in use there cannot be deleted.
 */
#[Fillable(['path', 'thumb_path', 'original_name', 'size', 'width', 'height', 'alt', 'user_id'])]
class Media extends Model
{
    public const USES = [
        ['team_members', 'photo_url', 'name', 'Team'],
        ['insights', 'cover_image', 'title', 'Insights'],
        ['products', 'image', 'name', 'Shop'],
    ];

    protected $appends = ['url', 'thumb_url'];

    // Root-relative, so the same URL works through the Vite proxy in development and on the live site.
    public function getUrlAttribute(): string
    {
        return '/storage/'.$this->path;
    }

    public function getThumbUrlAttribute(): string
    {
        return '/storage/'.$this->thumb_path;
    }

    /** @return list<string> where this image is used, e.g. "Team: Sam Taylor" */
    public function usages(): array
    {
        $urls = [$this->url, $this->thumb_url];
        $found = [];
        foreach (self::USES as [$table, $column, $label, $area]) {
            foreach (DB::table($table)->whereIn($column, $urls)->pluck($label) as $name) {
                $found[] = "{$area}: {$name}";
            }
        }

        return $found;
    }
}
