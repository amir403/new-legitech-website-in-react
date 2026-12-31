<?php

namespace Tests\Feature;

use App\Models\Customer;
use App\Models\Order;
use App\Models\Plan;
use App\Models\Subscription;
use App\Models\User;
use App\Notifications\SubscriptionChanged;
use App\Services\StripeCheckout;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Notifications\AnonymousNotifiable;
use Illuminate\Support\Facades\Notification;
use Illuminate\Testing\TestResponse;
use Mockery\MockInterface;
use Tests\TestCase;

/** Monthly plans: buying one, following Stripe's webhooks, and managing it from the account. */
class SubscriptionTest extends TestCase
{
    use RefreshDatabase;

    protected $seed = true;

    /** What Stripe would answer for the subscription. */
    private array $stripe;

    protected function setUp(): void
    {
        parent::setUp();
        Notification::fake();
        config(['services.stripe.secret' => 'sk_test_fake', 'services.stripe.webhook_secret' => 'whsec_test_secret']);
        $this->stripe = ['status' => 'active', 'stripe_customer_id' => 'cus_1', 'current_period_end' => now()->addMonth()->startOfSecond(), 'cancel_at' => null, 'ended_at' => null];
        $this->partialMock(StripeCheckout::class, function (MockInterface $mock) {
            // Stripe refuses a session without a currency, so the row must have one before it is re-read.
            $mock->shouldReceive('createSubscriptionSession')->withArgs(fn (Subscription $s) => $s->currency === 'GBP')->andReturnUsing(fn (Subscription $s) => ['id' => 'cs_'.$s->id, 'url' => 'https://checkout.stripe.com/c/pay/cs_'.$s->id]);
            $mock->shouldReceive('subscription')->andReturnUsing(fn () => $this->stripe);
            $mock->shouldReceive('portalUrl')->andReturnUsing(fn (Subscription $s, bool $cancel) => "https://billing.stripe.com/{$s->stripe_customer_id}".($cancel ? '/cancel' : ''));
        });
    }

    private function plan(): Plan
    {
        $plan = Plan::where('name', 'Starter website care')->sole();
        $plan->update(['monthly_price' => 29.5, 'is_active' => true]);

        return $plan;
    }

    private function subscribe(array $overrides = []): TestResponse
    {
        return $this->postJson('/api/subscribe', ['plan_id' => $this->plan()->id, 'name' => 'Ada Lovelace', 'email' => 'Ada@Example.com', 'company' => 'Engines', 'accept_terms' => true, ...$overrides]);
    }

    private function webhook(string $type, array $object): TestResponse
    {
        $payload = json_encode(['id' => 'evt_test', 'object' => 'event', 'type' => $type, 'data' => ['object' => $object]]);
        $t = time();

        return $this->call('POST', '/api/stripe/webhook', [], [], [], ['HTTP_STRIPE_SIGNATURE' => "t=$t,v1=".hash_hmac('sha256', "$t.$payload", 'whsec_test_secret'), 'CONTENT_TYPE' => 'application/json'], $payload);
    }

    private function started(string $email = 'ada@example.com'): Subscription
    {
        $this->subscribe(['email' => $email])->assertCreated();
        $s = Subscription::latest('id')->first();
        $this->webhook('checkout.session.completed', ['id' => $s->stripe_session_id, 'mode' => 'subscription', 'payment_status' => 'paid', 'subscription' => 'sub_'.$s->id])->assertOk();

        return $s->refresh();
    }

    private function changed(Subscription $s, array $state, string $event = 'updated'): Subscription
    {
        $this->stripe = [...$this->stripe, ...$state];
        $this->webhook("customer.subscription.{$event}", ['id' => $s->stripe_subscription_id])->assertOk();

        return $s->refresh();
    }

