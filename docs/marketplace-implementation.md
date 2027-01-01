# ShoeShop approved-seller marketplace

## Business model

ShoeShop is an approved-seller marketplace. A seller must submit an application and be approved by an administrator before listing products. Sellers pay ShoeShop for marketplace access through the configured listing packages or time-limited subscriptions.

There is no sales commission. Sellers keep the full product-sale amount and customers pay sellers directly.

## Payment flows

### Seller listing/subscription fees
1. Seller selects an active listing package or subscription.
2. Seller sends the exact amount to the ShoeShop M-Pesa number displayed in the seller dashboard.
3. Seller submits the M-Pesa transaction reference.
4. Administrator verifies the payment manually.
5. The subscription starts or extends only after verification. Per-product credits are also activated only after verification.

### Customer product purchases
1. Customer places an order containing one or more marketplace seller products.
2. Checkout groups marketplace items by seller and shows each seller's registered M-Pesa number and amount due.
3. Customer pays each seller directly. ShoeShop does not receive, hold, split or disburse these product-sale funds.
4. Seller checks their own M-Pesa account, records the transaction reference and confirms payment in the seller dashboard.
5. Seller accepts the paid order, prepares the items and updates fulfilment status.
6. Customer can see the seller's payment and fulfilment updates in order tracking.

If a seller has not provided a valid M-Pesa number, the checkout directs the customer to contact that seller instead of displaying an incomplete payment instruction. Sellers must keep their public payment number accurate.

## Roles and controls

- Seller: manages their own profile, M-Pesa number, products, stock, customer payments and fulfilment.
- Administrator: approves or rejects seller applications, manages listing package prices, verifies listing/subscription payments, reviews products and monitors seller fulfilment.
- Customer: places orders, pays sellers directly and tracks payment/fulfilment updates.

## Subscription expiry

Subscription-backed products are hidden when the seller's active subscription expires. They are not deleted, and order history remains. Renewing the subscription restores eligible approved listings. Pay-per-product listings remain governed by their verified listing credit and product approval.

## Migration 044

`044_direct_seller_payments.sql` adds:
- `marketplace_sellers.mpesa_number`
- `marketplace_seller_orders.payment_status`
- `marketplace_seller_orders.payment_reference`
- `marketplace_seller_orders.payment_confirmed_at`
- `payment_paid` as a customer order notification status

It removes the old commission and payout-release triggers. Historical commission and payout tables are intentionally retained for audit/history and are no longer used by the active marketplace.

The migration was validated on an isolated temporary Neon branch. It has not been applied to production. Production migration and deployment require explicit release approval.

## Verification checklist

- New seller application requires a contact phone and a separate M-Pesa payment number.
- Pending sellers cannot list products.
- Administrator can approve or reject sellers.
- Seller listing/subscription payments are paid to ShoeShop and manually verified by an administrator.
- Customers see seller-specific payment numbers and seller-specific totals at checkout.
- Each seller can confirm only their own seller-order payment and must record a transaction reference.
- Seller cannot confirm payment on a cancelled seller order.
- Seller can accept a paid order, prepare it, mark it ready and confirm delivery.
- Customer order tracking shows seller payment confirmation and fulfilment updates.
- Admin marketplace workspace contains no commission ledger or payout request controls.
- No commission is created on customer product sales and ShoeShop never processes seller withdrawals.


## Notification trigger repair

Migration `048_fix_marketplace_notification_trigger_dispatch.sql` makes both seller and administrator notification functions dispatch by `TG_TABLE_NAME` before accessing table-specific `OLD` or `NEW` fields. This prevents cross-table record-field errors during seller application, product submission, order status and listing-payment operations. The migration was tested on the isolated marketplace QA branch, then applied to production Neon `main`. Both functions were verified as table-first dispatch and all ten expected triggers remained attached.
