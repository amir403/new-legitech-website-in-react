<?php

namespace Tests\Feature;

use App\Http\Controllers\Admin\MediaController;
use App\Models\Media;
use App\Models\Role;
use App\Models\TeamMember;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

/** Admin plan phase B: the media library. */
class MediaTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('public');
    }

    private function admin(): static
    {
        return $this->actingAs(User::factory()->create(['role_id' => 0]));
    }

    public function test_upload_makes_webp_in_two_sizes_without_enlarging(): void
    {
        $this->admin();
        $media = $this->post('/api/admin/media', ['file' => UploadedFile::fake()->image('Team photo.jpg', 2400, 1200), 'alt' => 'Sam at the office'], ['Accept' => 'application/json'])
            ->assertCreated()
            ->assertJsonPath('data.width', 1600)
            ->assertJsonPath('data.height', 800)
            ->assertJsonPath('data.original_name', 'Team photo.jpg')
            ->json('data');

        $this->assertStringStartsWith('/storage/media/', $media['url']);
        $this->assertStringEndsWith('.webp', $media['url']);
        Storage::disk('public')->assertExists([Media::find($media['id'])->path, Media::find($media['id'])->thumb_path]);
        [$thumbWidth] = getimagesizefromstring(Storage::disk('public')->get(Media::find($media['id'])->thumb_path));
        $this->assertSame(600, $thumbWidth);

        $small = $this->post('/api/admin/media', ['file' => UploadedFile::fake()->image('icon.png', 300, 200)], ['Accept' => 'application/json'])->assertCreated();
        $this->assertSame(300, $small->json('data.width'), 'Small images are not enlarged.');
    }

    public function test_only_jpg_png_and_webp_images_up_to_5_mb_are_accepted(): void
    {
        $this->admin();
        $svg = UploadedFile::fake()->createWithContent('logo.svg', '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
        $this->post('/api/admin/media', ['file' => $svg], ['Accept' => 'application/json'])->assertUnprocessable()->assertJsonValidationErrors('file');
        $this->post('/api/admin/media', ['file' => UploadedFile::fake()->create('brief.pdf', 100, 'application/pdf')], ['Accept' => 'application/json'])->assertUnprocessable();
        $this->post('/api/admin/media', ['file' => UploadedFile::fake()->image('huge.jpg', 1000, 1000)->size(6000)], ['Accept' => 'application/json'])->assertUnprocessable();
        $this->assertDatabaseCount('media', 0);
    }

    public function test_media_needs_the_media_module(): void
    {
        $this->getJson('/api/admin/media')->assertUnauthorized();
        $this->actingAs(User::factory()->create(['role_id' => Role::create(['name' => 'Viewer', 'permissions' => ['media' => 'view']])->id]));
        $this->getJson('/api/admin/media')->assertOk();
        $this->post('/api/admin/media', ['file' => UploadedFile::fake()->image('a.jpg')], ['Accept' => 'application/json'])->assertForbidden();
    }

    public function test_an_image_in_use_cannot_be_deleted_and_team_photos_accept_library_urls(): void
    {
        $this->admin();
        $media = $this->post('/api/admin/media', ['file' => UploadedFile::fake()->image('sam.jpg', 800, 800)], ['Accept' => 'application/json'])->json('data');

        $this->postJson('/api/admin/team', [
            'slug' => 'sam', 'name' => 'Sam Taylor', 'role' => 'CTO', 'bio' => null, 'photo_url' => 'javascript:alert(1)', 'linkedin_url' => null, 'sort_order' => 1, 'is_published' => true,
        ])->assertUnprocessable()->assertJsonValidationErrors('photo_url');
        $this->postJson('/api/admin/team', [
            'slug' => 'sam', 'name' => 'Sam Taylor', 'role' => 'CTO', 'bio' => null, 'photo_url' => $media['url'], 'linkedin_url' => null, 'sort_order' => 1, 'is_published' => true,
        ])->assertCreated();

        $this->deleteJson('/api/admin/media/'.$media['id'])->assertStatus(409)->assertJsonFragment(['message' => 'This image is still used (Team: Sam Taylor). Replace it there first.']);

        TeamMember::where('slug', 'sam')->update(['photo_url' => null]);
        $path = Media::find($media['id'])->path;
        $this->deleteJson('/api/admin/media/'.$media['id'])->assertNoContent();
        Storage::disk('public')->assertMissing($path);
    }

    public function test_reads_the_jpeg_orientation_tag(): void
    {
        // A minimal JPEG start with an EXIF block (big-endian) holding Orientation = 6 (rotate 90° clockwise).
        $tiff = 'MM'.pack('n', 42).pack('N', 8).pack('n', 1).pack('nnN', 0x0112, 3, 1).pack('n', 6)."\0\0".pack('N', 0);
        $app1 = "Exif\0\0".$tiff;
        $jpeg = "\xFF\xD8\xFF\xE1".pack('n', strlen($app1) + 2).$app1."\xFF\xDA";

        $this->assertSame(6, MediaController::jpegOrientation($jpeg));
        $this->assertSame(1, MediaController::jpegOrientation("\x89PNG\r\n"));
        // A cut-off EXIF block must not fail the upload.
        $this->assertSame(1, MediaController::jpegOrientation("\xFF\xD8\xFF\xE1\x00\x20Exif\0\0II*\0\x08\0\0\0"));

        $portrait = MediaController::upright(imagecreatetruecolor(40, 20), 6);
        $this->assertSame([20, 40], [imagesx($portrait), imagesy($portrait)]);
    }
}
