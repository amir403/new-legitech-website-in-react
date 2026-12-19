<?php

namespace Tests\Feature;

use App\Models\Product;
use App\Models\User;
use Database\Seeders\ShopSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ShopTest extends TestCase
{
    use RefreshDatabase;

    protected $seed = true;

    private function admin(): static
    {
        return $this->actingAs(User::factory()->create(['role_id' => 0]));
    }

    private function productData(array $overrides = []): array
    {
        return [
            'slug' => 'social-media-kit', 'name' => 'Social media kit', 'category' => 'Social media',
            'summary' => 'Profile and cover images.', 'description' => 'Matching images for every network.',
            'includes' => ['Profile image', 'Cover images'], 'image' => null,
            'brief_fields' => [['label' => 'Company name', 'kind' => 'text', 'required' => true]],
            'options' => [['name' => 'Basic', 'revisions' => '2', 'delivery_time' => '2 – 3 days', 'price' => 30]],
            'is_active' => true, 'is_featured' => false, 'sort_order' => 9,
            ...$overrides,
        ];
    }

    public function test_seeder_is_idempotent_and_keeps_admin_edits(): void
    {
        $this->assertSame(4, Product::count());
        Product::where('slug', 'logo-design')->first()->options()->first()->update(['price' => 45]);

        $this->seed(ShopSeeder::class);

        $this->assertSame(4, Product::count());
        $this->assertEquals(45, Product::where('slug', 'logo-design')->first()->options()->first()->price);
    }

    public function test_shop_lists_active_products_with_options_and_a_price_range(): void
    {
        Product::where('slug', 'letterhead-design')->update(['is_active' => false]);

        $this->getJson('/api/shop')->assertOk()
            ->assertJsonCount(3, 'data')
            ->assertJsonPath('data.0.slug', 'logo-design')
            ->assertJsonPath('data.0.price_display', '£40 – £50')
            ->assertJsonPath('data.0.options.0.name', '3 revisions')
            ->assertJsonPath('data.0.options.0.price', 40)
            ->assertJsonPath('data.0.brief_fields.0.label', 'Company name');

        $this->getJson('/api/shop/letterhead-design')->assertNotFound();
        $this->getJson('/api/shop/logo-design')->assertOk()
            ->assertJsonPath('data.name', 'Logo design')
            ->assertJsonCount(2, 'data.related');
    }

    public function test_admin_endpoints_need_the_shop_module(): void
    {
        $this->getJson('/api/admin/shop/products')->assertUnauthorized();
        $this->actingAs(User::factory()->create(['role_id' => null]))->getJson('/api/admin/shop/products')->assertForbidden();
    }

    public function test_admin_creates_a_product_and_it_shows_in_the_shop(): void
    {
        $this->getJson('/api/shop')->assertJsonCount(4, 'data'); // fills the cache

        $this->admin()->postJson('/api/admin/shop/products', $this->productData())->assertCreated();

        $this->getJson('/api/shop')->assertJsonCount(5, 'data');
        $this->getJson('/api/shop/social-media-kit')->assertOk()->assertJsonPath('data.price_display', '£30');
    }

    public function test_update_keeps_option_ids_and_removes_missing_options(): void
    {
        $product = Product::where('slug', 'logo-design')->first();
        [$first, $second] = $product->options->all();

        $this->admin()->putJson("/api/admin/shop/products/{$product->id}", $this->productData([
            'slug' => 'ignored',
            'options' => [
                ['id' => $second->id, 'name' => '5 revisions', 'revisions' => '5', 'delivery_time' => '5 – 7 days', 'price' => 55],
                ['name' => 'Unlimited', 'revisions' => 'Unlimited', 'delivery_time' => '1 – 2 weeks', 'price' => 90],
            ],
        ]))->assertOk();

        $options = $product->fresh()->options;
        $this->assertSame('logo-design', $product->fresh()->slug);
        $this->assertSame([$second->id, '5 revisions', 55.0], [$options[0]->id, $options[0]->name, (float) $options[0]->price]);
        $this->assertSame('Unlimited', $options[1]->name);
        $this->assertNull($first->fresh());
    }

    public function test_validation(): void
    {
        $this->admin()->postJson('/api/admin/shop/products', $this->productData([
            'slug' => 'logo-design', 'category' => 'Food', 'options' => [],
            'brief_fields' => [['label' => 'X', 'kind' => 'file', 'required' => true]],
            'image' => 'https://evil.test/x.png',
        ]))->assertUnprocessable()->assertJsonValidationErrors(['slug', 'category', 'options', 'brief_fields.0.kind', 'image']);
    }

    public function test_sitemap_lists_shop_products(): void
    {
        $xml = $this->get('/sitemap.xml')->getContent();
        $this->assertStringContainsString('/shop/logo-design</loc>', $xml);
        $this->assertStringContainsString('/shop</loc>', $xml);
    }
}
