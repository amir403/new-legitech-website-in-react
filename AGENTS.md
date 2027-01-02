# Project guidance

## Structure and stack

The LegiTech.io marketing website is being rebuilt from a static site into a React SPA with a Laravel API. See `WORKPLAN.md` for phases and status.

- `frontend/`: Vite, React 19, TypeScript, Tailwind v4, shadcn/ui (radix-nova), react-router (data mode: loaders plus `errorElement`).
  - `src/router.tsx` lists every route, including redirects from the old `*.html` URLs.
  - `src/pages/*` holds one file per route. A page that fetches data exports `loader` plus a default component.
  - `src/components/ui/*` is shadcn-generated. Add components with `npx shadcn@latest add <name>` and avoid hand-editing them.
  - Public pages reproduce the markup and class names of `legacy-static/*.html`. Their look comes from `src/styles/site.css`, the original stylesheet scoped under `.site` and left unlayered so it wins over shadcn utilities. A "shadcn adapters" block at its end styles the shadcn components used there. `components/blocks.tsx` has the shared content grids, `components/demos.tsx` the clickable concept interfaces (Work, service pages; switched off on Home) and `components/habits.tsx` the small things to try on About and Industries. `components/about-parts.tsx` has About’s service shelf and promises, `components/service-parts.tsx` the service pages’ feature picker (its list reaches the contact form as `?need=`) and delivery steps.
  - `src/admin/*` is the admin (lazy-loaded at `/admin`). It uses plain shadcn styling. Its field definitions in `content-types.ts` must match the rules in `backend/app/Http/Controllers/Admin/ContentController.php` (and, for the pricing types, the Form Requests in `backend/app/Http/Requests/Admin/`).
  - `src/lib/api.ts` has the API types and fetch helpers. Keep the types in step with `backend/app/Http/Controllers/Api/*`.
  - shadcn theme tokens live in `src/index.css` (`:root` is light, `.dark` is dark). In `site.css`, accent (cyan) text uses `--brand-text`, which is blue in light mode for contrast.
- `backend/`: Laravel 13 with MySQL (`legitech` database on XAMPP MariaDB). No admin package: the admin is part of the React app.
  - The public JSON API is in `routes/api.php`. It is read-only, except the throttled `POST /api/enquiries` and `POST /api/checkout`, and Stripe's `POST /api/stripe/webhook`.
  - The admin API is in `routes/admin.php`, under `/api/admin` with `web` middleware (session cookie + CSRF via the `XSRF-TOKEN` cookie). There are no tokens and no Sanctum; it relies on the SPA and API sharing an origin.
  - Admins sign in at `/login` (React; `/admin/login` redirects there). Access is per module: a role grants `view` or `manage` per module (`AccessController::MODULES`), checked by the `admin.module` middleware on every route; `users.role_id = 0` is the super admin. Every successful change is recorded by `LogAdminActivity` (field names only).
  - Create a super admin with `php artisan admin:create <email> <name>`; others are invited from Admin → Users. `php artisan admin:reset-2fa <email>` turns off two-factor sign-in for someone who lost their phone.
  - Site settings (enquiry email, contact details, WhatsApp, social links) are in `App\Models\Setting::FIELDS`, edited in Admin → Site settings, and reach the site through `GET /api/settings` (public fields only). Enquiry and order emails go to `Setting::enquiryEmail()`. See `ADMIN-PLAN.md` for what the admin does and what is still to build.
  - Uploaded images (Admin → Media library, `Admin\MediaController`) are re-encoded as WebP on the `public` disk and referenced by root-relative URLs (`/storage/media/…webp`). They need `php artisan storage:link` once per environment; Vite proxies `/storage` to Laravel in dev, and in production the web server must send `/storage` to Laravel's `public/` like `/api`. Columns that may hold an image URL are listed in `Media::USES`, so an image in use cannot be deleted.
  - Pricing (`/api/pricing*`, `/api/admin/pricing/*`) uses API Resources and Form Requests, unlike the content endpoints. `GET /api/pricing` is cached; pricing models flush it on save/delete via `FlushesPricingCache`. Only `is_active` rows are public. See `PRICING-CHECKOUT-PLAN.md`.
  - Customers follow a paid order at `/order/{reference}?key=…` (`Api\OrderController`; no account, the random `access_key` in the emailed link is the proof, so never show it elsewhere). The team sets its stage, due date and updates in Admin → Orders, which emails the customer (`OrderProgress`). Each item keeps a `details` snapshot of what it included when bought. Files (`order_files`) carry an optional `note` from whoever uploaded them; customers can delete their own until the order is delivered. The team's files are hidden from the customer until Deliver, unless `shared` is set ("Show to customer").
  - Orders the team adds in the admin (`source` = `manual`) are paid by the customer from their order page (`POST /api/orders/{reference}/pay`, `Order::canPay()`). Each has one open Stripe page at a time; changing or deleting the order closes it first, and a failed or expired payment leaves the order pending so they can try again. The customer is emailed the link when the order is added (`OrderAdded`, unless the team unticks it). Money received outside Stripe is recorded with “Mark as paid” in Admin → Orders.
  - Customers can also sign in at `/account` with a code emailed to them (no password; `Api\AccountController`, `routes/account.php`, session guard `customer`). They live in `customers`, never in `users`, and own orders by email: always look those up with `Order::ofCustomer()`, which also rejects accented lookalike addresses that MySQL treats as equal. They can request a cancellation; the team refunds in Stripe and closes the request in Admin → Orders.
  - Monthly plans (`plans`, Admin → Monthly plans) are sold on `/pricing` → `/subscribe/{id}` (`POST /api/subscribe`) as Stripe subscriptions. A plan can only be shown once it has a price; price changes reach new subscribers only. `subscriptions` rows are copies of Stripe's state: on every webhook `App\Services\Subscriptions::sync()` re-reads the subscription from Stripe, saves it and emails both sides. Cancelling, cards and invoices are on Stripe's Customer Portal, opened from `/account`; its settings are created by `StripeCheckout::portalUrl()`.
  - Checkout (`POST /api/checkout`, `POST /api/stripe/webhook`) charges each cart item's `min_price` from the DB, never an amount from the browser. The cart itself is only item references in localStorage (`legitech-cart`, `frontend/src/lib/cart.ts`). Orders become paid only through the signature-verified webhook. All Stripe calls go through `App\Services\StripeCheckout`, so tests mock it.
  - Only published content is returned. Each model has a `published` scope; always use it in public endpoints.
  - Seed content lives in `database/seeders/content.json`. It was extracted from `legacy-static/`. The seeder never overwrites admin edits.