    public function test_seeded_plans_are_hidden_drafts_until_the_team_sets_a_price(): void
    {
        $this->assertSame(6, Plan::count());
        $this->getJson('/api/pricing')->assertJsonPath('data.plans', []);
        $plan = Plan::first();
        $form = ['name' => 'Care', 'description' => null, 'features' => ['Backups'], 'monthly_price' => null, 'is_active' => true, 'sort_order' => 1];

        $this->putJson("/api/admin/pricing/plans/{$plan->id}", $form)->assertUnauthorized();
        $this->actingAs(User::factory()->create(['role_id' => 0]));
        $this->putJson("/api/admin/pricing/plans/{$plan->id}", $form)->assertJsonValidationErrors('monthly_price');
        $this->putJson("/api/admin/pricing/plans/{$plan->id}", [...$form, 'is_active' => false])->assertOk();
        $this->putJson("/api/admin/pricing/plans/{$plan->id}", [...$form, 'monthly_price' => 35])->assertOk();

        $this->getJson('/api/pricing')->assertJsonPath('data.plans', [['id' => $plan->id, 'name' => 'Care', 'description' => null, 'features' => ['Backups'], 'monthly_price' => 35]]);
        // The same record without a price is never sold, whatever the switch says.
        Plan::whereKey($plan->id)->update(['monthly_price' => null]);
        $this->postJson('/api/subscribe', ['plan_id' => $plan->id, 'name' => 'A', 'email' => 'a@example.com', 'accept_terms' => true])->assertJsonValidationErrors('plan_id');
    }

    public function test_buying_a_plan_uses_the_database_price_and_starts_once(): void
    {
        $this->subscribe(['amount' => 1])->assertCreated()->assertJsonPath('url', fn ($url) => str_starts_with($url, 'https://checkout.stripe.com/'));
        $s = Subscription::sole();
        $this->assertSame(['pending', '29.50', 'ada@example.com'], [$s->status, $s->amount, $s->customer_email]);
        $this->assertSame(0, Customer::count());

        $done = ['id' => $s->stripe_session_id, 'mode' => 'subscription', 'payment_status' => 'paid', 'subscription' => 'sub_1'];
        $this->webhook('checkout.session.completed', $done)->assertOk();
        $this->webhook('checkout.session.completed', $done)->assertOk(); // Stripe repeats deliveries
        $s->refresh();
        $this->assertSame(['active', 'sub_1', 'cus_1'], [$s->status, $s->stripe_subscription_id, $s->stripe_customer_id]);
        $this->assertNotNull($s->started_at);
        $this->assertSame(0, Order::count());
        $this->assertSame('Ada Lovelace', Customer::where('email', 'ada@example.com')->sole()->name);
        Notification::assertSentTimes(SubscriptionChanged::class, 2); // team and customer

        // A new price is for new subscribers only.
        Plan::whereKey($s->plan_id)->first()->update(['monthly_price' => 99]);
        $this->assertSame('29.50', $s->refresh()->amount);
    }

    public function test_bad_requests_and_abandoned_checkouts(): void
    {
        $this->subscribe(['accept_terms' => false])->assertJsonValidationErrors('accept_terms');
        $this->subscribe(['email' => 'ada@gmaíl.com'])->assertJsonValidationErrors('email');
        $this->subscribe(['website' => 'spam'])->assertJsonValidationErrors('website');
        $this->subscribe(['plan_id' => Plan::where('is_active', false)->value('id')])->assertJsonValidationErrors('plan_id');
        config(['services.stripe.secret' => null]);
        $this->subscribe()->assertStatus(503);
        $this->assertSame(0, Subscription::count());

        config(['services.stripe.secret' => 'sk_test_fake']);
        $this->subscribe()->assertCreated();
        $s = Subscription::sole();
        $this->webhook('checkout.session.expired', ['id' => $s->stripe_session_id])->assertOk();
        $this->assertSame('expired', $s->refresh()->status);
        $this->webhook('customer.subscription.updated', ['id' => 'sub_from_somewhere_else'])->assertOk();
    }

