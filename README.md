# Shoeshop

A single-business footwear storefront for a shoe manufacturer and cobbler. The business offers ready-made footwear, custom-made shoes and professional repairs.

## Current implementation
- Responsive React + Vite storefront
- Product catalogue with category filters and search
- Shopping bag with quantity controls and subtotal
- Custom shoe enquiry form
- Shoe repair request form
- Checkout enquiry flow
- Craft, service and contact sections

## Run locally
```bash
npm install
npm run dev
```

## Production build
```bash
npm run build
```

## Planned integrations
- Express API
- Neon PostgreSQL for products, customers, orders and service requests
- Cloudflare R2 for product and customer-uploaded images
- IntaSend for payment processing (including M-Pesa)
- Render deployment

**Important:** The current enquiry and checkout forms are frontend demonstrations. They do not yet persist orders or trigger payments. Backend integration, business contact details, delivery rules and live product inventory must be configured before launch.
