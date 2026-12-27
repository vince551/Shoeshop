# Shoeshop

A single-business footwear storefront for one shoe manufacturer and cobbler. Customers can browse ready-made shoes, place order enquiries, request custom-made footwear and submit shoe repair requests.

## Live website

https://shoeshop-rosy.vercel.app

## Stack

- React + Vite storefront
- Vercel hosting and serverless API routes
- Neon PostgreSQL database
- Safaricom Daraja / M-Pesa Express planned for a later payment phase

## Current features

- Responsive footwear catalogue with search and category filters
- Shopping bag with quantity controls, selected shoe sizes/colours and subtotal
- Admin-managed shoe size and colour variants with independent stock counts
- Server-side variant validation and exact stock reservation at checkout
- Database-backed product catalogue
- Order submission with server-side product and price validation
- Custom shoe enquiry submission
- Shoe repair request submission
- Unique references for orders and service requests

## Database migrations

The repository contains ordered migrations `001_shop_settings.sql` through `027_public_endpoint_rate_limits.sql`. A fresh production database must be reviewed against the complete migration history, then brought forward in numerical order. Do not apply only migration 013: later storefront, customer-account, service-quotation, supplier, invoice, and inventory-ledger features depend on earlier migrations.

Before a production migration:
1. Confirm the target is the Shoeshop production Neon project and branch.
2. Take and verify a restorable database backup.
3. Compare the production schema and migration history with migrations 001–027; do not blindly replay migrations already applied.
4. Review each unapplied migration and run it in order using a direct (non-pooled) database connection.
5. Verify product variants, order and service-request history, supplier restocks, invoice/payment ledgers, and inventory movements before opening the storefront.

Migrations 025–026 introduce the supplier receipt inventory ledger and allow a full receipt reversal back to zero. Migration 027 adds persistent per-IP request limits for public checkout, workshop submissions and tracking lookups; apply it before enabling the corresponding rate-limited endpoints in production. Migrations 025–027 have been applied and tested on the isolated `shoeshop-product-variants-qa` branch; this does not mean they have been applied to production. Never run migrations against production without an explicit release approval.

## API and hosting constraints

- Keep the serverless API surface at exactly five route files: `api/admin.js`, `api/order-tracking.js`, `api/orders.js`, `api/products.js`, and `api/requests.js`. Admin resources are dispatched through `api/admin.js`.
- The GitHub Actions build workflow verifies the Vite production build. It is not an end-to-end checkout, authentication, database migration, or live deployment test.
- Customer order history requires a valid Neon Auth customer session. Guest order and service-request tracking uses the matching reference and phone number.
- Checkout and service-request submissions use idempotency keys. Order stock reservation and pricing are enforced server-side.
- Public checkout and workshop submissions are limited to 10 attempts per IP per 15-minute window; public tracking lookups are limited to 30. Limits are persisted in Postgres and keyed with an HMAC using `ADMIN_SESSION_SECRET`.
- M-Pesa / Daraja payment collection is intentionally deferred. Orders are pending enquiries and no online payment is collected in this release.

## Local development

```bash
npm install
npm run dev
```

## Production build

```bash
npm run build
```

## Environment variables

Set `DATABASE_URL` in Vercel Project Settings → Environment Variables. It must be the connection string for the Shoeshop Neon database. Do not commit it to GitHub or expose it in browser code.

## Important launch notes

- The current catalogue contains sample product names, descriptions and prices. Replace these with the business owner's actual products, images, prices and stock before accepting public orders.
- Order submissions are stored as pending enquiries. No payment is collected yet.
- Safaricom Daraja integration will be added after the core shop and order-management workflow is complete.
- Product, variant inventory, order, payment-record and workshop-request management are available in the private admin dashboard.
- Business name, WhatsApp number, email, workshop location, delivery policy and return policy still need the owner's confirmed details.