    public function test_every_change_in_stripe_is_copied_and_emailed_once(): void
    {
        $s = $this->started();
        $end = now()->addMonth()->startOfSecond();
        $sent = fn (string $change) => Notification::sent(new AnonymousNotifiable, SubscriptionChanged::class)->filter(fn ($n) => $n->change === $change)->count();

        $this->assertTrue($this->changed($s, ['current_period_end' => $end->copy()->addMonth()])->current_period_end->equalTo($end->copy()->addMonth())); // renewal
        $this->assertSame('past_due', $this->changed($s, ['status' => 'past_due'])->status);
        $this->changed($s, ['status' => 'unpaid']);
        $this->changed($s, ['status' => 'active']);
        $this->assertFalse($this->changed($s, ['cancel_at' => $end])->canCancel());
        $this->changed($s, []);
        $this->assertTrue($this->changed($s, ['cancel_at' => null])->canCancel());
        $this->changed($s, ['cancel_at' => $end]);
        $this->changed($s, ['status' => 'canceled', 'ended_at' => $end], 'deleted');
        $this->assertSame('canceled', $this->changed($s, [], 'deleted')->status);

        // Two emails each: team and customer.
        $this->assertSame([2, 2, 4, 2, 2], array_map($sent, ['started', 'payment_failed', 'cancelling', 'resumed', 'ended']));
        foreach (['started', 'payment_failed', 'cancelling', 'resumed', 'ended'] as $change) {
            foreach ([true, false] as $forCustomer) {
                $this->assertStringContainsString('Starter website care', (string) (new SubscriptionChanged($s, $change, $forCustomer))->toMail(new AnonymousNotifiable)->render());
            }
        }
    }

    public function test_customers_see_and_manage_only_their_own_plans(): void
    {
        $mine = $this->started();
        $other = $this->started('bob@example.com');
        $this->subscribe(); // not paid, so not shown
        $this->postJson("/api/account/subscriptions/{$mine->reference}/portal")->assertUnauthorized();

        $this->actingAs(Customer::where('email', 'ada@example.com')->sole(), 'customer');
        $this->getJson('/api/account')->assertJsonCount(1, 'data.subscriptions')
            ->assertJsonPath('data.subscriptions.0.reference', $mine->reference)->assertJsonPath('data.subscriptions.0.amount', 29.5)
            ->assertJsonPath('data.subscriptions.0.can_cancel', true)->assertJsonMissing(['stripe_customer_id' => 'cus_1']);
        $this->postJson("/api/account/subscriptions/{$other->reference}/portal")->assertNotFound();
        $this->postJson("/api/account/subscriptions/{$mine->reference}/portal")->assertJsonPath('url', 'https://billing.stripe.com/cus_1');
        $this->postJson("/api/account/subscriptions/{$mine->reference}/portal", ['cancel' => true])->assertJsonPath('url', 'https://billing.stripe.com/cus_1/cancel');

        $this->changed($mine, ['cancel_at' => now()->addMonth()]);
        $this->postJson("/api/account/subscriptions/{$mine->reference}/portal", ['cancel' => true])->assertStatus(409);
    }

    public function test_the_team_sees_subscribers(): void
    {
        $s = $this->started();
        $this->getJson('/api/admin/subscriptions')->assertUnauthorized();
        $this->actingAs(User::factory()->create(['role_id' => 0]));
        $this->getJson('/api/admin/subscriptions?q=ada&status=active')->assertOk()->assertJsonPath('total', 1)->assertJsonPath('data.0.reference', $s->reference);
        $this->assertStringContainsString($s->reference, $this->get('/api/admin/subscriptions/export')->assertOk()->streamedContent());
        $this->deleteJson("/api/admin/pricing/plans/{$s->plan_id}")->assertNoContent();
        $this->assertSame('Starter website care', $s->refresh()->plan_name);
    }

    public function test_a_refund_without_a_payment_intent_touches_no_order(): void
    {
        $order = Order::create(['item_name' => 'Logo', 'amount' => 40, 'customer_name' => 'Ada', 'customer_email' => 'ada@example.com']);
        $this->webhook('charge.refunded', ['id' => 'ch_1', 'payment_intent' => null, 'refunded' => true])->assertOk();
        $this->assertSame('pending', $order->refresh()->status);
    }
}
