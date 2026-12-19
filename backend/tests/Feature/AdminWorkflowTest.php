<?php

namespace Tests\Feature;

use App\Models\Insight;
use App\Models\Order;
use App\Models\Role;
use App\Models\Service;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/** Admin plan phases A (dashboard) and G (reorder, draft preview, SEO fields). */
class AdminWorkflowTest extends TestCase
{
    use RefreshDatabase;

    protected $seed = true;

    private function signIn(array|int $permissions): static
    {
        $role = is_int($permissions) ? $permissions : Role::create(['name' => 'Role '.uniqid(), 'permissions' => $permissions])->id;

        return $this->flushSession()->actingAs(User::factory()->create(['role_id' => $role]));
    }

    public function test_dragging_saves_the_new_order(): void
    {
        $ids = Service::orderBy('sort_order')->pluck('id')->all();
        $reversed = array_reverse($ids);

        $this->signIn(['services' => 'view'])->postJson('/api/admin/services/reorder', ['ids' => $reversed])->assertForbidden();
        $this->signIn(['services' => 'manage'])->postJson('/api/admin/services/reorder', ['ids' => [999999]])->assertUnprocessable();
        $this->postJson('/api/admin/services/reorder', ['ids' => $reversed])->assertNoContent();

        $this->assertSame($reversed, Service::orderBy('sort_order')->pluck('id')->all());
        $this->assertSame(1, Service::find($reversed[0])->sort_order);
        // Insights follow their publish date, so they can't be dragged.
        $this->signIn(0)->postJson('/api/admin/insights/reorder', ['ids' => [Insight::first()->id]])->assertNotFound();
    }

    public function test_drafts_can_be_previewed_only_by_admins(): void
    {
        $service = Service::first();
        $service->update(['is_published' => false]);
        $draft = Insight::first();
        $draft->update(['published_at' => null, 'seo_title' => 'Search title']);

        $this->getJson('/api/services/'.$service->slug)->assertNotFound();
        $this->getJson('/api/admin/preview/services/'.$service->slug)->assertUnauthorized();
        $this->signIn(['insights' => 'view'])->getJson('/api/admin/preview/services/'.$service->slug)->assertForbidden();
        $this->getJson('/api/admin/preview/insights/'.$draft->slug)->assertOk()->assertJsonPath('data.seo_title', 'Search title');
        $this->signIn(['services' => 'view'])->getJson('/api/admin/preview/services/'.$service->slug)
            ->assertOk()->assertJsonPath('data.slug', $service->slug)->assertJsonStructure(['data' => ['related', 'number']]);
    }

    public function test_seo_fields_are_validated_and_public(): void
    {
        $service = Service::first();
        $payload = fn (array $seo) => [...$service->only(['icon', 'name', 'summary', 'hero_title', 'heading', 'body', 'features', 'deliverables', 'related_slugs', 'sort_order', 'is_published']), ...$seo];

        $this->signIn(0)->putJson('/api/admin/services/'.$service->id, $payload(['seo_title' => str_repeat('a', 71)]))
            ->assertUnprocessable()->assertJsonValidationErrors('seo_title');
        $this->putJson('/api/admin/services/'.$service->id, $payload(['seo_title' => 'Apps that ship', 'seo_description' => 'We build them.']))->assertOk();

        $this->getJson('/api/services/'.$service->slug)->assertJsonPath('data.seo_title', 'Apps that ship')->assertJsonPath('data.seo_description', 'We build them.');
    }

    public function test_dashboard_shows_revenue_and_drafts_by_permission(): void
    {
        Order::create(['item_name' => 'Starter', 'amount' => 1200, 'currency' => 'gbp', 'customer_name' => 'A', 'customer_email' => 'a@example.com', 'status' => 'paid', 'paid_at' => now()]);
        Order::create(['item_name' => 'Old', 'amount' => 300, 'currency' => 'gbp', 'customer_name' => 'B', 'customer_email' => 'b@example.com', 'status' => 'paid', 'paid_at' => now()->subMonths(2)]);
        Order::create(['item_name' => 'Unpaid', 'amount' => 999, 'currency' => 'gbp', 'customer_name' => 'C', 'customer_email' => 'c@example.com', 'status' => 'pending']);
        Service::first()->update(['is_published' => false]);

        $this->signIn(0)->getJson('/api/admin/dashboard')->assertOk()
            ->assertJsonPath('revenue.total', 1500)->assertJsonPath('revenue.orders', 2)
            ->assertJsonFragment(['module' => 'services', 'value' => 1, 'note' => 'hidden'])
            // Both paid orders are still at "received", so both are work in progress; the old one is not overdue without a due date.
            ->assertJsonPath('inProgress.count', 2)->assertJsonPath('inProgress.items.0.stage', 'Order received');
        // Without the orders module there is no revenue or order work, and only drafts the user may open.
        $this->signIn(['team' => 'view'])->getJson('/api/admin/dashboard')->assertJsonPath('revenue', null)->assertJsonPath('drafts', [])
            ->assertJsonPath('inProgress', null)->assertJsonPath('newEnquiries', null);
    }
}
