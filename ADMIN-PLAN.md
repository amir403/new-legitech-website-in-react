# Admin panel: work plan

Goal: one admin at `/admin` where the owner can run the whole website without a developer. That means editing every piece of text and image, managing enquiries and orders, and controlling who has access.

This plan builds on what already exists. It follows the conventions in `AGENTS.md`: React + shadcn in `frontend/src/admin/`, Laravel session auth, and no admin package. See `WORKPLAN.md` and `PRICING-CHECKOUT-PLAN.md` for the rest of the system.

## 1. What exists today

Updated 11 Dec 2026, after Asad's dashboard/roles work (PR #1) and phases D, E and F.

| Area | Status | Where |
|---|---|---|
| Sign in | Done. `/login` (session + CSRF, throttled), "Keep me signed in", forgot/reset password by email, optional two-factor (authenticator app). | `Admin\AuthController`, `admin/login.tsx`, `admin/password-reset.tsx` |
| Users, roles | Done. Users and Roles & Rights screens; per-module `view`/`manage`; `role_id = 0` is super admin; invite by email. | `Admin\AccessController`, `admin/access.tsx` |
| Dashboard | Done. Counts per area, 7-day enquiries/orders chart, order statuses, recent changes, notifications. | `Admin\DashboardController`, `admin/dashboard.tsx` |
| Enquiries | Done. Add/edit/delete, status, search, date range, CSV export, internal notes, reply by email, "new" badge. | `Admin\EnquiryController`, `admin/enquiries.tsx` |
| Orders | Done. List with search, date range, CSV export, detail with Stripe link and timeline; manual orders. | `Admin\OrderController`, `admin/orders.tsx` |
| Services, Insights, Work concepts, Industries, Team | Generic create / edit / delete with publish toggle and sort order. | `Admin\ContentController`, `admin/content-*.tsx`, `content-types.ts` |
| Pricing packages, add-ons, bundles, categories | Create / edit / delete, price edits. | `Admin\{Package,Addon,Bundle,Category}Controller` |
| Site settings | Done. Enquiry email, contact details, WhatsApp, social links, footer tagline. | `Admin\SettingsController`, `admin/settings.tsx`, `App\Models\Setting` |
| Activity log | Done. Every admin change (field names only), shown on the dashboard and its own screen. | `LogAdminActivity`, `admin/activity.tsx` |
| Media library | Done. Upload JPG/PNG/WebP, stored as WebP in two sizes; used for team photos and insight covers. | `Admin\MediaController`, `admin/media.tsx` |
| Page text | **Hard-coded** in React (see list below). | Phase C |

Text that only a developer can change today:

- `home.tsx`: `principles`, `stack`, `faqs`, plus all hero and section headings
- `about.tsx`: `values`, `promises`, and section copy
- `services.tsx`: the "Start with the problem" `guide`, plus "ways to work"
- `pricing.tsx`: `trust`, `afterOrder`, `pricingFaqs`
- `legal.tsx`: privacy notice and terms
- `contact.tsx`: "What happens next"
- `blocks.tsx`: the 5 process steps
- footer and header text, and the share-image (Open Graph) tags in `index.html`

## 2. Phases

Each phase ships on its own: build, `php artisan test`, `npm run build`, `npm run lint`, a browser check, then a commit.

### Phase A: Dashboard and navigation (small), done

- [x] `GET /api/admin/dashboard` returns counts per area, a 7-day chart, orders by status and recent changes.
- [x] Revenue paid this month and in total (paid orders only), and counts of hidden, draft and scheduled content.
- [x] `admin/dashboard.tsx` is the `/admin` index, with quick links filtered by permission.
- [x] Sidebar grouped into Workspace, Operations, Website content and Pricing.
- [x] "View on site" (or "Preview" for drafts) on every edit screen.

**Done when:** the dashboard numbers match the database. Tested with an empty database and with seed data.

### Phase B: Media library and image uploads (medium, unlocks a lot), done

- [x] Table `media`: path, thumb_path, original_name, size, width, height, alt, user_id.
- [x] `POST /api/admin/media`: JPG, PNG and WebP up to 5 MB (max 8000px). Re-encoded with GD as WebP at up to 1600px and a 600px thumbnail; never enlarged; transparency kept; phone photos turned upright from the EXIF orientation; metadata such as GPS dropped.
- [x] SVG uploads are refused (they can carry scripts). The site's own illustrations stay as files in the code.
- [x] `GET /api/admin/media` (paginated, search), `PATCH` for the description, `DELETE` refused with 409 while the image is used (`Media::USES`).
- [x] Admin **Media library** screen (module `media`): drag-and-drop upload, descriptions, copy link, delete.
- [x] Field kind `image` in `content-types.ts`: pick from the library or upload in a side panel, with a preview. Stores the URL (`/storage/media/…webp`).
- [x] Used for team photos and a new optional insight cover image (shown on cards, the featured article and the article page instead of the illustration).
- [ ] Not done: work concept images (their visuals are bespoke React mockups) and the share image (lives in `index.html`, see phase D).

**Done when:** a team photo can be uploaded from the admin and appears on `/about` in light and dark mode, with correct alt text. Tests cover the upload, a rejected file type, and the size limit.

### Phase C: Editable page content (medium)

Move hard-coded copy into the database so every page section can be edited.

- [ ] Migration `page_blocks`: `id, page, key, data (json), sort_order, updated_at`, unique on (`page`, `key`).
  - Examples: (`home`, `faqs`), (`pricing`, `faqs`), (`about`, `values`), (`services`, `guide`).
