# Multi-vendor marketplace development

## Branch and safety
- Development branch: `marketplace/multivendor-commission`
- Production branch `main` is unchanged.
- Do not merge or deploy until the marketplace has passed review and staging tests.

## New pages
- `/seller.html`: seller sign-in, seller application, listing-plan payments (pay-per-product or subscriptions), product submissions, earnings and payout requests.
- `/marketplace-admin.html`: admin-only seller, listing payment, product approval, commission and payout management.

## API
- `GET/POST /api/sellers`: seller account, listing package and payout operations.
- `GET/PATCH /api/admin?resource=marketplace`: admin marketplace operations.
- `GET /api/products`: approved active listings, including seller attribution.

## Database migrations
Apply in order on a **development Neon database only**:
1. Existing migrations `001` through `027`.
2. `028_multivendor_marketplace.sql`.
3. `029_listing_payment_review_fields.sql`.

Do not apply these migrations to production until explicitly approved. The commission trigger records a 10% platform commission when an order's payment status changes to paid. Seller funds become eligible only after the order is marked completed. Sellers can accept, prepare, mark ready and confirm delivery for their own order items; the administrator still records overall order completion.

## M-Pesa and settlement limitation
The seller UI currently supports manual Send Money to the configured number `+254718896349`, followed by transaction-reference submission and administrator verification. It does **not** initiate an STK Push or automatically transfer seller payouts. Those require an approved Daraja integration, business credentials, callback URLs and an appropriate M-Pesa receiving/disbursement account. Do not represent manual verification as automatic payment splitting.

## Commission handling
The ledger stores a 10% commission per seller's order lines and the corresponding 90% seller amount. For a seller payout, the current implementation requests the seller's full eligible balance at once; an administrator records the M-Pesa payout reference after sending the money. Listing fees and subscription fees are separate from sales commission. Suggested default prices are configurable by the administrator.

## Test checklist
- Seller can create/login to a Neon Auth account and apply.
- Admin approves seller.
- Seller chooses Pay per product (KSh 50), Weekly (KSh 300 / 7 days), Monthly (KSh 800 / 30 days), or Yearly (KSh 7,500 / 365 days), then submits an M-Pesa reference.
- Administrator can change each plan price and enable/disable plans from Marketplace administration.
- Subscription access starts only after manual payment verification; renewals extend from the current expiry. Expired subscription-backed listings are hidden, not deleted. Pay-per-product listings remain independent.
- Admin verifies payment.
- Seller submits product; admin approves it.
- Product appears publicly with seller attribution.
- Mark an order paid and verify one commission ledger entry per seller.
- Mark order completed; seller balance becomes eligible.
- Seller requests payout; admin records paid reference.
