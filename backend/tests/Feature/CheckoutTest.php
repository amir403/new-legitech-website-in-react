<?php

namespace Tests\Feature;

use App\Models\Addon;
use App\Models\Bundle;
use App\Models\Order;
use App\Models\Package;
use App\Models\Product;
use App\Models\User;
use App\Notifications\OrderAdded;
use App\Notifications\OrderPaid;
use App\Services\StripeCheckout;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Notifications\AnonymousNotifiable;
use Illuminate\Support\Facades\Notification;
use Mockery\MockInterface;
use Stripe\Exception\InvalidRequestException;
use Tests\TestCase;

class CheckoutTest extends TestCase
{
    use RefreshDatabase;

    protected $seed = true;

    private const WEBHOOK_SECRET = 'whsec_test_secret';

    protected function setUp(): void
    {
        parent::setUp();
        config(['services.stripe.secret' => 'sk_test_fake', 'services.stripe.webhook_secret' => self::WEBHOOK_SECRET]);
    }

    /** Swap the Stripe API call for a fake session; webhook verification keeps using the real Stripe code. */
    private function fakeStripeSession(): void
    {
        $this->partialMock(StripeCheckout::class, function (MockInterface $mock) {
            // Stripe refuses a session without a currency, so the order must have one before it is re-read.
            $mock->shouldReceive('createSession')->withArgs(fn (Order $o) => $o->currency === 'GBP')->andReturnUsing(fn (Order $o) => ['id' => 'cs_test_'.$o->id, 'url' => 'https://checkout.stripe.com/c/pay/cs_test_'.$o->id]);
        });
    }

    private function checkout(array $overrides = []): \Illuminate\Testing\TestResponse
    {
        return $this->postJson('/api/checkout', [
            'items' => [['type' => 'package', 'id' => Package::where('name', 'Standard')->value('id')]],
            'name' => 'Ada Lovelace',
            'email' => 'ada@example.com',
            'company' => 'Analytical Ltd',
            'notes' => 'We need a booking page.',
            'accept_terms' => true,
            ...$overrides,
        ]);
    }

    /** Sends a webhook signed the way Stripe signs it. */
    private function webhook(string $type, array $object, ?string $secret = null): \Illuminate\Testing\TestResponse
    {
        $payload = json_encode(['id' => 'evt_test', 'object' => 'event', 'type' => $type, 'data' => ['object' => $object]]);
        $t = time();
        $signature = "t=$t,v1=".hash_hmac('sha256', "$t.$payload", $secret ?? self::WEBHOOK_SECRET);

        return $this->call('POST', '/api/stripe/webhook', [], [], [], ['HTTP_STRIPE_SIGNATURE' => $signature, 'CONTENT_TYPE' => 'application/json'], $payload);
    }

    private function pendingOrder(): Order
    {
        $this->fakeStripeSession();
        $this->checkout()->assertCreated();

        return Order::latest('id')->first();
    }

    /** An unpaid order added in the admin, and the path its customer pays it on. */
    private function manualOrder(): array
    {
        $order = Order::create(['item_name' => 'Logo', 'amount' => 150, 'customer_name' => 'Ada', 'customer_email' => 'ada@example.com']);
        $order->forceFill(['source' => 'manual'])->save();
        $order->items()->create(['item_type' => 'package', 'item_id' => 1, 'name' => 'Logo', 'amount' => 150]);

        return [$order->refresh(), "/api/orders/{$order->reference}/pay?key={$order->access_key}"];
    }

    public function test_the_customer_pays_an_order_added_by_the_team(): void
    {
        Notification::fake();
        [$order, $pay] = $this->manualOrder();
        $state = 'open';
        $made = 0;
        $this->partialMock(StripeCheckout::class, function (MockInterface $mock) use (&$state, &$made) {
            $mock->shouldReceive('createSession')->andReturnUsing(function () use (&$made) {
                return ['id' => 'cs_manual_'.++$made, 'url' => "https://stripe.test/$made"];
            });
            $mock->shouldReceive('session')->andReturnUsing(function (string $id) use (&$state) {
                return ['state' => $state, 'url' => 'https://stripe.test/'.substr($id, -1)];
            });
        });

        $this->postJson("/api/orders/{$order->reference}/pay?key=wrong")->assertNotFound();
        $this->getJson("/api/orders/{$order->reference}?key={$order->access_key}")->assertJsonPath('data.can_pay', true);
        $this->postJson($pay)->assertOk()->assertJsonPath('url', 'https://stripe.test/1');
        // A second click goes back to the same page; a new one is only made once that page is closed.
        $this->postJson($pay)->assertOk()->assertJsonPath('url', 'https://stripe.test/1');
        $state = 'processing';
        $this->postJson($pay)->assertConflict();
        $this->webhook('checkout.session.expired', ['id' => 'cs_manual_1', 'object' => 'checkout.session'])->assertOk();
        $this->webhook('checkout.session.async_payment_failed', ['id' => 'cs_manual_1', 'object' => 'checkout.session'])->assertOk();
        $this->assertSame('pending', $order->refresh()->status);
        $state = 'closed';
        $this->postJson($pay)->assertOk()->assertJsonPath('url', 'https://stripe.test/2');

        $this->webhook('checkout.session.completed', ['id' => 'cs_manual_2', 'object' => 'checkout.session', 'payment_status' => 'paid', 'payment_intent' => 'pi_manual'])->assertOk();
        $this->assertSame('paid', $order->refresh()->status);
        Notification::assertSentOnDemandTimes(OrderPaid::class, 2);
        $this->postJson($pay)->assertConflict();
        $this->getJson("/api/orders/{$order->reference}?key={$order->access_key}")->assertJsonPath('data.can_pay', false);
    }