- [ ] Seed it from the current arrays, so the site looks the same after the change.
- [ ] `GET /api/pages/{page}` returns all blocks for a page, cached (like `GET /api/pricing`) and flushed on save.
- [ ] Each page loader fetches its blocks. If a block is missing, the page falls back to the current hard-coded copy, so a bad edit never blanks a page.
- [ ] Admin **Pages** screen: choose a page, then edit its blocks with the existing field kinds:
  - FAQ: a list of question + answer
  - values and steps: heading + body + icon, reusing the `sections` editor with `icons: true`
  - hero: eyebrow, heading lines, intro
- [ ] Validation in a Form Request per block shape. Keep `content-types.ts` and the rules in step (see the cross-cutting rule in `CLAUDE.md`).

**Done when:**
- every list in "Text that only a developer can change today" is editable
- an edit shows on the site after a refresh
- a test checks the fallback when a block is missing

### Phase D: Site settings (small), done

- [x] Table `settings` (key/value), cached; the field list lives in `App\Models\Setting::FIELDS`.
- [x] Settings: company name, footer tagline, enquiry email (falls back to `MAIL_ENQUIRIES_TO`), public email, phone, WhatsApp, address, LinkedIn, Instagram, X, Facebook.
- [x] `GET /api/settings` returns public fields only; the footer and contact page use them. The enquiry email stays server-side.
- [x] Admin **Site settings** screen grouped into General, Notifications, Contact and Social (module `settings`).
- [x] A floating WhatsApp button on every page, shown only when a WhatsApp number is set.
- [ ] Not done: site domain and default share image. They live in `index.html` and `robots.txt`, which social crawlers read without running JavaScript, so they cannot come from the API. Change them at deploy time.

**Done when:** changing the enquiry email in the admin changes where the next enquiry notification goes, and a test confirms it.

### Phase E: Better enquiries and orders (small to medium), done

- **Enquiries:**
  - [x] Full brief in the expanded row.
  - [x] Internal notes (`enquiry_notes`: enquiry_id, user_id, body).
  - [x] A "Reply by email" mailto link.
  - [x] Search by name, email or company.
  - [x] CSV export.
  - [x] Unread badge in the sidebar.
- **Orders:**
  - [x] Detail view with customer, items, Stripe payment link and the timeline of status changes.
  - [x] CSV export for the accountant.
  - [x] Refunds stay in the Stripe Dashboard; the order links to the payment there and shows the refunded status that the webhook sets.
- **Both:**
  - [x] Pagination and date-range filters.

**Done when:** notes persist and show who wrote them and when, and the CSV opens correctly in Excel (UTF-8 BOM, £ signs intact).

### Phase F: Users, roles and security (medium), done

- [x] Roles as records instead of fixed names: each role grants `view` or `manage` per module; `role_id = 0` is the super admin (Asad, PR #1).
- [x] `admin.module` middleware on every admin route; the sidebar hides what a role cannot use.
- [x] **Users** screen: add, edit, delete, change role; invite by email (link valid 3 days) instead of setting a password. The super admin cannot be edited or removed.
- [x] Password reset by email (`/forgot-password`, `/reset-password`).
- [x] Two-factor sign-in with an authenticator app (TOTP, no extra package). `php artisan admin:reset-2fa {email}` turns it off for someone who lost their phone.
- [x] Activity log (`activity_log`: user, action, area, subject, field names; never values), on the dashboard and at `/admin/activity` (module `activity`).
- [ ] Not done: deactivating a user without deleting them, and recovery codes for two-factor.

**Done when:** tests show each role is refused (403) outside its area, including the API and not only the sidebar.

### Phase G: Editing comfort (small), done

- [x] Bold, links and lists (limited Markdown) for insight sections and the service body, rendered as React elements by `components/rich-text.tsx`.
- [x] "Preview" for drafts: `?preview` on a service or article page loads it from `/api/admin/preview/{type}/{slug}` (admins only, noindex).
- [x] "Scheduled · date" badge in the insights list.
- [x] Search title and description (with counters) on services and insights. Per-page SEO for fixed pages waits for phase C; the share image stays in `index.html`.
- [x] Drag-to-reorder (or arrow keys) for services, work concepts, industries and team (`POST /api/admin/{type}/reorder`).
- [x] Duplicate a row ("Copy", which starts hidden).
- [x] Pricing categories editable (Asad, PR #1).
- [x] An unsaved-changes warning when leaving a form.

## 3. Suggested order

Done: B, D, E, F, and most of A. Next:

1. **A: the rest.** Revenue and draft counts on the dashboard, quick links.
2. **C: Editable pages.** The largest piece; do it once the site copy is settled.
3. **G: Comfort.** Ongoing.

## 4. Conventions for every phase

- Backend:
  - one controller per area under `App\Http\Controllers\Admin`
  - a Form Request for anything beyond simple rules
  - routes in `routes/admin.php` inside the `auth` group
- Frontend:
  - one file per screen in `frontend/src/admin/`, lazy-loaded through `admin/routes.tsx`
  - plain shadcn components
  - no new state library: use router loaders and actions
- Public data:
  - cache it and flush on save (as pricing does)
  - only published rows reach public endpoints
- Tests:
  - a feature test per endpoint in `backend/tests/Feature/` (auth required, validation, the happy path)
  - role checks once Phase F lands
- Docs: update `AGENTS.md`, `WORKPLAN.md` and this file when a phase is done.
- Deploy: each new migration needs `php artisan migrate` on the server, and new seed data needs `php artisan db:seed`, which never overwrites admin edits.

## 5. Open questions

- Who besides the owner will use the admin, and which roles do they need?
- Images: is the server's own storage fine, or should files go to S3 or Cloudflare R2?
- Rich text: is Markdown-style formatting enough, or is a full visual editor wanted?
- Should enquiry and order emails also go to the admin users, and to which of them?
- Is two-factor authentication required for owners from day one?
