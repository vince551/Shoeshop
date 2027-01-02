ALTER TABLE shop_settings
  ADD COLUMN IF NOT EXISTS receipt_design JSONB NOT NULL DEFAULT
  '{"layout":"80mm","accent":"#173b2b","heading":"SALES RECEIPT","footer":"Thank you for shopping with ShoeShopKenya!","return_policy":"Please contact us if you need help with your order.","logo_url":"","show_customer":true,"show_phone":true,"show_delivery":true,"show_payment":true,"show_reference":true}'::jsonb;
