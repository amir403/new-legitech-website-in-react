# Shop: work plan

Status: **parts 1 (catalogue) and 2 (buying) built.** Products + options, `/shop`, `/shop/{slug}` with Buy now / Add to cart and the quantity question, shop carts (never mixed with packages), brief questions and the delivery choice at checkout, Stripe lines with quantity, answers shown on the order page, in Admin → Orders and in the team email. Order items store the option and answers in `details` and have a `quantity` column (`item_type` is now a string) instead of separate option columns. Part 3 (discount codes) built too: Admin → Shop → Discount codes, `POST /api/checkout/discount`, a one-off Stripe coupon per order, `used_count` counted on payment. Part 4 (files) built too: customers upload up to 5 brief files (images/PDF, 10 MB) on their order page after payment; the team uploads finished files (25 MB) in Admin → Orders and presses Deliver, which shows them on the order page and emails them (attached up to 20 MB in total, otherwise a link). Part 5 built too: `backend/database/sql/2026_12_shop.sql` (tested: release database.sql + this file on a fresh MariaDB gives the same schema, and `migrate` then has nothing to run), shop, discount and file text in terms and privacy (needs a legal check), and a "From the shop" strip on the home page. Left: part 6, a real Stripe test-mode purchase with a code once keys are set, and the release rebuild when asked. Images: one `image` per product for now (so `Media::USES` can protect it).

## Goal

A store for digital design products that visitors buy straight away: a logo, a brand kit, business card, letterhead and email signature designs, social media kits, and similar. It reuses what checkout already has: Stripe, orders, the private order page (`/order/{reference}?key=…`), order emails, and Admin → Orders with stages and updates. New are the product catalogue, options, quantity, the brief, discount codes, and delivering the final files.

## Client decisions

| # | Topic | Decision |
|---|---|---|
| 1 | Product type | **Digital only.** No shipping, stock or addresses. |
| 2 | Price | **Each product has options, and each option has its own fixed price.** Example: Logo, "3 revisions" £40 and "5 revisions" £50. A card shows the range ("£40 – £50"), and the buyer picks one option. A product with one option is simply a fixed price. |
| 3 | Brief | Company name, colours, card text, tagline, a **sketch / old logo / logo idea image**, and the details a letterhead and email signature need (name, job title, phone, email, website, address, social links). |
| 4 | Quantity | A "Need more than one?" question, **No by default**. Yes shows a quantity field (1–10). Price × quantity. |
| 5 | Discounts | **Discount codes / vouchers managed in the admin.** No VAT for now. |
| 6 | Add-ons | **Keep the pricing-page add-ons as they are, and also create shop products** (Logo, Business card, Letterhead, Email signature, Brand kit…). |
| 7 | Delivery | The customer chooses at checkout: **"Email me the files"** or **"Give me a download link"**. Either way they can **view the finished work** on their order page (previews + download). |

Currency is **GBP (£)** everywhere: prices, discount codes, checkout, Stripe, emails and the admin (confirmed by the client).

## What a customer sees

1. **`/shop`** has a hero, category chips (All, Logo & brand, Print, Digital, Social media) and a product grid. Each card shows an image, name, summary, "from £40" or the range, and the delivery time.
2. **`/shop/{slug}`** is the product page:
   - Images and description.
   - **Option picker** (radio cards: name, revisions, delivery, price).
   - "Need more than one?" (No / Yes → quantity).
   - "What you get", "What we need from you", FAQs, related products.
   - **Buy now** (straight to checkout) and **Add to cart**.
3. **Cart / checkout** (existing `/checkout`):
   - Shop items can be combined in one order, but **not mixed with packages** (same "one order = one project" rule: adding one kind replaces the other, with the "Removed …" note; the API enforces it).
   - Each line shows the option and quantity; the quantity can be changed there.
   - **Discount code** field with "Apply": shows the discount and the new total.
   - **Brief**: one section per product with that product's questions. The answers are saved on the order.
   - **Delivery choice**: email or download link (radio, required for shop orders).
4. **After payment** (the existing confirmation email and order page), the order page also gets:
   - **"Your brief"**, the answers, plus **upload your sketch / old logo / idea** (images or PDF), protected by the order's private key. Uploading here after payment, not at checkout, means strangers cannot upload files without paying.
   - **"Your files"**: when the team delivers, previews (images) and download buttons appear here.
5. The header gets a **Shop** link, the home page a "From the shop" strip, and the sitemap lists the products.

## Data model

New tables:

**`products`**
id, slug (unique), name, category (string 60), summary (255), description (rich text), includes (json list), images (json list of media URLs), brief_fields (json, see below), is_active, is_featured, sort_order, timestamps.

**`product_options`**
id, product_id (fk, cascade), name ("Basic"), revisions (string), delivery_time (string, same format as packages so `Order::estimateDueDate` works), price (decimal 10,2), sort_order.

**`discount_codes`**
id, code (unique, stored upper-case), type (`percent` | `fixed`), value (decimal), applies_to (`all` | `shop` | `packages`), min_order (decimal, nullable), starts_at / ends_at (nullable), max_uses (nullable), used_count, is_active, timestamps.

**`order_files`**
id, order_id (fk, cascade), kind (`brief` = uploaded by the customer, `delivery` = uploaded by the team), path (private disk, `storage/app/private/orders/{id}/…`), original_name, size, mime, user_id (nullable, the team member), created_at.