    public function test_website_orders_are_not_paid_from_the_order_page(): void
    {
        $order = $this->pendingOrder();
        $this->postJson("/api/orders/{$order->reference}/pay?key={$order->access_key}")->assertConflict();
    }

    public function test_changing_or_deleting_a_manual_order_closes_its_payment_page(): void
    {
        [$order] = $this->manualOrder();
        $order->update(['stripe_session_id' => 'cs_manual_1']);
        $this->actingAs(User::factory()->create(['role_id' => 0]));
        $state = 'processing';
        $this->partialMock(StripeCheckout::class, function (MockInterface $mock) use (&$state) {
            $mock->shouldReceive('session')->andReturnUsing(function () use (&$state) {
                return ['state' => $state, 'url' => null];
            });
            $mock->shouldReceive('expireSession')->twice()->with('cs_manual_1');
        });

        $this->deleteJson("/api/admin/orders/{$order->id}")->assertConflict();
        $state = 'open';
        $this->putJson("/api/admin/orders/{$order->id}", ['customer_name' => 'Ada', 'customer_email' => 'ada@example.com', 'items' => [['type' => 'package', 'id' => Package::value('id')]]])->assertOk();
        $this->deleteJson("/api/admin/orders/{$order->id}")->assertNoContent();
        $this->assertModelMissing($order);
    }

    public function test_a_manual_order_paid_by_bank_transfer_is_marked_paid_once(): void
    {
        Notification::fake();
        [$order, $pay] = $this->manualOrder();
        $order->update(['stripe_session_id' => 'cs_manual_1']);
        $paid = "/api/admin/orders/{$order->id}/mark-paid";
        $this->postJson($paid)->assertUnauthorized();
        $this->partialMock(StripeCheckout::class, function (MockInterface $mock) {
            $mock->shouldReceive('session')->andReturn(['state' => 'open', 'url' => null]);
            $mock->shouldReceive('expireSession')->once()->with('cs_manual_1');
        });

        $this->actingAs(User::factory()->create(['role_id' => 0]));
        $this->postJson($paid)->assertNoContent();
        $this->assertSame('paid', $order->refresh()->status);
        $this->assertNotNull($order->paid_at);
        // Nothing left to pay online, no second email, and website orders are never marked by hand.
        $this->postJson($pay)->assertConflict();
        $this->postJson($paid)->assertConflict();
        Notification::assertSentOnDemandTimes(OrderPaid::class, 1);
        $website = Order::create(['item_name' => 'Logo', 'amount' => 150, 'customer_name' => 'Ada', 'customer_email' => 'ada@example.com']);
        $this->postJson("/api/admin/orders/{$website->id}/mark-paid")->assertConflict();
    }

    public function test_the_customer_is_emailed_a_link_to_a_new_manual_order(): void
    {
        Notification::fake();
        $this->actingAs(User::factory()->create(['role_id' => 0]));
        $details = ['customer_name' => 'Ada', 'customer_email' => 'ada@example.com', 'items' => [['type' => 'package', 'id' => Package::value('id')]]];

        $this->postJson('/api/admin/orders', [...$details, 'notify' => false])->assertCreated();
        Notification::assertNothingSent();

        $id = $this->postJson('/api/admin/orders', [...$details, 'notify' => true])->assertCreated()->json('data.id');
        $this->putJson("/api/admin/orders/{$id}", $details)->assertOk();
        Notification::assertSentOnDemandTimes(OrderAdded::class, 1);
        $mail = (new OrderAdded(Order::findOrFail($id)))->toMail(new AnonymousNotifiable);
        $this->assertSame('View and pay', $mail->actionText);
        $this->assertSame(Order::find($id)->trackingUrl(), $mail->actionUrl);
    }

