<?php

namespace Tests\Feature;

use App\Models\Order;
use App\Models\Package;
use App\Models\Role;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class PortalTest extends TestCase
{
    use RefreshDatabase;

    public function test_permissions_apply_to_direct_api_requests(): void
    {
        $this->getJson('/api/admin/dashboard')->assertUnauthorized();
        $viewer = User::factory()->create(['role_id' => Role::create([
            'name' => 'Content viewer', 'permissions' => ['services' => 'view'],
        ])->id]);
        $this->actingAs($viewer);
        $this->getJson('/api/admin/dashboard')->assertOk();
        $this->getJson('/api/admin/services')->assertOk();
        $this->postJson('/api/admin/services')->assertForbidden();
        $this->getJson('/api/admin/users')->assertForbidden();
        $this->getJson('/api/admin/reference/pricing-bundles')->assertForbidden();
    }

    public function test_admin_can_manage_users_and_roles_without_granting_super_admin(): void
    {
        $admin = User::factory()->create(['role_id' => 0]);
        $this->actingAs($admin);
        $roleId = $this->postJson('/api/admin/roles', [
            'name' => 'Editor', 'permissions' => ['services' => 'manage'],
        ])->assertOk()->json('data.id');
        $details = ['name' => 'Editor', 'email' => 'editor@example.com', 'password' => 'some-long-password'];
        $this->postJson('/api/admin/users', [...$details, 'role_id' => 0])
            ->assertUnprocessable()->assertJsonValidationErrors('role_id');
        $userId = $this->postJson('/api/admin/users', [...$details, 'role_id' => $roleId])
            ->assertOk()->assertJsonPath('data.role_id', $roleId)->json('data.id');
        $this->putJson('/api/admin/users/'.$userId, ['name' => 'Updated Editor', 'email' => $details['email'], 'role_id' => $roleId])
            ->assertOk()->assertJsonPath('data.id', $userId);
        $this->deleteJson('/api/admin/users/'.$admin->id)->assertForbidden();
        $this->deleteJson('/api/admin/roles/'.$roleId)->assertConflict();
        $this->deleteJson('/api/admin/users/'.$userId)->assertNoContent();
        $this->deleteJson('/api/admin/roles/'.$roleId)->assertNoContent();
    }

    public function test_account_changes_require_the_current_password(): void
    {
        $user = User::factory()->create(['password' => 'original-password']);
        $this->actingAs($user);
        $profile = ['name' => 'Updated Name', 'email' => 'updated@example.com'];
        $this->patchJson('/api/admin/profile', [...$profile, 'current_password' => 'incorrect'])
            ->assertUnprocessable()->assertJsonValidationErrors('current_password');
        $this->patchJson('/api/admin/profile', [...$profile, 'current_password' => 'original-password'])
            ->assertOk()->assertJsonPath('data.email', $profile['email']);
        $this->patchJson('/api/admin/password', [
            'current_password' => 'original-password',
            'password' => 'updated-password',
            'password_confirmation' => 'updated-password',
        ])->assertNoContent();
        $this->assertTrue(Hash::check('updated-password', $user->fresh()->password));
        $this->getJson('/api/admin/dashboard')->assertOk();
    }

    public function test_manual_orders_can_be_managed_without_modifying_stripe_orders(): void
    {
        $this->seed();
        $this->actingAs(User::factory()->create(['role_id' => 0]));
        $package = Package::active()->firstOrFail();
        $details = [
            'customer_name' => 'Manual Customer', 'customer_email' => 'customer@example.com',
            'items' => [['type' => 'package', 'id' => $package->id]],
        ];
        $orderId = $this->postJson('/api/admin/orders', [...$details, 'status' => 'paid', 'amount' => '0.01'])
            ->assertCreated()->assertJsonPath('data.status', 'pending')->assertJsonPath('data.amount', $package->min_price)
            ->json('data.id');
        $order = Order::findOrFail($orderId);
        $this->putJson('/api/admin/orders/'.$orderId, [...$details, 'customer_name' => 'Updated'])
            ->assertOk()->assertJsonPath('data.customer_name', 'Updated');
        $order->forceFill(['source' => 'stripe'])->save();
        $this->deleteJson('/api/admin/orders/'.$orderId)->assertConflict();
        $this->putJson('/api/admin/orders/'.$orderId, $details)->assertConflict();
        $order->forceFill(['source' => 'manual'])->save();
        $this->deleteJson('/api/admin/orders/'.$orderId)->assertNoContent();
        $this->assertDatabaseMissing('order_items', ['order_id' => $orderId]);
    }
}
