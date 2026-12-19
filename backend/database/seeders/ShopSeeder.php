<?php

namespace Database\Seeders;

use App\Models\Product;
use Illuminate\Database\Seeder;

/** Starter shop products. firstOrCreate by slug: options are only written for new products, so admin edits are kept. */
class ShopSeeder extends Seeder
{
    public function run(): void
    {
        $products = [
            ['logo-design', 'Logo design', 'Logo & brand', 'Logo', 'A distinctive logo for your business, ready for web and print.',
                "We sketch ideas from your brief, refine the one you like best and hand over every file you need.\n\nYou can send us a sketch, your old logo or any idea you have after payment.",
                ['Initial concepts based on your brief', 'Full-colour, black and white versions', 'PNG, SVG and PDF files', 'Full ownership of the final design'],
                [['3 revisions', '3', '3 – 5 days', 40], ['5 revisions', '5', '5 – 7 days', 50]], true],
            ['business-card-design', 'Business card design', 'Print', 'Business card', 'A print-ready business card that matches your brand.',
                'Front and back designs with your details, set up for any printer.',
                ['Front and back design', 'Print-ready PDF with bleed', 'Editable source file'],
                [['Single-sided', '2', '2 – 3 days', 25], ['Double-sided', '3', '3 – 4 days', 35]], true],
            ['letterhead-design', 'Letterhead design', 'Print', 'Letterhead', 'A branded letterhead for letters, quotes and invoices.',
                'A clean letterhead with your logo and details, as a print-ready PDF and an editable Word template.',
                ['Print-ready PDF', 'Editable Word template', 'Matching continuation page'],
                [['Standard', '2', '2 – 3 days', 30]], false],
            ['email-signature-design', 'Email signature design', 'Digital', 'Email signature', 'A professional HTML email signature that works in Gmail and Outlook.',
                'A signature with your photo or logo, contact details and social links, with simple install steps.',
                ['HTML signature', 'Works in Gmail, Outlook and Apple Mail', 'Install guide'],
                [['One person', '2', '1 – 2 days', 20], ['Up to 5 people', '2', '2 – 3 days', 45]], false],
        ];

        foreach ($products as $i => [$slug, $name, $category, $preset, $summary, $description, $includes, $options, $featured]) {
            $product = Product::firstOrCreate(['slug' => $slug], [
                'name' => $name, 'category' => $category, 'summary' => $summary, 'description' => $description,
                'includes' => $includes, 'brief_fields' => Product::preset($preset),
                'is_active' => true, 'is_featured' => $featured, 'sort_order' => $i + 1,
            ]);
            if ($product->wasRecentlyCreated) {
                foreach ($options as $j => [$option, $revisions, $delivery, $price]) {
                    $product->options()->create(['name' => $option, 'revisions' => $revisions, 'delivery_time' => $delivery, 'price' => $price, 'sort_order' => $j + 1]);
                }
            }
        }
    }
}
