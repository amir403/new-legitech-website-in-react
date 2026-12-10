<?php

namespace Tests\Feature;

use App\Models\Order;
use App\Models\OrderItem;
use App\Models\Package;
use App\Models\Role;
use App\Models\User;
use App\Notifications\OrderLinks;
use App\Notifications\OrderProgress;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Notification;
use Tests\TestCase;

/** The customer's private order page, and the progress the team posts to it. */
class OrderPageTest extends TestCase
{
    use RefreshDatabase;

    protected $seed = true;

    private function paidOrder(): Order
    {
        $package = Package::with('features')->where('name', 'Standard')->first();
        $order = Order::create(['item_name' => 'Standard package', 'amount' => $package->min_price, 'customer_name' => 'Ada Lovelace', 'customer_email' => 'ada@example.com']);
        $order->items()->create(['item_type' => 'package', 'item_id' => $package->id, 'name' => 'Standard package', 'amount' => $package->min_price, 'details' => OrderItem::detailsFor($package)]);
        $order->forceFill(['status' => 'paid', 'paid_at' => now()])->save();

        return $order;
    }

    public function test_the_page_needs_the_private_key(): void
    {
        $order = $this->paidOrder();

        $this->getJson("/api/orders/{$order->reference}")->assertNotFound();
        $this->getJson("/api/orders/{$order->reference}?key=wrong")->assertNotFound();
        $this->getJson('/api/orders/LT-000000-NOPE?key='.$order->access_key)->assertNotFound();

        $this->getJson("/api/orders/{$order->reference}?key={$order->access_key}")->assertOk()
            ->assertJsonPath('data.stage', 'received')
            ->assertJsonPath('data.items.0.details.delivery_time', '3 – 4 weeks')
            ->assertJsonMissingPath('data.customer_email')->assertJsonMissingPath('data.access_key');
        // The admin list never leaks the key except inside the link meant for the customer.
        $this->assertArrayNotHasKey('access_key', $order->toArray());
        $this->assertStringContainsString('key='.$order->access_key, $order->trackingUrl());
    }

    public function test_due_date_is_estimated_from_the_longest_delivery_time(): void
    {
        $order = $this->paidOrder()->load('items');
        $from = now()->startOfDay();

        $this->assertSame($from->copy()->addDays(28)->toDateString(), $order->estimateDueDate($from)->toDateString());
        $order->items[0]->details = ['delivery_time' => '10 days'];
        $this->assertSame($from->copy()->addDays(10)->toDateString(), $order->estimateDueDate($from)->toDateString());
        $order->items[0]->details = ['delivery_time' => 'Agreed together'];
        $this->assertNull($order->estimateDueDate($from));
    }

    public function test_team_posts_progress_and_the_customer_is_emailed(): void
    {
        Notification::fake();
        $order = $this->paidOrder();
        $url = "/api/admin/orders/{$order->id}/progress";
        $viewer = User::factory()->create(['role_id' => Role::create(['name' => 'Viewer', 'permissions' => ['orders' => 'view']])->id]);

        $this->postJson($url, ['stage' => 'design'])->assertUnauthorized();
        $this->actingAs($viewer)->postJson($url, ['stage' => 'design'])->assertForbidden();

        $this->flushSession()->actingAs(User::factory()->create(['role_id' => 0]));
        $this->postJson($url, ['stage' => 'nonsense'])->assertUnprocessable();
        $this->postJson($url, ['stage' => 'design', 'due_date' => '2027-01-15', 'body' => 'First drafts are ready.'])->assertOk()
            ->assertJsonPath('data.updates.0.stage', 'design');
        // Saving the same stage with no note adds nothing and emails nobody.
        $this->postJson($url, ['stage' => 'design', 'due_date' => '2027-01-15'])->assertOk();
        // A note without emailing.
        $this->postJson($url, ['stage' => 'design', 'due_date' => '2027-01-15', 'body' => 'Internal tweak', 'notify' => false])->assertOk();

        $this->assertSame(2, $order->updates()->count());
        Notification::assertSentTimes(OrderProgress::class, 1);
        $this->getJson("/api/orders/{$order->reference}?key={$order->access_key}")
            ->assertJsonPath('data.stage', 'design')->assertJsonPath('data.due_date', '2027-01-15')
            ->assertJsonPath('data.updates.1.body', 'First drafts are ready.');

        $unpaid = Order::create(['item_name' => 'X', 'amount' => 10, 'customer_name' => 'B', 'customer_email' => 'b@example.com']);
        $this->postJson("/api/admin/orders/{$unpaid->id}/progress", ['stage' => 'build'])->assertStatus(409);
    }

    public function test_lost_links_are_resent_without_revealing_who_has_orders(): void
    {
        Notification::fake();
        $order = $this->paidOrder();
        // Opening the order page must not use up the resend limit (each route has its own counter).
        foreach (range(1, 5) as $_) {
            $this->getJson("/api/orders/{$order->reference}?key={$order->access_key}")->assertOk();
        }

        $this->postJson('/api/orders/resend', ['email' => 'nobody@example.com'])->assertOk();
        $this->postJson('/api/orders/resend', ['email' => 'ada@example.com'])->assertOk()
            ->assertJsonPath('message', 'If we have orders for that email address, we have sent the links to it.');

        Notification::assertSentTimes(OrderLinks::class, 1);
    }
}
