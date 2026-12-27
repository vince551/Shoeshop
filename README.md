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

## Database migration

Before deploying the variant-inventory release, apply `db/migrations/013_product_variants.sql` to the Shoeshop Neon database after migrations 001–012. Use a direct (non-pooled) database connection for schema migrations. Existing products remain on their current product-level stock until size/colour variants are configured in the admin dashboard.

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