- `legacy-static/`: the original static site. It is a read-only reference for design and copy; do not edit it.

## Local development

```
cd backend  && php artisan serve          # http://127.0.0.1:8000  (API)
cd frontend && npm run dev                # http://localhost:5173  (site + /admin; proxies /api to :8000)
```

The PHP CLI is XAMPP's (`D:\xampp\php`, PHP 8.5). `gd` (needed by the media tests), `zip`, `pdo_sqlite` and OPcache are enabled in its `php.ini` (backup before enabling `gd`: `php.ini.bak-gd`). MySQL comes from XAMPP and must be running.

## Editing conventions

- Keep changes focused. Do not add state or data-fetching libraries; use router loaders and `useLoaderData`.
- Set page `<title>` and `<meta name="description">` inside each page component. React 19 hoists them into the head.
- Contact-form options (services, budgets, timelines) come from `GET /api/enquiry-options`, backed by `App\Models\Enquiry`. Never hard-code them in the frontend.
- The theme preference is stored under `legitech-theme` in localStorage. `index.html` applies it before first paint, and the toggle in `site-header.tsx` flips the `dark` class on `<html>`.
- Preserve the skip link, semantic headings, image alternatives, form labels, keyboard access, and `aria-current` on nav links (NavLink sets this).
- Read and write files as UTF-8.

## Verification

- Backend: `cd backend && php artisan test` (feature tests in `tests/Feature/`: `ApiTest`, `AdminApiTest`, `AdminExtrasTest`, `AdminWorkflowTest`, `OrderPageTest`, `AccountTest`, `SubscriptionTest`, `PortalTest`, `PricingApiTest`, `CheckoutTest`, `ShopTest`, `DiscountTest`, `OrderFilesTest`, `SitemapTest`; unit tests in `tests/Unit/`).
- Frontend: `cd frontend && npm run build` (type-check plus build) and `npm run lint`.
- In the browser, check desktop and mobile widths (about 1180px, 900px and 680px), light and dark themes, the mobile menu, and the console for errors. Compare public pages against `legacy-static/` (open it at http://localhost/legitech-new/legacy-static/).
- Report which checks were performed and any behavior that could not be verified.

## Workspace state

This is a Git repository (`main`, pushed to https://github.com/amir403/new-legitech-website-in-react). Commit or push only when asked. `backend/.env` is ignored and holds the Stripe keys.
