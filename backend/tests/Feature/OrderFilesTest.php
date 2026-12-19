<?php

namespace Tests\Feature;

use App\Models\Order;
use App\Models\OrderFile;
use App\Models\Role;
use App\Models\User;
use App\Notifications\OrderDelivered;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Notifications\AnonymousNotifiable;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

/** Brief uploads from the customer, and the finished files the team delivers. */
class OrderFilesTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('local');
    }

    private function shopOrder(string $status = 'paid', string $delivery = 'email'): Order
    {
        $order = Order::create(['item_name' => 'Logo design (3 revisions)', 'amount' => 40, 'customer_name' => 'Ada', 'customer_email' => 'ada@example.com', 'delivery_method' => $delivery]);
        $order->forceFill(['status' => $status])->save();

        return $order;
    }

    private function url(Order $order, string $path = ''): string
    {
        return "/api/orders/{$order->reference}{$path}?key={$order->access_key}";
    }

    private function admin(): static
    {
        return $this->actingAs(User::factory()->create(['role_id' => 0]));
    }

    public function test_customer_uploads_brief_files_with_the_key_only(): void
    {
        $order = $this->shopOrder();
        $sketch = UploadedFile::fake()->image('sketch.png');

        $this->postJson("/api/orders/{$order->reference}/files?key=wrong", ['file' => $sketch])->assertNotFound();
        $id = $this->postJson($this->url($order, '/files'), ['file' => $sketch])->assertCreated()
            ->assertJsonPath('data.original_name', 'sketch.png')->assertJsonPath('data.is_image', true)->assertJsonMissingPath('data.path')->json('data.id');

        $this->getJson($this->url($order))->assertJsonPath('data.files.0.id', $id)->assertJsonPath('data.can_upload', true);
        $this->get($this->url($order, "/files/$id"))->assertOk()->assertHeader('Content-Type', 'image/png')->assertHeader('X-Content-Type-Options', 'nosniff');
        $this->get("/api/orders/{$order->reference}/files/$id?key=wrong")->assertNotFound();

        $this->postJson($this->url($order, '/files'), ['file' => UploadedFile::fake()->create('evil.php', 10, 'application/x-php')])->assertUnprocessable();
        $this->postJson($this->url($order, '/files'), ['file' => UploadedFile::fake()->create('big.pdf', 11000, 'application/pdf')])->assertUnprocessable();
    }

    public function test_uploads_need_a_paid_shop_order_and_stop_at_five(): void
    {
        $file = fn () => ['file' => UploadedFile::fake()->create('idea.pdf', 20, 'application/pdf')];
        $this->postJson($this->url($this->shopOrder('pending'), '/files'), $file())->assertStatus(409);

        $package = $this->shopOrder();
        $package->update(['delivery_method' => null]);
        $this->postJson($this->url($package, '/files'), $file())->assertStatus(409);

        $order = $this->shopOrder();
        foreach (range(1, 5) as $_) {
            $this->postJson($this->url($order, '/files'), $file())->assertCreated();
        }
        $this->postJson($this->url($order, '/files'), $file())->assertStatus(409);
        $this->getJson($this->url($order))->assertJsonPath('data.can_upload', false);
    }

    public function test_team_files_stay_hidden_until_delivered_then_are_emailed(): void
    {
        Notification::fake();
        $order = $this->shopOrder();

        $this->admin()->postJson("/api/admin/orders/{$order->id}/deliver")->assertStatus(422);
        $id = $this->postJson("/api/admin/orders/{$order->id}/files", ['file' => UploadedFile::fake()->image('logo.png')])->assertCreated()->json('data.id');

        $this->getJson($this->url($order))->assertJsonCount(0, 'data.files');
        $this->get($this->url($order, "/files/$id"))->assertNotFound();

        $this->postJson("/api/admin/orders/{$order->id}/deliver")->assertOk()->assertJsonPath('data.stage', 'delivered');
        $this->assertNotNull($order->fresh()->delivered_at);
        $this->getJson($this->url($order))->assertJsonPath('data.files.0.kind', 'delivery')->assertJsonPath('data.updates.0.stage', 'delivered');
        $this->get($this->url($order, "/files/$id").'&download=1')->assertOk()->assertDownload('logo.png');
        Notification::assertSentTo(new AnonymousNotifiable, OrderDelivered::class, fn (OrderDelivered $n) => $n->attaches());
    }

    public function test_large_or_link_deliveries_are_not_attached(): void
    {
        $order = $this->shopOrder(delivery: 'link');
        $order->files()->create(['kind' => 'delivery', 'path' => 'x', 'original_name' => 'a.zip', 'size' => 1000, 'mime' => 'application/zip']);
        $this->assertFalse((new OrderDelivered($order->load('files')))->attaches());

        $order->update(['delivery_method' => 'email']);
        $order->files()->create(['kind' => 'delivery', 'path' => 'y', 'original_name' => 'b.zip', 'size' => OrderDelivered::MAX_ATTACH_BYTES, 'mime' => 'application/zip']);
        $this->assertFalse((new OrderDelivered($order->load('files')))->attaches());
    }

    public function test_svg_is_always_downloaded_and_only_team_files_can_be_deleted(): void
    {
        $order = $this->shopOrder();
        $brief = $this->postJson($this->url($order, '/files'), ['file' => UploadedFile::fake()->image('old.png')])->json('data.id');
        $svg = $this->admin()->postJson("/api/admin/orders/{$order->id}/files", ['file' => UploadedFile::fake()->createWithContent('logo.svg', '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>')])->assertCreated()->json('data');
        $this->assertFalse($svg['is_image']);

        $this->get("/api/admin/orders/{$order->id}/files/{$svg['id']}")->assertOk()->assertDownload('logo.svg');
        $this->get("/api/admin/orders/{$order->id}/files/$brief")->assertOk();
        $this->deleteJson("/api/admin/orders/{$order->id}/files/$brief")->assertNotFound();

        $path = OrderFile::find($svg['id'])->path;
        $this->deleteJson("/api/admin/orders/{$order->id}/files/{$svg['id']}")->assertNoContent();
        Storage::disk('local')->assertMissing($path);
    }

    public function test_file_routes_need_the_orders_module(): void
    {
        $order = $this->shopOrder();
        $this->postJson("/api/admin/orders/{$order->id}/files", [])->assertUnauthorized();
        $viewer = User::factory()->create(['role_id' => Role::create(['name' => 'Viewer', 'permissions' => ['orders' => 'view']])->id]);
        $this->actingAs($viewer)->postJson("/api/admin/orders/{$order->id}/deliver")->assertForbidden();
    }
}
