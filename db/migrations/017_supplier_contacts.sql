-- Supplier directory contact records. Apply separately before using the supplier directory.
CREATE TABLE IF NOT EXISTS public.supplier_contacts (
 id bigserial PRIMARY KEY,
 supplier_name text NOT NULL CHECK(length(trim(supplier_name)) BETWEEN 1 AND 140),
 phone text NOT NULL DEFAULT '' CHECK(length(phone)<=40),
 email text NOT NULL DEFAULT '' CHECK(length(email)<=254),
 contact_person text NOT NULL DEFAULT '' CHECK(length(contact_person)<=140),
 address text NOT NULL DEFAULT '' CHECK(length(address)<=500),
 notes text NOT NULL DEFAULT '' CHECK(length(notes)<=1000),
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS supplier_contacts_name_lower_idx ON public.supplier_contacts(lower(trim(supplier_name)));
