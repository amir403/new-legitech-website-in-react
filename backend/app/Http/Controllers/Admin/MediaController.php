<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\Media;
use GdImage;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

/**
 * The admin media library. Uploads are decoded and re-encoded as WebP with GD, which also drops
 * metadata such as camera GPS. SVG is not accepted: it can carry scripts.
 */
class MediaController extends Controller
{
    private const LARGE = 1600;

    private const THUMB = 600;

    public function index(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'q' => ['nullable', 'string', 'max:100'],
            'per_page' => ['sometimes', 'integer', Rule::in([12, 24, 48])],
        ]);

        return response()->json(Media::query()
            ->when($filters['q'] ?? null, fn ($q, $term) => $q->where(fn ($q) => $q->where('original_name', 'like', "%{$term}%")->orWhere('alt', 'like', "%{$term}%")))
            ->latest('id')->paginate((int) ($filters['per_page'] ?? 24)));
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'file' => ['required', 'file', 'mimes:jpg,jpeg,png,webp', 'mimetypes:image/jpeg,image/png,image/webp', 'max:5120', 'dimensions:max_width=8000,max_height=8000'],
            'alt' => ['nullable', 'string', 'max:255'],
        ]);

        $bytes = (string) file_get_contents($data['file']->getRealPath());
        $source = @imagecreatefromstring($bytes);
        if (! $source instanceof GdImage) {
            throw ValidationException::withMessages(['file' => 'This image could not be read. Try saving it again as JPG or PNG.']);
        }
        $source = self::upright($source, self::jpegOrientation($bytes));

        $name = 'media/'.now()->format('Y/m').'/'.Str::lower(Str::ulid());
        [$path, $width, $height, $size] = $this->saveWebp($source, $name.'.webp', self::LARGE);
        [$thumb] = $this->saveWebp($source, $name.'-thumb.webp', self::THUMB);
        imagedestroy($source);

        $media = Media::create([
            'path' => $path, 'thumb_path' => $thumb, 'original_name' => Str::limit($data['file']->getClientOriginalName(), 250, ''),
            'size' => $size, 'width' => $width, 'height' => $height, 'alt' => $data['alt'] ?? null, 'user_id' => $request->user()->id,
        ]);

        return response()->json(['data' => $media], 201);
    }

    public function update(Request $request, Media $media): JsonResponse
    {
        $media->update($request->validate(['alt' => ['nullable', 'string', 'max:255']]));

        return response()->json(['data' => $media]);
    }

    public function destroy(Media $media): JsonResponse
    {
        if ($used = $media->usages()) {
            return response()->json(['message' => 'This image is still used ('.implode(', ', $used).'). Replace it there first.'], 409);
        }
        Storage::disk('public')->delete([$media->path, $media->thumb_path]);
        $media->delete();

        return response()->json(null, 204);
    }

    /**
     * The EXIF Orientation tag (1–8) of a JPEG, or 1. Phones save portrait photos sideways and set this tag;
     * GD ignores it. Read by hand because the exif extension is not always installed. @unpack: a cut-off block reads as 0, not as an error.
     */
    public static function jpegOrientation(string $bytes): int
    {
        if (! str_starts_with($bytes, "\xFF\xD8")) {
            return 1;
        }
        $offset = 2;
        while ($offset + 4 <= strlen($bytes) && $bytes[$offset] === "\xFF") {
            $marker = ord($bytes[$offset + 1]);
            $length = unpack('n', substr($bytes, $offset + 2, 2))[1];
            if ($marker === 0xE1 && substr($bytes, $offset + 4, 6) === "Exif\0\0") {
                $tiff = $offset + 10;
                $little = substr($bytes, $tiff, 2) === 'II';
                $short = fn (int $at) => @unpack($little ? 'v' : 'n', substr($bytes, $at, 2))[1] ?? 0;
                $long = fn (int $at) => @unpack($little ? 'V' : 'N', substr($bytes, $at, 4))[1] ?? 0;
                $ifd = $tiff + $long($tiff + 4);
                for ($i = 0, $count = $short($ifd); $i < $count; $i++) {
                    $entry = $ifd + 2 + $i * 12;
                    if ($short($entry) === 0x0112) {
                        $value = $short($entry + 8);

                        return $value >= 1 && $value <= 8 ? $value : 1;
                    }
                }

                return 1;
            }
            if ($marker === 0xDA) {
                break; // Image data starts; no EXIF block before it.
            }
            $offset += 2 + $length;
        }

        return 1;
    }

    /** Rotates/flips so the image looks the way the camera's Orientation tag says it should. */
    public static function upright(GdImage $image, int $orientation): GdImage
    {
        if (in_array($orientation, [2, 4, 5, 7], true)) {
            imageflip($image, IMG_FLIP_HORIZONTAL);
        }
        $angle = match ($orientation) {
            3, 4 => 180,
            5, 6 => -90,
            7, 8 => 90,
            default => 0,
        };

        return $angle ? imagerotate($image, $angle, 0) : $image;
    }

    /** Scales down (never up) to $max wide and writes WebP. Returns [path, width, height, bytes]. */
    private function saveWebp(GdImage $source, string $path, int $max): array
    {
        $width = imagesx($source);
        $height = imagesy($source);
        $scale = min(1, $max / $width);
        $w = max(1, (int) round($width * $scale));
        $h = max(1, (int) round($height * $scale));

        $image = imagecreatetruecolor($w, $h);
        // Keep transparency from PNG and WebP sources.
        imagealphablending($image, false);
        imagesavealpha($image, true);
        imagefill($image, 0, 0, imagecolorallocatealpha($image, 0, 0, 0, 127));
        imagecopyresampled($image, $source, 0, 0, 0, 0, $w, $h, $width, $height);

        ob_start();
        imagewebp($image, null, 82);
        $bytes = (string) ob_get_clean();
        imagedestroy($image);
        Storage::disk('public')->put($path, $bytes);

        return [$path, $w, $h, strlen($bytes)];
    }
}
