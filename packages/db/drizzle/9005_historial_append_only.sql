GRANT SELECT, INSERT ON public.custodia_estado_historial TO app_role;
REVOKE UPDATE, DELETE ON public.custodia_estado_historial FROM app_role;

ALTER TABLE public.custodia_estado_historial ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.custodia_estado_historial FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS historial_aislamiento ON public.custodia_estado_historial;
CREATE POLICY historial_aislamiento ON public.custodia_estado_historial
  USING (tenant_id = current_setting('app.tenant_id', true))
  WITH CHECK (tenant_id = current_setting('app.tenant_id', true));

-- Append-only: reusa el patrón de bitacora_auditoria (9002).
CREATE OR REPLACE FUNCTION rechazar_mutacion_historial() RETURNS trigger AS $$
BEGIN RAISE EXCEPTION 'custodia_estado_historial es append-only'; END; $$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS trg_historial_append_only ON public.custodia_estado_historial;
CREATE TRIGGER trg_historial_append_only BEFORE UPDATE OR DELETE ON public.custodia_estado_historial
  FOR EACH ROW EXECUTE FUNCTION rechazar_mutacion_historial();

REVOKE TRUNCATE ON public.custodia_estado_historial FROM app_role, PUBLIC;

DO $$ BEGIN
  IF NOT EXISTS (SELECT FROM pg_constraint WHERE conname = 'historial_tenant_no_vacio') THEN
    ALTER TABLE public.custodia_estado_historial ADD CONSTRAINT historial_tenant_no_vacio CHECK (tenant_id <> '');
  END IF;
  IF NOT EXISTS (SELECT FROM pg_constraint WHERE conname = 'historial_estado_valido') THEN
    ALTER TABLE public.custodia_estado_historial ADD CONSTRAINT historial_estado_valido
      CHECK (estado IN ('ingresado','apto_remate','entregado','rematado','dev_placa','subasta'));
  END IF;
END $$;
