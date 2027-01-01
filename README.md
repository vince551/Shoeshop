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
- Seller applications, seller profiles and M-Pesa payment details
- Seller product submissions, administrator review and approval
- Seller subscriptions, per-product listing packages and manual M-Pesa verification
- Seller order management, direct payment confirmation and sales reports
- Marketplace administration for seller approval, listing plans, listing payments, product review and seller fulfilment
- Custom shoe and repair requests
- Admin-managed products, inventory, orders, workshop requests and shop settings

## Database migrations

The repository contains ordered migrations `001_shop_settings.sql` through `048_fix_marketplace_notification_trigger_dispatch.sql`. Review the live Neon schema before applying any migration; never blindly replay migrations that may already be present.

The production Neon `main` branch has been inspected and currently contains the schema objects introduced by migrations 044–047, including direct seller-order payment fields, seller payment profiles, variant-level prices and the marketplace administrator notification centre.

Migration 044:
- Adds a seller M-Pesa payment number.
- Adds payment status, transaction reference and confirmation timestamp to each seller order.
- Adds a customer notification status for seller payment confirmation.
- Disables the old marketplace commission and seller-payout triggers. Historical commission and payout tables are retained; they are no longer part of the active seller payment flow.

Migration 048:
- Replaces notification trigger functions with table-first dispatch.
- Prevents a trigger fired by one table from reading `OLD`/`NEW` fields that belong to a different table.
- Repairs the current production issue where product and seller operations can fail while the administrator notification trigger evaluates a field that does not exist on that table.

Migration 048 has been applied to the production Neon `main` branch after successful testing on the isolated QA branch. Both notification functions and all ten attached triggers were verified after deployment. Vercel runtime logs showed no new runtime errors in the first hour after the repair.

## M-Pesa handling

ShoeShop's seller listing/subscription payments are separate from customer purchases. Sellers send their plan payment to the ShoeShop M-Pesa number shown in the seller dashboard and submit the transaction code for administrator verification. This is a manual Send Money workflow, not an STK Push.

For marketplace purchases, the customer pays the seller directly. Seller payment confirmation is recorded in the seller's dashboard; ShoeShop never holds the seller's product-sale funds.

## API routes

- `api/admin.js` — admin resource dispatcher
- `api/order-tracking.js` — customer order and service tracking
- `api/orders.js` — customer checkout
- `api/products.js` — public product catalogue
- `api/requests.js` — custom shoe and repair requests
- `api/sellers.js` — seller account, listings, subscriptions and seller orders

## Local development

```bash
npm install
npm run dev
npm run build
```

Set `DATABASE_URL` and the required authentication/admin secrets in Vercel Project Settings. Never commit credentials or expose them in browser code.
