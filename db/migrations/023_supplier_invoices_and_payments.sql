-- Supplier invoices and manual supplier payment ledger.
CREATE TABLE IF NOT EXISTS public.supplier_invoices (
 id bigserial PRIMARY KEY,
 restock_id bigint NOT NULL REFERENCES public.supplier_restocks(id) ON DELETE RESTRICT,
 supplier_name text NOT NULL CHECK (length(trim(supplier_name)) BETWEEN 1 AND 140),
 invoice_number text NOT NULL CHECK (length(trim(invoice_number)) BETWEEN 1 AND 100),
 invoice_date date NOT NULL,
 due_date date,
 amount_kes integer NOT NULL CHECK (amount_kes > 0),
 amount_paid_kes integer NOT NULL DEFAULT 0 CHECK (amount_paid_kes >= 0 AND amount_paid_kes <= amount_kes),
 notes text NOT NULL DEFAULT '' CHECK (length(notes) <= 1000),
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 CHECK (due_date IS NULL OR due_date >= invoice_date)
);
CREATE UNIQUE INDEX IF NOT EXISTS supplier_invoices_supplier_number_idx
 ON public.supplier_invoices (lower(trim(supplier_name)), lower(trim(invoice_number)));
CREATE INDEX IF NOT EXISTS supplier_invoices_restock_idx
 ON public.supplier_invoices (restock_id, invoice_date DESC);
CREATE TABLE IF NOT EXISTS public.supplier_invoice_payments (
 id bigserial PRIMARY KEY,
 invoice_id bigint NOT NULL REFERENCES public.supplier_invoices(id) ON DELETE RESTRICT,
 amount_kes integer NOT NULL CHECK (amount_kes > 0),
 paid_at date NOT NULL DEFAULT CURRENT_DATE,
 method text NOT NULL CHECK (method IN ('cash','bank_transfer','cheque','other')),
 reference text NOT NULL DEFAULT '' CHECK (length(reference) <= 120),
 notes text NOT NULL DEFAULT '' CHECK (length(notes) <= 500),
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS supplier_invoice_payments_invoice_idx
 ON public.supplier_invoice_payments (invoice_id, paid_at DESC, id DESC);
