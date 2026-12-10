<?php

namespace Tests\Feature;

use App\Models\ActivityLog;
use App\Models\Enquiry;
use App\Models\Order;
use App\Models\Role;
use App\Models\Setting;
use App\Models\User;
use App\Notifications\AdminInvited;
use App\Notifications\NewEnquiry;
use App\Support\Totp;
use Illuminate\Auth\Notifications\ResetPassword;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Notifications\AnonymousNotifiable;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Notification;
use Tests\TestCase;

/** Admin plan phases D (settings), E (enquiries and orders) and F (invites, resets, two-factor, activity). */
class AdminExtrasTest extends TestCase
{
    use RefreshDatabase;

    protected $seed = true;

    private function owner(): User
    {
        return User::factory()->create(['role_id' => 0, 'password' => 'correct-horse-battery']);
    }

    private function withRole(array $permissions): User
    {
        return User::factory()->create(['role_id' => Role::create(['name' => 'Role '.uniqid(), 'permissions' => $permissions])->id]);
    }

    private function signIn(User $user): static
    {
        return $this->flushSession()->actingAs($user);
    }

    private function enquiry(array $overrides = []): Enquiry
    {
        return Enquiry::create([
            'name' => 'Ada Lovelace', 'email' => 'ada@example.com', 'company' => 'Analytical Ltd', 'service' => Enquiry::SERVICE_UNSURE,
            'budget' => Enquiry::BUDGETS[0], 'timeline' => Enquiry::TIMELINES[0], 'idea' => 'A booking system for our clinics.', 'status' => 'new', ...$overrides,
        ]);
    }

    public function test_settings_are_admin_only_and_only_public_fields_reach_the_site(): void
    {
        $this->signIn($this->withRole(['enquiries' => 'manage']))->getJson('/api/admin/settings')->assertForbidden();

        $this->signIn($this->owner())->putJson('/api/admin/settings', ['whatsapp' => 'not a number'])
            ->assertUnprocessable()->assertJsonValidationErrors('whatsapp');
        $this->putJson('/api/admin/settings', [
            'enquiry_email' => 'sales@example.com', 'whatsapp' => '+44 7700 900123', 'linkedin_url' => 'https://www.linkedin.com/company/legitech',
        ])->assertOk()->assertJsonPath('data.values.whatsapp', '+44 7700 900123');

        $this->getJson('/api/settings')->assertOk()
            ->assertJsonPath('data.whatsapp', '+44 7700 900123')
            ->assertJsonMissingPath('data.enquiry_email');
    }

    public function test_new_enquiries_are_emailed_to_the_address_in_settings(): void
    {
        Notification::fake();
        Setting::store(['enquiry_email' => 'sales@example.com']);

        $this->postJson('/api/enquiries', [
            'name' => 'Grace Hopper', 'email' => 'grace@example.com', 'service' => Enquiry::SERVICE_UNSURE,
            'budget' => Enquiry::BUDGETS[0], 'timeline' => Enquiry::TIMELINES[0], 'idea' => 'We need a staff portal.',
        ])->assertCreated();

        Notification::assertSentTo(new AnonymousNotifiable, NewEnquiry::class, fn ($n, $channels, $notifiable) => $notifiable->routes['mail'] === 'sales@example.com');
    }

    public function test_enquiries_search_notes_unread_count_and_csv_export(): void
    {
        $match = $this->enquiry();
        $this->enquiry(['name' => 'Someone Else', 'email' => 'other@example.com', 'company' => null, 'idea' => 'An online shop for prints.', 'status' => 'closed']);
        $owner = $this->owner();
        $this->signIn($owner);

        $this->getJson('/api/admin/enquiries?q=analytical')->assertOk()->assertJsonPath('total', 1)->assertJsonPath('data.0.id', $match->id);
        $this->getJson('/api/admin/notifications')->assertJsonPath('unread', 1);

        $noteId = $this->postJson("/api/admin/enquiries/{$match->id}/notes", ['body' => 'Called, sending a proposal on Friday.'])
            ->assertCreated()->assertJsonPath('data.user.name', $owner->name)->json('data.id');
        $this->getJson("/api/admin/enquiries/{$match->id}/notes")->assertJsonCount(1, 'data');
        $this->getJson('/api/admin/enquiries?q=analytical')->assertJsonPath('data.0.notes_count', 1);

        // Another user with enquiry rights can read notes but not delete someone else's.
        $this->signIn($this->withRole(['enquiries' => 'manage']))->deleteJson("/api/admin/enquiries/{$match->id}/notes/{$noteId}")->assertForbidden();
        $this->signIn($owner)->deleteJson("/api/admin/enquiries/{$match->id}/notes/{$noteId}")->assertNoContent();

        $csv = $this->get('/api/admin/enquiries/export?status=new')->assertOk()->streamedContent();
        $this->assertStringStartsWith("\xEF\xBB\xBFID,Received,Name", $csv);
        $this->assertStringContainsString('Ada Lovelace', $csv);
        $this->assertStringNotContainsString('Someone Else', $csv);
    }