    public function test_checkout_charges_the_from_price_from_the_database(): void
    {
        $this->fakeStripeSession();

        $this->checkout(['amount' => 1])
            ->assertCreated()
            ->assertJsonPath('url', fn ($url) => str_starts_with($url, 'https://checkout.stripe.com/'));

        $order = Order::sole();
        $this->assertSame('pending', $order->status);
        $this->assertEquals(1200, $order->amount);
        $this->assertSame('Standard package', $order->item_name);
        $this->assertSame('cs_test_'.$order->id, $order->stripe_session_id);
        $this->assertMatchesRegularExpression('/^LT-\d{6}-[A-Z0-9]{5}$/', $order->reference);
    }

    public function test_bundles_and_addons_can_be_bought(): void
    {
        $this->fakeStripeSession();

        $this->checkout(['items' => [['type' => 'bundle', 'id' => Bundle::where('name', 'Brand Starter Bundle')->value('id')]]])->assertCreated();
        $this->checkout(['items' => [['type' => 'addon', 'id' => Addon::where('name', 'Logo design')->value('id')]]])->assertCreated();

        $this->assertEquals([250, 120], Order::orderBy('id')->pluck('amount')->map(fn ($a) => (float) $a)->all());
    }

    public function test_a_cart_becomes_one_order_with_db_prices_and_no_duplicates(): void
    {
        $this->fakeStripeSession();
        $standard = Package::where('name', 'Standard')->value('id');
        $logo = Addon::where('name', 'Logo design')->value('id');

        $this->checkout(['items' => [
            ['type' => 'package', 'id' => $standard],
            ['type' => 'addon', 'id' => $logo],
            ['type' => 'addon', 'id' => $logo],
        ]])->assertCreated();

        $order = Order::sole();
        $this->assertEquals(1320, $order->amount);
        $this->assertSame('Standard package, Logo design', $order->item_name);
        $this->assertEquals([['Standard package', 1200], ['Logo design', 120]], $order->items->map(fn ($i) => [$i->name, (float) $i->amount])->all());
    }

    public function test_an_order_holds_one_package_or_bundle_for_one_type_of_project(): void
    {
        $this->fakeStripeSession();
        $package = fn (string $name) => ['type' => 'package', 'id' => Package::where('name', $name)->value('id')];
        $storeAddon = ['type' => 'addon', 'id' => Addon::where('name', 'Logo + brand kit')->value('id')];
        $bundle = ['type' => 'bundle', 'id' => Bundle::where('name', 'Brand Starter Bundle')->value('id')];

        $this->checkout(['items' => [$package('Standard'), $package('Premium')]])->assertUnprocessable()->assertJsonValidationErrors('items');
        $this->checkout(['items' => [$package('Standard'), $bundle]])->assertUnprocessable()->assertJsonValidationErrors('items');
        $this->checkout(['items' => [$package('Standard'), $storeAddon]])->assertUnprocessable()->assertJsonValidationErrors('items');
        $this->assertSame(0, Order::count());

        $this->checkout(['items' => [$package('Starter Store'), $storeAddon]])->assertCreated();
    }

    /** Logo design: brief = Company name (required), Tagline, Colours, Style, upload note. */
    private function logoLine(array $overrides = []): array
    {
        $product = Product::where('slug', 'logo-design')->first();

        return ['type' => 'product', 'id' => $product->id, 'option_id' => $product->options[1]->id, 'quantity' => 2, 'answers' => ['Acme', 'We build', 'navy', ''], ...$overrides];
    }

    public function test_shop_products_are_charged_option_price_times_quantity_with_the_brief_kept(): void
    {
        $this->fakeStripeSession();
        $card = Product::where('slug', 'business-card-design')->first();

        $this->checkout([
            'amount' => 1, 'items' => [$this->logoLine(), ['type' => 'product', 'id' => $card->id, 'option_id' => $card->options[0]->id, 'answers' => ['Ada', '', '', 'ada@example.com']]],
            'delivery_method' => 'email',
        ])->assertCreated();

        $order = Order::sole();
        $this->assertEquals(125, $order->amount); // 2 × £50 + £25
        $this->assertSame('email', $order->delivery_method);
        [$logo, $cards] = $order->items->all();
        $this->assertSame(['product', 2, 'Logo design (5 revisions)', 100.0], [$logo->item_type, $logo->quantity, $logo->name, (float) $logo->amount]);
        $this->assertSame(['5 revisions', '5 – 7 days'], [$logo->details['option'], $logo->details['delivery_time']]);
        $this->assertSame([['label' => 'Company name', 'answer' => 'Acme'], ['label' => 'Tagline', 'answer' => 'We build']], array_slice($logo->details['answers'], 0, 2));
        $this->assertCount(4, $logo->details['answers']); // the upload note is not a question
        $this->assertSame(1, $cards->quantity);
    }