Changes to existing tables:
- `order_items`: `item_type` enum gains `product`; add `option_id` (nullable), `option_name`, `quantity` (default 1), `unit_amount`; `details` also stores the brief answers.
- `orders`: add `discount_code` (nullable), `discount_amount` (default 0), `delivery_method` (`email` | `link`, nullable), `delivered_at` (nullable).

**Brief fields.** Each product picks from a fixed set of field kinds: `text`, `textarea`, `colours`, `upload_note` (the upload happens on the order page). The admin starts from **presets** and then edits them:
- *Logo*: company name, tagline, colours, style/ideas, "you can upload a sketch or old logo after payment".
- *Business card*: name, job title, phone, email, website, address, text for the back.
- *Letterhead*: company name, address, phone, email, website, registration/VAT number line.
- *Email signature*: name, job title, phone, email, website, social links, banner text.

## Discount codes

- The customer types a code at checkout. `POST /api/checkout/discount` (throttled) checks it and returns the discount for the current cart, for display only.
- `POST /api/checkout` checks the code again on the server and computes the discount from DB prices. The browser's amount is never trusted.
- Stripe: the server creates a **one-off Stripe coupon** for that amount and passes it as `discounts`. The Stripe receipt then shows "Discount (CODE) −£x", and the order stores `discount_code` / `discount_amount`.
- `used_count` goes up only when the order is **paid** (webhook), so abandoned checkouts do not use up a code.
- Checks: active, inside its dates, not over `max_uses`, cart over `min_order`, and `applies_to` matches (shop or packages). A percent discount is capped at 100%, and the total can never go below £0.50 (Stripe's minimum).

## Delivering the files

- **Admin → Orders → order**: a new "Deliver files" card. The team uploads the final files (images, PDF, ZIP; up to 25 MB each) to the private disk, then clicks **Deliver**. That sets `delivered_at` and the stage `delivered`, and emails the customer:
  - **email** choice: the files are attached (files over ~20 MB in total are sent as links instead, since mail servers reject big attachments), plus a link to the order page;
  - **link** choice: an email with the order page link, where they can view and download.
- The order page shows previews for images (served through a private route that checks the order key) and download buttons for every file.
- The customer's own uploads (sketch, old logo) show in the admin order view, so the team can download them.

## API

```
GET  /api/shop                          active products + options (cached, flushed on save)
GET  /api/shop/{slug}                   one product + related
POST /api/checkout/discount             { code, items } → { discount, total } (throttle 10/min)
POST /api/checkout                      items may be { type:'product', id, option_id, quantity, answers }, plus discount_code, delivery_method
POST /api/orders/{reference}/files?key= customer upload: images/PDF, 10 MB, max 5 files (throttled)
GET  /api/orders/{reference}/files/{file}?key=   view/download (brief and delivered files)

# admin
GET|POST /api/admin/shop/products            GET|PUT|DELETE /api/admin/shop/products/{id}      (options saved with the product)
GET|POST /api/admin/discount-codes           GET|PUT|DELETE /api/admin/discount-codes/{id}
POST /api/admin/orders/{id}/files            DELETE /api/admin/orders/{id}/files/{file}
POST /api/admin/orders/{id}/deliver
GET  /api/admin/orders/{id}/files/{file}
```

New admin modules in `AccessController::MODULES`: `shop` (products) and `discounts`. File delivery is part of `orders`.

## Admin screens

- **Shop → Products**: list + form (name, slug, category, summary, description, images from the Media library, includes, **options table**, **brief fields with presets**, active, featured).
- **Shop → Discount codes**: list (code, discount, uses, valid until, active) + form.
- **Orders**: the order view shows option, quantity, discount, delivery choice, brief answers, customer uploads, and the "Deliver files" card.

## Production (one.com, no migrations)

- Write Laravel migrations as usual for local development and tests.
- Also write **`backend/database/sql/2026_12_shop.sql`**, to import once in phpMyAdmin. It contains the new tables, the `ALTER TABLE` for `orders` / `order_items` (including the enum change), and the starter products. It does not touch existing rows.
- The private disk (`storage/app/private`) is already outside the web root and blocked by `.htaccess`.
- Check one.com's PHP upload limit (`upload_max_filesize`, `post_max_size`); 25 MB files may need it raised in the Control Panel.
- Rebuild the release **only when asked**.

## Legal and copy

- Terms: digital work is made to order. A full refund applies before work starts. Once the customer asks us to start, they may lose the 14-day cancellation right. Also explain how discount codes and delivery work. Needs a legal check.
- Privacy: brief answers and uploaded files are stored with the order. Say how long they are kept.

## Out of scope for version 1

Physical goods, shipping, stock, VAT, customer accounts, reviews, product variants beyond options, gift cards, automatic (instant) downloads without the team delivering.

## Build order

1. **Catalogue**: products + options (migrations, models, seeder with starter products, `GET /api/shop*` + cache, admin API + validation, admin screens), and the `/shop` and `/shop/{slug}` pages, header link, sitemap.
2. **Buying**: cart lines with option + quantity, checkout rules (no mixing with packages), brief fields + presets, delivery choice, Stripe line items with quantity.
3. **Discount codes**: table, admin screen, apply endpoint, Stripe coupon, count on payment.
4. **Files**: customer uploads on the order page, team delivery in the admin, the delivery email (attachments or link), previews and downloads.
5. **One.com SQL file**, terms/privacy text, home "From the shop" strip.
6. **Checks**: feature tests for each part (prices from the DB, discount rules, file access only with the key, no mixing), build, lint, browser at 1180/900/680 px in light and dark, and a full Stripe test-mode purchase with a code.
