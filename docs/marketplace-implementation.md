# ShoeShop approved-seller marketplace

## Business model

ShoeShop is an approved-seller marketplace. A seller must submit an application and be approved by an administrator before listing products. Sellers pay ShoeShop for marketplace access through the configured listing packages or time-limited subscriptions.

There is no sales commission. Sellers keep the full product-sale amount and customers pay sellers directly.

## Payment flows

### Seller listing/subscription fees
1. Seller selects an active listing package or subscription.
2. Seller pays the exact amount to the configured central ShoeShop PayBill using the unique `SUB-...` account reference displayed in the seller dashboard.
3. Seller submits the M-Pesa transaction reference for manual administrator verification.
4. Administrator verifies the payment manually.
5. The subscription starts or extends only after verification. Per-product credits are also activated only after verification.

### Customer product purchases
1. Customer places an order containing ShoeShop-owned products, independent seller products, or both.
2. Checkout calculates the ShoeShop-owned product total separately and shows the central ShoeShop PayBill with a unique `ORD-...` reference.
3. Checkout separately groups independent seller products by seller and shows each seller's approved payment details and amount due.
4. Customer pays ShoeShop-owned products to the central PayBill and pays each independent seller directly. ShoeShop never receives, holds, splits or disburses independent seller product-sale funds.
5. ShoeShop-owned payment is recorded by an administrator; each seller checks their own M-Pesa account, records the transaction reference and confirms their own seller-order payment in the seller dashboard.
6. Sellers fulfil only after their direct payment is confirmed. Customer can see payment and fulfilment updates in order tracking.

If a seller has not provided a valid M-Pesa number, the checkout directs the customer to contact that seller instead of displaying an incomplete payment instruction. Sellers must keep their public payment number accurate.

## Roles and controls

- Seller: manages their own profile, approved direct-payment details, products, stock, customer payments and fulfilment.
- Administrator: approves or rejects seller applications, manages listing package prices, verifies listing/subscription payments, reviews products and monitors seller fulfilment.
- Customer: places orders, pays sellers directly and tracks payment/fulfilment updates.

## Subscription expiry

Subscription-backed products are hidden when the seller's active subscription expires. On the seller's next dashboard access, expiry is reconciled in the database and subscription-backed products are deactivated; products are not deleted and order history remains. Renewing the subscription restores eligible approved listings. Pay-per-product listings remain governed by their verified listing credit and product approval.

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
- Payment references are globally unique across ShoeShop-owned orders, listing/subscription payments and direct seller orders.
- ShoeShop admin payment controls apply only to ShoeShop-owned products; M-Pesa confirmations require a transaction reference.
- Seller payment confirmation and customer cancellation lock the parent order in a consistent order; a paid seller order cannot be cancelled without resolving its refund.
- Cancelling an unpaid marketplace order also closes its seller fulfilment rows and records their status history while releasing reserved stock once.
- An administrator can record a seller refund only after independently confirming the seller returned the customer's funds; the refund transaction code is globally unique and the customer is notified.
- A paid seller order cannot be cancelled until its refund is recorded; delivered orders remain protected from automatic stock restoration.
- Seller cannot confirm payment on a cancelled or refunded seller order.
- Seller can accept a paid order, prepare it, mark it ready and confirm delivery.
- Customer order tracking shows seller payment confirmation and fulfilment updates.
- Admin analytics separates ShoeShop-owned confirmed revenue from seller-direct paid sales.
- Admin marketplace workspace contains no commission ledger or payout request controls.
- No commission is created on customer product sales and ShoeShop never processes seller withdrawals.


## Notification trigger repair

Migration `048_fix_marketplace_notification_trigger_dispatch.sql` makes both seller and administrator notification functions dispatch by `TG_TABLE_NAME` before accessing table-specific `OLD` or `NEW` fields. This prevents cross-table record-field errors during seller application, product submission, order status and listing-payment operations. The migration was tested on the isolated marketplace QA branch, then applied to production Neon `main`. Both functions were verified as table-first dispatch and all ten expected triggers remained attached.


## Migration 066 — payment reference and subscription integrity

`066_unique_marketplace_payment_references.sql` adds a shared reference registry across ShoeShop-owned orders, seller listing/subscription payments and direct seller orders. Transaction references are normalized before registration, so a code cannot be reused across payment streams or with different letter casing/spacing.

The migration also:
- Requires ShoeShop-owned order payments to contain ShoeShop-owned products; seller-only orders must be confirmed by the seller.
- Requires a confirmed payment method, and a valid M-Pesa transaction reference when the owner payment method is M-Pesa.
- Makes subscription creation, product-slot allocation and listing-payment verification one database transaction.
- Adds seller-dashboard expiry reconciliation so expired subscription products are deactivated without deleting listings or order history.
- Adds a verified seller-refund workflow with a globally unique refund reference, timestamp, administrator note and customer notification.
- Serializes seller payment confirmation and customer cancellation, and closes seller fulfilment rows when an unpaid order is cancelled.

The migration was applied and verified on the isolated marketplace QA branch. The reference registry's cross-source uniqueness was tested there. It has not been applied to production Neon `main`; production migration and deployment remain part of the final release approval.
