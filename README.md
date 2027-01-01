# ShoeShop

ShoeShop is a footwear storefront and approved-seller marketplace. Customers can browse footwear, place orders, request custom-made shoes and submit repair enquiries. Approved independent sellers can list products under paid listing plans or subscriptions.

## Stack

- React + Vite storefront
- Vercel hosting and serverless API routes
- Neon PostgreSQL database
- Neon Auth for customer and seller accounts
- Manual M-Pesa transaction-reference verification; Daraja/STK Push is not enabled

## Marketplace model

- Sellers apply and must be approved by the administrator before listing products.
- Sellers pay ShoeShop for listing access through per-product listing fees or time-limited subscriptions.
- Listing and subscription payments go to ShoeShop's configured M-Pesa number and are manually verified by the administrator.
- Customers pay each marketplace seller directly using that seller's registered M-Pesa number.
- Sellers confirm receipt after checking their own M-Pesa account and recording the transaction reference.
- ShoeShop does not collect, hold, split, deduct commission from, or pay out sellers' product-sale money.
- Sellers arrange delivery for their own products and manage their seller-order fulfilment.
- Expired subscription-backed listings are hidden until the seller renews. Product records and order history are retained.

## Storefront and operations

- Responsive product catalogue with search and category filters
- Shopping bag, product variants, stock checks and server-side stock reservation
- Customer accounts, order history and reference-based order tracking
- Seller applications, seller profiles, public seller storefronts and M-Pesa payment details
- Seller product submissions, administrator review and approval
- Seller subscriptions, per-product listing packages, time-limited offers and manual M-Pesa verification
- Seller order management, direct payment confirmation, delivery/collection choices and sales reports
- Verified product reviews, seller responses and customer/seller messaging
- Marketplace campaigns with seller nominations and checkout-enforced discounts
- Marketplace administration, customer support inbox and append-only admin audit trail
- Custom shoe and repair requests
- Admin-managed products, inventory, orders, workshop requests and shop settings

## Database migrations

The repository contains ordered migrations `001_shop_settings.sql` through `065_validate_seller_delivery_areas.sql`. Migration files are split between `db/migrations/` and `migrations/`. Review the live Neon schema before applying any migration; never blindly replay migrations that may already be present.

Production Neon `main` contains migrations 044–047 (direct seller payments, seller payment profiles, variant-level prices and administrator notifications) and migration 048 (safe table-first notification trigger dispatch). Migrations 049–065 have also been applied to production Neon `main` and verified.

The later migrations add:
- Marketplace administrator audit logging.
- Time-limited listing-plan offers and database-enforced subscription product limits.
- Product variant inventory-total synchronization and public seller storefront slugs.
- Product photo galleries, verified product reviews and seller review responses.
- Customer/seller conversations, messaging and administrator support escalation.
- Campaign management and campaign discounts enforced during checkout.
- Payment-gated seller fulfilment transitions.
- Seller delivery settings, shipment tracking, checkout delivery/collection choices and delivery-area validation.

Migration 052 reconciled the parent stock total for one existing variant-based product with the sum of its variant stock. The post-migration check found no remaining variant-stock mismatches.

## M-Pesa handling

ShoeShop's seller listing/subscription payments are separate from customer purchases. Sellers send their plan payment to the ShoeShop M-Pesa number shown in the seller dashboard and submit the transaction code for administrator verification. This is a manual Send Money workflow, not an STK Push.

For marketplace purchases, the customer pays the seller directly. Seller payment confirmation is recorded in the seller's dashboard; ShoeShop never holds the seller's product-sale funds.

## API routes

- `api/admin.js` — admin resource dispatcher
- `api/messages.js` — customer/seller marketplace messaging
- `api/order-tracking.js` — customer order and service tracking
- `api/orders.js` — customer checkout
- `api/products.js` — public product catalogue
- `api/requests.js` — custom shoe and repair requests
- `api/reviews.js` — verified product reviews
- `api/sellers.js` — seller account, listings, subscriptions and seller orders
- `api/storefront.js` — seller storefront data
- `api/storefronts.js` — public seller storefront discovery

## Local development

```bash
npm install
npm run dev
npm run build
```

Set `DATABASE_URL` and the required authentication/admin secrets in Vercel Project Settings. Never commit credentials or expose them in browser code.
