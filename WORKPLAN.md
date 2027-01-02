# LegiTech.io — React + Laravel rebuild

Goal: the same site, with the same content and the same look (the design in `legacy-static/`), rebuilt as a React SPA (shadcn/ui) backed by a Laravel JSON API, with a React + shadcn admin panel to manage content and enquiries.

## Layout

```
legitech-new/
  legacy-static/   old static site, kept as the design + content reference
  frontend/        Vite + React 19 + TypeScript + Tailwind v4 + shadcn/ui + react-router
  backend/         Laravel + MySQL (XAMPP), session-auth admin API
```

## Decisions

- **Admin: React + shadcn at `/admin`, in the same app (lazy-loaded).** Laravel session login, with no Filament and no Sanctum.
- **Design fidelity: the original `style.css` is reused, scoped under `.site`**, and the JSX reproduces the original markup. shadcn supplies the interactive parts (Button, Accordion, Select, Input, Textarea, Label).
- **Public API is read-only except `POST /api/enquiries` and `POST /api/checkout`** (plus Stripe's signed `POST /api/stripe/webhook`), so it needs no API tokens. Both form endpoints are validated and rate limited.
- **Content in MySQL, seeded from the legacy pages**, so the first run shows exactly today's content.
- **Work-page mockup visuals stay as React components**, picked by the concept's `slug`. They are bespoke markup, not content.
- **Contact form now really sends.** It saves to the DB and emails the team. Copy/download of the brief stays as a bonus. Privacy page copy must be updated to match.

## Data model

| Table | Fields |
|---|---|
| services | slug, number, name, hero_title, intro, heading, body, features (json), deliverables (json), related_slugs (json), sort_order, is_published |
| insights | slug, category, read_minutes, title, intro, teaser_art, cover_image, sections (json: heading, body), published_at |
| work_concepts | slug, tags, title, summary, opportunity, includes (json), sort_order |
| industries | slug, name, summary, service_slug, sort_order |
| team_members | slug, name, role, bio, photo_url, linkedin_url, sort_order, is_published (managed in Admin → Team) |
| enquiries | name, email, company, service, budget, timeline, idea, status (new/contacted/closed), timestamps |
| users | admin logins: role_id (0 = super admin), two_factor_secret (encrypted), two_factor_confirmed_at |
| customers | email, name, company (customer accounts; orders belong to them by `customer_email`) |
| plans | name, description, features (json), monthly_price (null = not set), is_active, sort_order |
| subscriptions | reference, plan_id, plan_name, amount, customer_*, status (Stripe's), stripe_*_id, started_at, current_period_end, cancel_at, ended_at |
| roles | name, permissions (json: module => view/manage) |
| settings | key, value (fields listed in `Setting::FIELDS`) |
| enquiry_notes | enquiry_id, user_id, body |
| media | path, thumb_path, original_name, size, width, height, alt, user_id (Admin → Media library) |
| activity_log | user_id, action, area, subject, fields (names only), created_at |
| pricing_categories, packages, package_features, addons, bundles, orders (+ access_key, stage, due_date, cancel_requested_at, cancel_reason, cancel_closed_at), order_items (+ details), order_updates | see `PRICING-CHECKOUT-PLAN.md` |

## API

```
GET  /api/services            GET /api/services/{slug}
GET  /api/insights            GET /api/insights/{slug}
GET  /api/work-concepts
GET  /api/industries
GET  /api/team
GET  /api/settings            public site settings only
GET  /api/orders/{reference}?key=…   the customer's private order page   POST /api/orders/resend (throttled)   POST /api/orders/{reference}/pay?key=… (orders added by the team)
POST /api/enquiries           throttle 5/min per IP, returns 201
POST /api/subscribe           buy a monthly plan; returns the Stripe Checkout URL

# customer account (session + CSRF, guard `customer`)
GET  /api/account             null when signed out   POST /api/account/code|login|logout   PATCH /api/account/profile
POST /api/account/orders/{reference}/cancel   POST /api/account/subscriptions/{reference}/portal   (Stripe page: card, invoices, cancel)

# admin (session + CSRF; auth required except me, login, two-factor code, forgot/reset password)
GET  /api/admin/me            POST /api/admin/login (throttle 5/min)   POST /api/admin/login/two-factor   POST /api/admin/logout
POST /api/admin/forgot-password   POST /api/admin/reset-password   PATCH /api/admin/profile|password
POST|DELETE /api/admin/two-factor   POST /api/admin/two-factor/confirm
GET  /api/admin/dashboard     GET /api/admin/notifications   GET /api/admin/activity
GET|PUT /api/admin/settings   GET|POST|PUT|DELETE /api/admin/users|roles
GET|POST /api/admin/{type}    GET|PUT|DELETE /api/admin/{type}/{id}   type = services|insights|work-concepts|industries|team
GET|POST /api/admin/enquiries   PUT|PATCH|DELETE /api/admin/enquiries/{id}   GET /api/admin/enquiries/export (CSV)
GET|POST /api/admin/enquiries/{id}/notes   DELETE /api/admin/enquiries/{id}/notes/{note}
GET  /api/admin/orders/export (CSV)   (filters on lists: status, q, from, to, per_page)
```

Pricing (`/api/pricing*`, `/api/admin/pricing/*`), checkout (`/api/checkout*`, `/api/stripe/webhook`) and `/api/admin/orders` are listed in `PRICING-CHECKOUT-PLAN.md`. `GET /sitemap.xml` is served by Laravel too.

## Phases

1. **Scaffold** (done) — move static site to `legacy-static/`, create `frontend/` (Vite, Tailwind, shadcn init + base components) and `backend/` (Laravel, MySQL `legitech` DB).
2. **Backend API** (done) — migrations, models, JSON resources, controllers, routes, enquiry validation + throttle + mail notification. Seeders from legacy content. Feature tests for each endpoint, especially enquiry validation and throttling.
3. **Admin** (done, extended) — admin API and React + shadcn admin. Since then: dashboard, users and roles (Asad, PR #1), site settings, enquiry notes, search and CSV export, password reset, invites, two-factor and an activity log. Next steps (media uploads, editable page text) are in `ADMIN-PLAN.md`.
4. **Frontend shell** (done) — the original stylesheet scoped as `site.css`, header with mobile menu, theme toggle, CTA band, footer, routes, and legacy `.html` redirects.
5. **Frontend pages** (done) — every page, compared pixel by pixel with the original at 1440, 860 and 390px in both themes.
6. **Contact form** (done) — shadcn Input/Select/Textarea, client validation matching server rules, POST to API, status line, show server 422 errors on fields, keep copy/download brief.
7. **SEO + polish** (done) — per-route `<title>`/meta description, 404 page, keep the old `*.html` URLs working through redirects to the new routes, accessibility pass (skip link, focus, ARIA), 1180/900/680px breakpoints, `robots.txt`, `sitemap.xml` and site-wide Open Graph tags.
8. **Deploy** — also `php artisan storage:link` and route `/storage` to Laravel for uploaded images; `npm run build` output served by Apache with an SPA fallback `.htaccess`; Laravel `public/` serving `/api` (the React app serves `/admin`); production `.env`, mail driver, `php artisan optimize`.

9. **Pricing + checkout** (built) — DB-driven packages, add-ons and bundles with admin screens; Stripe Checkout (Klarna via Stripe) and admin orders. Off until Stripe keys are set; cancellation and refund terms are drafted in `legal.tsx` and need a legal check. See `PRICING-CHECKOUT-PLAN.md`.

10. **Customer accounts** (built) — `/account`: emailed-code sign-in, all orders, profile, cancellation requests, and monthly plans as Stripe subscriptions with Stripe's Customer Portal for cancelling, cards and invoices. The six draft plans stay hidden until the owner sets their prices in Admin → Monthly plans; the terms need a legal check.

## Dev commands

```
cd backend  && php artisan serve          # http://127.0.0.1:8000  (API)
cd frontend && npm run dev                # http://localhost:5173  (site + /admin; /api proxied to :8000)
cd backend  && php artisan test
cd frontend && npm run build
```

## Open questions

- Which email address should receive enquiries, and which mail provider in production (SMTP, Postmark, ...)?
- Hosting target: same Apache server for both, or separate (for example Vercel for the frontend and a VPS for Laravel)?
