import { defineConfig } from 'vite';
import { resolve } from 'node:path';

export default defineConfig({
  build: {
    rollupOptions: {
      input: {
        storefront: resolve(process.cwd(), 'index.html'),
        seller: resolve(process.cwd(), 'seller.html'),
        marketplaceAdmin: resolve(process.cwd(), 'marketplace-admin.html'),
        account: resolve(process.cwd(), 'account.html')
      }
    }
  }
});
