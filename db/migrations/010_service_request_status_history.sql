-- Status history for custom shoe enquiries and repair requests.
CREATE TABLE IF NOT EXISTS public.service_request_status_history (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  service_request_id bigint NOT NULL REFERENCES public.service_requests(id) ON DELETE CASCADE,
  status text NOT NULL,
  changed_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS service_request_status_history_time_idx
  ON public.service_request_status_history(service_request_id, changed_at ASC, id ASC);
CREATE OR REPLACE FUNCTION public.record_service_request_status_history()
RETURNS trigger LANGUAGE plpgsql AS $function$
BEGIN
  IF TG_OP = 'INSERT' OR NEW.status IS DISTINCT FROM OLD.status THEN
    INSERT INTO public.service_request_status_history(service_request_id,status,changed_at)
    VALUES (NEW.id,NEW.status,COALESCE(NEW.updated_at,NEW.created_at,now()));
  END IF;
  RETURN NEW;
END
$function$;
DROP TRIGGER IF EXISTS service_requests_record_status_history ON public.service_requests;
CREATE TRIGGER service_requests_record_status_history
AFTER INSERT OR UPDATE OF status ON public.service_requests
FOR EACH ROW EXECUTE FUNCTION public.record_service_request_status_history();
INSERT INTO public.service_request_status_history(service_request_id,status,changed_at)
SELECT r.id,r.status,COALESCE(r.updated_at,r.created_at,now())
FROM public.service_requests r
WHERE NOT EXISTS (SELECT 1 FROM public.service_request_status_history h WHERE h.service_request_id=r.id);
