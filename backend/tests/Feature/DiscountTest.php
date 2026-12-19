<?php

namespace Tests\Feature;

use App\Models\DiscountCode;
use App\Models\Order;
use App\Models\Package;
use App\Models\Product;
use App\Models\User;
use App\Services\StripeCheckout;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Notification;
use Mockery\MockInterface;
use Tests\TestCase;

class DiscountTest extends TestCase
{
    use RefreshDatabase;

    protected $seed = true;

    protected function setUp(): void
    {
        parent::setUp();
        config(['services.stripe.secret' => 'sk_test_fake', 'services.stripe.webhook_secret' => 'whsec_test_secret']);
        $this->partialMock(StripeCheckout::class, fn (MockInterface $m) => $m->shouldReceive('createSession')->andReturnUsing(fn (Order $o) => ['id' => 'cs_test_'.$o->id, 'url' => 'https://checkout.stripe.com/x']));
    }

    private function code(array $overrides = []): DiscountCode
    {
        return DiscountCode::create(['code' => 'save10', 'type' => 'percent', 'value' => 10, 'applies_to' => 'all', 'max_uses' => 0, 'is_active' => true, ...$overrides]);
    }

    private function package(): array
    {
        return [['type' => 'package', 'id' => Package::where('name', 'Standard')->value('id')]]; // £1,200
    }

    private function logo(): array
    {
        $p = Product::where('slug', 'logo-design')->first();

        return [['type' => 'product', 'id' => $p->id, 'option_id' => $p->options[0]->id, 'quantity' => 1, 'answers' => ['Acme']]]; // £40
    }

    private function apply(string $code, array $items): \Illuminate\Testing\TestResponse
    {
        return $this->postJson('/api/checkout/discount', ['discount_code' => $code, 'items' => $items]);
    }

    private function checkout(array $overrides = []): \Illuminate\Testing\TestResponse
    {
        return $this->postJson('/api/checkout', ['items' => $this->package(), 'name' => 'Ada', 'email' => 'ada@example.com', 'accept_terms' => true, ...$overrides]);
    }

    public function test_apply_shows_the_discount_for_the_cart(): void
    {
        $this->code();
        $this->code(['code' => 'FIVER', 'type' => 'fixed', 'value' => 5]);

        $this->apply(' save10 ', $this->package())->assertOk()->assertJson(['data' => ['code' => 'SAVE10', 'discount' => 120, 'total' => 1080]]);
        // The brief isn't needed just to see the price.
        $this->apply('FIVER', [[...$this->logo()[0], 'answers' => []]])->assertOk()->assertJson(['data' => ['discount' => 5, 'total' => 35]]);
    }

    public function test_codes_that_cannot_be_used(): void
    {
        $this->code(['code' => 'OFF', 'is_active' => false]);
        $this->code(['code' => 'LATER', 'starts_at' => now()->addDay()]);
        $this->code(['code' => 'OVER', 'ends_at' => now()->subDay()]);
        $this->code(['code' => 'USED', 'max_uses' => 2])->forceFill(['used_count' => 2])->save();
        $this->code(['code' => 'SHOPONLY', 'applies_to' => 'shop']);
        $this->code(['code' => 'BIG', 'min_order' => 100]);

        foreach (['NOPE', 'OFF', 'LATER', 'OVER', 'USED', 'SHOPONLY'] as $code) {
            $this->apply($code, $this->package())->assertUnprocessable()->assertJsonValidationErrors('discount_code');
        }
        $this->apply('BIG', $this->logo())->assertUnprocessable()->assertJsonValidationErrors('discount_code');
        $this->apply('SHOPONLY', $this->logo())->assertOk();
    }

    public function test_a_discount_never_takes_the_total_below_stripes_minimum(): void
    {
        $this->code(['code' => 'ALL', 'value' => 100]);
        $this->code(['code' => 'HUGE', 'type' => 'fixed', 'value' => 500]);

        $this->apply('ALL', $this->logo())->assertJson(['data' => ['discount' => 39.5, 'total' => 0.5]]);
        $this->apply('HUGE', $this->logo())->assertJson(['data' => ['discount' => 39.5, 'total' => 0.5]]);
    }

    public function test_checkout_charges_the_discounted_total_and_counts_the_code_once_paid(): void
    {
        Notification::fake();
        $this->code();

        $this->checkout(['discount_code' => 'save10'])->assertCreated();
        $order = Order::sole();
        $this->assertEquals([1080, 'SAVE10', 120], [(float) $order->amount, $order->discount_code, (float) $order->discount_amount]);
        $this->assertSame(0, DiscountCode::first()->used_count);

        $payload = json_encode(['id' => 'evt', 'object' => 'event', 'type' => 'checkout.session.completed', 'data' => ['object' => ['id' => $order->stripe_session_id, 'payment_status' => 'paid', 'payment_intent' => 'pi_1']]]);
        $t = time();
        $sig = "t=$t,v1=".hash_hmac('sha256', "$t.$payload", 'whsec_test_secret');
        foreach ([1, 2] as $_) { // Stripe retries; the code counts once.
            $this->call('POST', '/api/stripe/webhook', [], [], [], ['HTTP_STRIPE_SIGNATURE' => $sig, 'CONTENT_TYPE' => 'application/json'], $payload)->assertOk();
        }
        $this->assertSame(1, DiscountCode::first()->used_count);
    }

    public function test_checkout_rejects_a_bad_code(): void
    {
        $this->checkout(['discount_code' => 'NOPE'])->assertUnprocessable()->assertJsonValidationErrors('discount_code');
        $this->assertSame(0, Order::count());
    }

    public function test_admin_manages_codes(): void
    {
        $admin = User::factory()->create(['role_id' => 0]);
        $data = ['code' => 'spring-25', 'type' => 'percent', 'value' => 25, 'applies_to' => 'shop', 'min_order' => null, 'starts_at' => null, 'ends_at' => null, 'max_uses' => 50, 'is_active' => true];

        $this->getJson('/api/admin/shop/discount-codes')->assertUnauthorized();
        $id = $this->actingAs($admin)->postJson('/api/admin/shop/discount-codes', $data)->assertCreated()->assertJsonPath('data.code', 'SPRING-25')->json('data.id');
        $this->postJson('/api/admin/shop/discount-codes', $data)->assertUnprocessable()->assertJsonValidationErrors('code');
        $this->putJson("/api/admin/shop/discount-codes/$id", [...$data, 'value' => 150])->assertUnprocessable()->assertJsonValidationErrors('value');
        $this->putJson("/api/admin/shop/discount-codes/$id", [...$data, 'type' => 'fixed', 'value' => 150])->assertOk();
        $this->deleteJson("/api/admin/shop/discount-codes/$id")->assertNoContent();
    }
}
