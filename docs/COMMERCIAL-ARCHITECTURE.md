# BANK MIDYA — Commercial Architecture

## Product decisions
- Audience: all users.
- Billing: monthly and annual subscriptions, paid in Iranian toman.
- Public search results: only complete, source-backed, reviewed and approved records.
- Language and UI: Persian, RTL.
- Preserve the existing BANK MIDYA visual identity and search workflows.

## Current baseline (2026-12-27)
- Public site: https://midyatamri2-droid.github.io/bank-midya/
- Repository: midyatamri2-droid/bank-midya, default branch main.
- Current implementation is a static GitHub Pages site.
- Visitor login is localStorage-only; it is not authentication.
- Admin records are stored in the administrator's browser localStorage; they are not shared.
- There is no authoritative server-side subscription or payment verification.
- Therefore the current site must not be presented as a paid-membership product yet.

## Target architecture
1. Web frontend
   - Persian RTL responsive web app.
   - Public landing page, search interface, account area, subscription page.
   - Admin workspace separated from customer-facing routes.
2. Backend API
   - Server-side authentication and authorization.
   - Search endpoints enforce active subscription status for premium data.
   - Admin-only endpoints for catalog editing, review, approval and audit.
   - Payment initiation and signed server-side payment callback verification.
3. Relational database
   - PostgreSQL as the source of truth.
   - Never trust subscription status, prices, user roles, or payment success values supplied by the browser.
4. Authentication
   - Phone-based sign-in with one-time verification code.
   - Store normalized phone numbers; rate-limit OTP requests and attempts.
   - Admin roles assigned server-side only.
5. Subscription lifecycle
   - Plans: monthly and annual.
   - Subscription states: pending, active, expired, canceled, refunded.
   - Store start/end timestamps, plan, price snapshot, payment reference and gateway reference.
   - Activate only after server verifies the payment with the gateway.
   - Expired subscriptions lose premium access automatically.
6. Payment gateway
   - Implement behind a provider adapter.
   - Select and configure the Iranian payment provider only after the owner has a merchant account and credentials.
   - Never place merchant secrets in frontend code or the public repository.
7. Verified catalog workflow
   - Draft -> needs_review -> approved -> archived.
   - Required evidence: source name, source URL or document reference, reviewer, review timestamp, dimensions/part number, category and fitment context as applicable.
   - Only approved records with all required fields may appear as authoritative search results.
   - Keep an audit trail for edits and approvals.
   - Conflicting sources or incomplete vehicle fitment remain unpublished.
8. Admin dashboard
   - Manage users, plans, subscriptions, payments, catalog records, sources and review queue.
   - CSV/JSON import with validation, duplicate detection and rollback.
   - Export and backups.
9. Security and operations
   - Row-level access policies or equivalent server-side authorization.
   - Rate limits, input validation, audit logs, backups and error monitoring.
   - Do not expose private customer data or payment credentials.
   - Search responses must not leak unpublished or premium records to anonymous users.

## Initial relational data model
- users(id, phone_e164, display_name, role, created_at, status)
- plans(id, code, name, duration_days, price_irr, is_active)
- subscriptions(id, user_id, plan_id, status, starts_at, ends_at, created_at)
- payments(id, user_id, subscription_id, gateway, amount_irr, status, authority, reference, verified_at, created_at)
- catalog_records(id, category, part_name, manufacturer_code, d_mm, D_mm, B_mm, vehicle_id, fitment_notes, status, created_at, updated_at)
- vehicles(id, make, model, generation, year_from, year_to, engine, market)
- sources(id, catalog_record_id, source_name, source_url, document_reference, evidence_notes, reviewed_by, reviewed_at)
- catalog_audit(id, record_id, actor_id, action, before_json, after_json, created_at)

## Delivery phases
1. Stabilize and back up the existing static site and catalog.
2. Provision production database, backend hosting and authentication.
3. Migrate catalog into normalized tables; deduplicate and validate.
4. Build admin review and approval workflow.
5. Build customer accounts and subscription enforcement.
6. Integrate the selected Iranian payment gateway and verify callbacks server-side.
7. Security, payment, expiry, access-control and search acceptance tests.
8. Launch only after verified catalog and payment flows pass tests.

## Launch blockers / owner-provided items
- Choose/approve backend hosting and database provider.
- Choose the payment gateway and provide merchant onboarding/credentials through its secure dashboard, never in chat or source code.
- Confirm whether SMS OTP provider credentials are available.
- Confirm final subscription prices before enabling checkout.
- Review and approve technical source material for catalog records.

## Non-negotiable acceptance criteria
- A user cannot gain premium access by editing browser storage or calling an API directly.
- A payment is not activated from a browser redirect alone; the server verifies it with the gateway.
- Expired/refunded subscriptions cannot query premium records.
- Unreviewed, incomplete or conflicting records never appear as verified answers.
- Admin actions are authenticated and audited.
- Backups and restore procedure are tested before public paid launch.
