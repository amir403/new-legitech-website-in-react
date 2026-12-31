<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\StreamedResponse;

/** A file on an order, on the private disk (storage/app/private/orders/{id}). Served only through the order key or the admin. */
#[Fillable(['kind', 'shared', 'path', 'original_name', 'note', 'size', 'mime', 'user_id'])]
#[Hidden(['path'])]
class OrderFile extends Model
{
    public const UPDATED_AT = null;

    /** Shown in the page as <img>. SVG is left out on purpose: it can carry script, so it is always downloaded. */
    private const PREVIEW = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

    protected $appends = ['is_image'];

    protected $attributes = ['shared' => false];

    protected $casts = ['shared' => 'boolean'];

    protected static function booted(): void
    {
        static::deleted(fn (OrderFile $file) => Storage::disk('local')->delete($file->path));
    }

    public static function store(Order $order, UploadedFile $upload, string $kind, ?string $note = null, ?int $userId = null): self
    {
        return $order->files()->create([
            'kind' => $kind,
            'path' => $upload->store("orders/{$order->id}", 'local'),
            // Only for display and the download name; never used as a path.
            'original_name' => mb_substr(basename($upload->getClientOriginalName()), 0, 200),
            'note' => $note,
            'size' => $upload->getSize(),
            'mime' => $upload->getMimeType() ?? 'application/octet-stream',
            'user_id' => $userId,
        ]);
    }

    /** The team's files stay private until they show one early or deliver the order. */
    public function visibleToCustomer(Order $order): bool
    {
        return $this->kind === 'brief' || $this->shared || $order->delivered_at !== null;
    }

    public function getIsImageAttribute(): bool
    {
        return in_array($this->mime, self::PREVIEW, true);
    }

    /** Images open in the page unless a download is asked for; everything else downloads. */
    public function respond(bool $download): StreamedResponse
    {
        $headers = ['X-Content-Type-Options' => 'nosniff', 'Content-Security-Policy' => 'sandbox', 'Cache-Control' => 'private, no-store'];

        return $this->is_image && ! $download
            ? Storage::disk('local')->response($this->path, $this->original_name, ['Content-Type' => $this->mime, ...$headers])
            : Storage::disk('local')->download($this->path, $this->original_name, $headers);
    }
}