    public function test_shop_checkout_rules(): void
    {
        $this->fakeStripeSession();
        $logo = $this->logoLine();
        $email = ['delivery_method' => 'link'];

        $this->checkout(['items' => [$logo]])->assertUnprocessable()->assertJsonValidationErrors('delivery_method');
        $this->checkout(['items' => [$logo, ['type' => 'package', 'id' => Package::where('name', 'Standard')->value('id')]], ...$email])->assertUnprocessable()->assertJsonValidationErrors('items');
        $this->checkout(['items' => [$this->logoLine(['answers' => ['  ']])], ...$email])->assertUnprocessable()->assertJsonValidationErrors('items.0.answers.0');
        $this->checkout(['items' => [$this->logoLine(['quantity' => 11])], ...$email])->assertUnprocessable()->assertJsonValidationErrors('items.0.quantity');
        $this->checkout(['items' => [$this->logoLine(['option_id' => null])], ...$email])->assertUnprocessable()->assertJsonValidationErrors('items.0.option_id');
        $other = Product::where('slug', 'letterhead-design')->first()->options[0]->id;
        $this->checkout(['items' => [$this->logoLine(['option_id' => $other])], ...$email])->assertUnprocessable()->assertJsonValidationErrors('items');
        $this->checkout(['items' => [['type' => 'package', 'id' => Package::where('name', 'Standard')->value('id'), 'quantity' => 3]]])->assertUnprocessable()->assertJsonValidationErrors('items.0.quantity');
        Product::where('slug', 'logo-design')->update(['is_active' => false]);
        $this->checkout(['items' => [$logo], ...$email])->assertUnprocessable()->assertJsonValidationErrors('items');
        $this->assertSame(0, Order::count());
    }

    public function test_an_email_stripe_refuses_is_shown_on_the_email_field(): void
    {
        $this->partialMock(StripeCheckout::class, function (MockInterface $mock) {
            $mock->shouldReceive('enabled')->andReturn(true);
            $mock->shouldReceive('createSession')->andThrow(InvalidRequestException::factory('Invalid email address', 400, null, null, null, 'email_invalid', 'customer_email'));
        });

        $this->checkout(['email' => 'name@gmail'])->assertUnprocessable()->assertJsonValidationErrors('email');
        $this->assertSame('failed', Order::sole()->status);
    }

    public function test_checkout_is_off_without_stripe_keys(): void
    {
        config(['services.stripe.secret' => null]);

        $this->checkout()->assertStatus(503);
        $this->assertDatabaseCount('orders', 0);
    }

    public function test_inactive_items_and_missing_terms_are_rejected(): void
    {
        $this->fakeStripeSession();
        $package = Package::where('name', 'Premium')->first();
        $package->update(['is_active' => false]);

        $this->checkout(['items' => [['type' => 'package', 'id' => $package->id]]])->assertUnprocessable()->assertJsonValidationErrors('items');
        $this->checkout(['items' => []])->assertUnprocessable()->assertJsonValidationErrors('items');
        $this->checkout(['accept_terms' => false])->assertUnprocessable()->assertJsonValidationErrors('accept_terms');
        $this->checkout(['items' => [['type' => 'service', 'id' => 1]]])->assertUnprocessable()->assertJsonValidationErrors('items.0.type');
        $this->checkout(['website' => 'spam.example'])->assertUnprocessable()->assertJsonValidationErrors('website');
        $this->assertDatabaseCount('orders', 0);
    }

    public function test_webhook_rejects_bad_signatures(): void
    {
        $order = $this->pendingOrder();

        $this->webhook('checkout.session.completed', ['id' => $order->stripe_session_id, 'payment_status' => 'paid', 'payment_intent' => 'pi_1'], 'whsec_wrong')
            ->assertStatus(400);
        $this->assertSame('pending', $order->fresh()->status);
    }

