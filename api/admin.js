import analytics from '../lib/admin/analytics.js';
import login from '../lib/admin/login.js';
import logout from '../lib/admin/logout.js';
import me from '../lib/admin/me.js';
import orders from '../lib/admin/orders.js';
import products from '../lib/admin/products.js';
import requests from '../lib/admin/requests.js';
import settings from '../lib/admin/settings.js';
import upload from '../lib/admin/upload.js';
import restocks from '../lib/admin/restocks.js';
import suppliers from '../lib/admin/suppliers.js';
import quotations from '../lib/admin/quotations.js';
import supplierInvoices from '../lib/admin/supplierInvoices.js';
import marketplace from '../lib/admin/marketplace.js';

const handlers = { analytics, login, logout, me, orders, products, requests, restocks, suppliers, quotations, supplierInvoices, settings, upload, marketplace };

export default async function handler(req, res) {
  const resource = String(req.query?.resource || '');
  const selected = handlers[resource];
  if (!selected) {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(404).json({ error: 'Admin API route not found.' });
  }
  return selected(req, res);
}