    public function test_orders_search_and_csv_export_need_the_orders_module(): void
    {
        Order::create(['item_name' => 'Standard package', 'amount' => 1200, 'customer_name' => 'Ada Lovelace', 'customer_email' => 'ada@example.com', 'company' => '=HYPERLINK("x")']);
        Order::create(['item_name' => 'Logo design', 'amount' => 120, 'customer_name' => 'Grace Hopper', 'customer_email' => 'grace@example.com']);

        $this->signIn($this->withRole(['enquiries' => 'view']))->get('/api/admin/orders/export')->assertForbidden();
        $this->signIn($this->withRole(['orders' => 'view']));
        $this->getJson('/api/admin/orders?q=grace')->assertOk()->assertJsonPath('total', 1);

        $csv = $this->get('/api/admin/orders/export')->assertOk()->streamedContent();
        $this->assertStringContainsString('Grace Hopper', $csv);
        // Text that Excel would run as a formula is neutralised.
        $this->assertStringContainsString("'=HYPERLINK", $csv);
    }

    public function test_an_invited_user_sets_their_own_password(): void
    {
        Notification::fake();
        $this->signIn($this->owner());
        $roleId = Role::create(['name' => 'Sales', 'permissions' => ['enquiries' => 'manage']])->id;

        $this->postJson('/api/admin/users', ['name' => 'Sam', 'email' => 'sam@example.com', 'role_id' => $roleId])
            ->assertUnprocessable()->assertJsonValidationErrors('password');
        $this->postJson('/api/admin/users', ['name' => 'Sam', 'email' => 'sam@example.com', 'role_id' => $roleId, 'invite' => true])->assertOk();

        $sam = User::where('email', 'sam@example.com')->sole();
        $token = null;
        Notification::assertSentTo($sam, AdminInvited::class, function (AdminInvited $n) use (&$token) {
            $token = $n->token;

            return true;
        });

        auth()->logout();
        $this->postJson('/api/admin/reset-password', ['token' => 'wrong-token', 'email' => 'sam@example.com', 'password' => 'a-brand-new-password', 'password_confirmation' => 'a-brand-new-password', 'invite' => true])
            ->assertUnprocessable();
        $this->postJson('/api/admin/reset-password', ['token' => $token, 'email' => 'sam@example.com', 'password' => 'a-brand-new-password', 'password_confirmation' => 'a-brand-new-password', 'invite' => true])
            ->assertOk();
        $this->assertTrue(Hash::check('a-brand-new-password', $sam->fresh()->password));
    }

    public function test_forgotten_passwords_are_reset_by_email_without_revealing_accounts(): void
    {
        Notification::fake();
        $user = $this->owner();

        $known = $this->postJson('/api/admin/forgot-password', ['email' => $user->email])->assertOk()->json('message');
        $unknown = $this->postJson('/api/admin/forgot-password', ['email' => 'nobody@example.com'])->assertOk()->json('message');
        $this->assertSame($known, $unknown);

        $token = null;
        Notification::assertSentTo($user, ResetPassword::class, function (ResetPassword $n) use (&$token, $user) {
            $token = $n->token;

            return str_contains($n->toMail($user)->actionUrl, '/reset-password?token=');
        });
        $this->postJson('/api/admin/reset-password', ['token' => $token, 'email' => $user->email, 'password' => 'another-long-password', 'password_confirmation' => 'another-long-password'])->assertOk();
        $this->postJson('/api/admin/login', ['email' => $user->email, 'password' => 'another-long-password'])->assertOk()->assertJsonPath('data.email', $user->email);
    }

    public function test_two_factor_login_needs_the_authenticator_code(): void
    {
        $user = $this->owner();
        $this->signIn($user);
        $this->postJson('/api/admin/two-factor', ['current_password' => 'wrong'])->assertUnprocessable();
        $secret = $this->postJson('/api/admin/two-factor', ['current_password' => 'correct-horse-battery'])->assertOk()->json('data.secret');
        $this->postJson('/api/admin/two-factor/confirm', ['code' => '000000'])->assertUnprocessable();
        $this->postJson('/api/admin/two-factor/confirm', ['code' => Totp::code($secret)])->assertOk()->assertJsonPath('data.two_factor', true);
        $this->assertNotSame($secret, $user->fresh()->getRawOriginal('two_factor_secret'), 'The secret is stored encrypted.');

        $this->postJson('/api/admin/logout')->assertNoContent();
        $this->postJson('/api/admin/login', ['email' => $user->email, 'password' => 'correct-horse-battery'])
            ->assertOk()->assertJsonPath('two_factor', true)->assertJsonPath('data', null);
        $this->getJson('/api/admin/me')->assertJsonPath('data', null);
        $this->postJson('/api/admin/login/two-factor', ['code' => '123456'])->assertUnprocessable();
        $this->postJson('/api/admin/login/two-factor', ['code' => Totp::code($secret)])->assertOk()->assertJsonPath('data.email', $user->email);
        $this->getJson('/api/admin/me')->assertJsonPath('data.id', $user->id);
    }

    public function test_changes_are_logged_without_their_values(): void
    {
        $owner = $this->owner();
        $this->signIn($owner)->putJson('/api/admin/settings', ['phone' => '+44 20 7946 0000'])->assertOk();
        $this->patchJson('/api/admin/password', ['current_password' => 'correct-horse-battery', 'password' => 'a-different-password', 'password_confirmation' => 'a-different-password'])->assertNoContent();

        $log = ActivityLog::latest('id')->get();
        $this->assertSame(['updated', 'updated'], $log->pluck('action')->all());
        $this->assertSame('password', $log[0]->area);
        $this->assertSame('settings', $log[1]->area);
        $this->assertSame('phone', $log[1]->fields);
        $this->assertStringNotContainsString('a-different-password', $log->toJson());

        $this->getJson('/api/admin/activity')->assertOk()->assertJsonPath('data.0.user.name', $owner->name);
        $this->signIn($this->withRole(['enquiries' => 'manage']))->getJson('/api/admin/activity')->assertForbidden();
    }
}