    public function test_paid_webhook_marks_the_order_paid_once_and_emails_both_sides(): void
    {
        Notification::fake();
        $order = $this->pendingOrder();
        $object = ['id' => $order->stripe_session_id, 'payment_status' => 'paid', 'payment_intent' => 'pi_123'];

        $this->webhook('checkout.session.completed', $object)->assertOk();
        // Stripe retries deliveries; a repeat must not email twice.
        $this->webhook('checkout.session.completed', $object)->assertOk();

        $order->refresh();
        $this->assertSame('paid', $order->status);
        $this->assertSame('pi_123', $order->stripe_payment_intent);
        $this->assertNotNull($order->paid_at);
        // A first due date from the package's delivery time, and the order page link on the success page.
        $this->assertNotNull($order->due_date);
        $this->assertNotEmpty($order->items()->first()->details['delivery_time']);
        $this->getJson("/api/checkout/{$order->stripe_session_id}")->assertJsonPath('data.tracking_url', $order->trackingUrl());
        Notification::assertSentTimes(OrderPaid::class, 2);
        Notification::assertSentTo(new AnonymousNotifiable, OrderPaid::class, fn (OrderPaid $n, $channels, $notifiable) => $n->forCustomer && $notifiable->routes['mail'] === ['ada@example.com' => 'Ada Lovelace']);
    }

    public function test_unpaid_completion_waits_for_the_async_result(): void
    {
        $order = $this->pendingOrder();

        $this->webhook('checkout.session.completed', ['id' => $order->stripe_session_id, 'payment_status' => 'unpaid', 'payment_intent' => 'pi_2'])->assertOk();
        $this->assertSame('pending', $order->fresh()->status);

        $this->webhook('checkout.session.async_payment_failed', ['id' => $order->stripe_session_id])->assertOk();
        $this->assertSame('failed', $order->fresh()->status);
    }

    public function test_expired_and_refunded_orders(): void
    {
        $expired = $this->pendingOrder();
        $this->webhook('checkout.session.expired', ['id' => $expired->stripe_session_id])->assertOk();
        $this->assertSame('expired', $expired->fresh()->status);

        $paid = $this->pendingOrder();
        $this->webhook('checkout.session.completed', ['id' => $paid->stripe_session_id, 'payment_status' => 'paid', 'payment_intent' => 'pi_9'])->assertOk();
        // A partial refund leaves the order paid; a full refund marks it refunded.
        $this->webhook('charge.refunded', ['id' => 'ch_1', 'payment_intent' => 'pi_9', 'refunded' => false])->assertOk();
        $this->assertSame('paid', $paid->fresh()->status);
        $this->webhook('charge.refunded', ['id' => 'ch_1', 'payment_intent' => 'pi_9', 'refunded' => true])->assertOk();
        $this->assertSame('refunded', $paid->fresh()->status);
    }

    public function test_success_page_status_reveals_no_personal_data(): void
    {
        $order = $this->pendingOrder();

        $this->getJson("/api/checkout/{$order->stripe_session_id}")
            ->assertOk()
            ->assertExactJson(['data' => ['reference' => $order->reference, 'item_name' => 'Standard package', 'amount' => 1200, 'status' => 'pending', 'from_cart' => true, 'tracking_url' => null]]);
        $this->getJson('/api/checkout/cs_unknown')->assertNotFound();
    }

    public function test_admin_order_list_requires_login(): void
    {
        $this->pendingOrder();

        $this->getJson('/api/admin/orders')->assertUnauthorized();
        $this->actingAs(User::factory()->create(['role_id' => 0]))->getJson('/api/admin/orders?status=pending')
            ->assertOk()
            ->assertJsonPath('total', 1)
            ->assertJsonPath('data.0.customer_email', 'ada@example.com');
    }

    public function test_the_customer_is_emailed_even_if_the_teams_mailbox_fails(): void
    {
        $order = $this->pendingOrder();
        $sent = [];
        Notification::shouldReceive('send')->andReturnUsing(function (AnonymousNotifiable $to, OrderPaid $n) use (&$sent) {
            if (! $n->forCustomer) {
                throw new \RuntimeException('mailbox unavailable');
            }
            $sent[] = array_key_first($to->routes['mail']);
        });

        $this->webhook('checkout.session.completed', ['id' => $order->stripe_session_id, 'object' => 'checkout.session', 'payment_status' => 'paid', 'amount_total' => (int) round($order->amount * 100), 'currency' => 'gbp', 'payment_intent' => 'pi_1'])->assertOk();
        $this->assertSame('paid', $order->refresh()->status);
        $this->assertSame(['ada@example.com'], $sent);
    }

    public function test_checkout_attempts_do_not_use_up_the_enquiry_limit(): void
    {
        foreach (range(1, 6) as $_) {
            $this->postJson('/api/checkout', [])->assertUnprocessable();
        }
        $this->postJson('/api/enquiries', [])->assertUnprocessable();
    }
}
