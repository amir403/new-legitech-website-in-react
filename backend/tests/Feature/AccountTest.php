<?php

namespace Tests\Feature;

use App\Models\Customer;
use App\Models\Order;
use App\Models\User;
use App\Notifications\AccountCode;
use App\Notifications\CancellationRequested;
use App\Notifications\OrderLinks;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Notifications\AnonymousNotifiable;
use Illuminate\Support\Facades\Notification;
use Tests\TestCase;

/** The customer's account: emailed sign-in code, their orders only, and cancellation requests. */
class AccountTest extends TestCase
{
    use RefreshDatabase;

    protected $seed = true;

    protected function setUp(): void
    {
        parent::setUp();
        Notification::fake();
    }

    private function order(string $email = 'Ada@Example.com', string $status = 'paid', array $extra = []): Order
    {
        $order = Order::create(['item_name' => 'Logo', 'amount' => 40, 'customer_name' => 'Ada Lovelace', 'customer_email' => $email, 'company' => 'Engines', ...$extra]);
        $order->forceFill(['status' => $status, 'paid_at' => now()])->save();

        return $order->refresh();
    }

    private function sentCode(): string
    {
        $code = '';
        Notification::assertSentTo(new AnonymousNotifiable, AccountCode::class, function (AccountCode $n) use (&$code) {
            $code = $n->code;

            return true;
        });

        return $code;
    }

    private function signIn(string $email = 'ada@example.com'): void
    {
        $this->postJson('/api/account/code', ['email' => $email])->assertOk();
        $this->postJson('/api/account/login', ['code' => $this->sentCode()])->assertOk();
    }

    public function test_code_signs_in_and_shows_only_their_real_orders(): void
    {
        $mine = $this->order();
        $this->order(status: 'expired');
        $this->order('bob@example.com');

        $this->getJson('/api/account')->assertOk()->assertExactJson(['data' => null]);
        $this->signIn('ADA@example.com');

        $this->getJson('/api/account')->assertOk()
            ->assertJsonPath('data.email', 'ada@example.com')->assertJsonPath('data.name', 'Ada Lovelace')->assertJsonPath('data.company', 'Engines')
            ->assertJsonCount(1, 'data.orders')->assertJsonPath('data.orders.0.reference', $mine->reference)
            ->assertJsonPath('data.orders.0.can_cancel', true)
            ->assertJsonPath('data.orders.0.step', 1)->assertJsonPath('data.orders.0.steps', 7);
        $this->patchJson('/api/account/profile', ['name' => 'Ada King', 'company' => ''])->assertOk()->assertJsonPath('data.name', 'Ada King');
        $this->patchJson('/api/account/profile', ['name' => 'Ada King', 'email' => 'bob@example.com'])->assertOk()->assertJsonPath('data.email', 'ada@example.com');

        $this->postJson('/api/account/logout')->assertNoContent();
        $this->getJson('/api/account')->assertExactJson(['data' => null]);
    }

    public function test_unknown_and_lookalike_addresses_get_the_same_answer_and_no_email(): void
    {
        $this->order('ada@gmail.com');

        $known = $this->postJson('/api/account/code', ['email' => 'ada@gmail.com'])->json();
        Notification::assertSentTimes(AccountCode::class, 1);
        $this->postJson('/api/account/code', ['email' => 'nobody@example.com'])->assertOk()->assertExactJson($known);
        Notification::assertSentTimes(AccountCode::class, 1);
        // MySQL would match this to ada@gmail.com.
        $this->postJson('/api/account/code', ['email' => 'ada@gmaíl.com'])->assertUnprocessable();
        $this->postJson('/api/orders/resend', ['email' => 'ada@gmaíl.com'])->assertOk();
        Notification::assertNotSentTo(new AnonymousNotifiable, OrderLinks::class);
    }

    public function test_codes_expire_and_allow_five_tries(): void
    {
        $this->order();
        $this->postJson('/api/account/login', ['code' => '123456'])->assertUnprocessable();

        $this->postJson('/api/account/code', ['email' => 'ada@example.com']);
        $code = $this->sentCode();
        $wrong = $code === '111111' ? '222222' : '111111';
        for ($i = 0; $i < 5; $i++) {
            $this->postJson('/api/account/login', ['code' => $wrong])->assertUnprocessable();
        }
        $this->postJson('/api/account/login', ['code' => $code])->assertUnprocessable();

        $this->travel(2)->minutes();
        $this->postJson('/api/account/code', ['email' => 'ada@example.com']);
        $code = $this->sentCode();
        $this->travel(11)->minutes();
        $this->postJson('/api/account/login', ['code' => $code])->assertUnprocessable();
        $this->assertSame(0, Customer::count());
    }

    public function test_customers_are_never_admins_and_admins_are_not_customers(): void
    {
        $this->order();
        $this->signIn();
        $this->getJson('/api/admin/me')->assertJsonPath('data', null);
        $this->app['auth']->forgetGuards();
        $this->getJson('/api/admin/orders')->assertUnauthorized();

        $this->flushSession();
        $this->app['auth']->forgetGuards();
        $this->actingAs(User::factory()->create(['role_id' => 0]));
        $this->patchJson('/api/account/profile', ['name' => 'X'])->assertUnauthorized();
    }

    public function test_cancellation_request_is_sent_once_and_closed_by_the_team(): void
    {
        $order = $this->order();
        $delivered = $this->order(extra: ['stage' => 'delivered']);
        $other = $this->order('bob@example.com');
        $this->postJson("/api/account/orders/{$order->reference}/cancel")->assertUnauthorized();
        $this->signIn();

        $this->postJson("/api/account/orders/{$other->reference}/cancel")->assertNotFound();
        $this->postJson("/api/account/orders/{$delivered->reference}/cancel")->assertStatus(409);
        $this->postJson("/api/account/orders/{$order->reference}/cancel", ['reason' => 'Changed my mind'])->assertOk();
        $this->postJson("/api/account/orders/{$order->reference}/cancel")->assertStatus(409);
        Notification::assertSentTimes(CancellationRequested::class, 2); // team and customer
        $this->assertSame('Changed my mind', $order->refresh()->cancel_reason);
        $this->assertSame('paid', $order->status); // refunds are made in Stripe, by the team

        foreach ([true, false] as $forCustomer) {
            $this->assertStringContainsString('Changed my mind', (string) (new CancellationRequested($order, $forCustomer))->toMail(new AnonymousNotifiable)->render());
        }

        $this->app['auth']->forgetGuards();
        $this->actingAs(User::factory()->create(['role_id' => 0]), 'web');
        $this->getJson('/api/admin/notifications')->assertJsonFragment(['label' => 'Cancellation request '.$order->reference]);
        $this->postJson("/api/admin/orders/{$order->id}/cancellation/close")->assertNoContent();
        $this->postJson("/api/admin/orders/{$order->id}/cancellation/close")->assertStatus(409);
    }

    public function test_only_five_codes_an_hour_work_for_one_address(): void
    {
        $this->order();
        for ($i = 0; $i < 6; $i++) {
            $this->travel(2)->minutes(); // past the per-minute limit
            $this->postJson('/api/account/code', ['email' => 'ada@example.com'])->assertOk();
        }
        Notification::assertSentTimes(AccountCode::class, 5);
        // The sixth request replaced the code with one nobody has.
        $this->postJson('/api/account/login', ['code' => $this->sentCode()])->assertUnprocessable();
    }
}
