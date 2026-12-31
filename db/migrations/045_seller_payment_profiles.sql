-- Seller payment profiles: submitted with onboarding and approved before public use.
ALTER TABLE marketplace_sellers
  ADD COLUMN IF NOT EXISTS payment_details jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS pending_payment_details jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS payment_details_status text NOT NULL DEFAULT 'pending'
    CHECK (payment_details_status IN ('pending','approved','rejected'));
UPDATE marketplace_sellers
SET payment_details = CASE
  WHEN COALESCE(mpesa_number,'') <> '' AND payment_details = '{}'::jsonb
  THEN jsonb_build_object('mpesa_number',mpesa_number,'mpesa_type','send_money')
  ELSE payment_details END,
  payment_details_status = CASE WHEN COALESCE(mpesa_number,'') <> '' THEN 'approved' ELSE payment_details_status END
WHERE payment_details = '{}'::jsonb;
