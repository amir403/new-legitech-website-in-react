<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** Who changed what in the admin. Stores field names only, never the values (they may hold personal data or passwords). */
#[Fillable(['user_id', 'action', 'area', 'subject', 'fields'])]
class ActivityLog extends Model
{
    protected $table = 'activity_log';

    public const UPDATED_AT = null;

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public static function record(?int $userId, string $action, string $area, ?string $subject = null, array $fields = []): void
    {
        static::create([
            'user_id' => $userId, 'action' => $action, 'area' => $area, 'subject' => $subject,
            'fields' => $fields ? substr(implode(', ', $fields), 0, 500) : null,
        ]);
    }
}
