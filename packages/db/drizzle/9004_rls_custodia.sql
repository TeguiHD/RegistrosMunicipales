GRANT SELECT, INSERT, UPDATE, DELETE ON public.custodia TO app_role;

ALTER TABLE public.custodia ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.custodia FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS custodia_aislamiento ON public.custodia;
CREATE POLICY custodia_aislamiento ON public.custodia
  USING (tenant_id = current_setting('app.tenant_id', true))
  WITH CHECK (tenant_id = current_setting('app.tenant_id', true));

DO $$ BEGIN
  IF NOT EXISTS (SELECT FROM pg_constraint WHERE conname = 'custodia_tenant_no_vacio') THEN
    ALTER TABLE public.custodia ADD CONSTRAINT custodia_tenant_no_vacio CHECK (tenant_id <> '');
  END IF;
  IF NOT EXISTS (SELECT FROM pg_constraint WHERE conname = 'custodia_estado_valido') THEN
    ALTER TABLE public.custodia ADD CONSTRAINT custodia_estado_valido
      CHECK (estado_actual IN ('ingresado','apto_remate','entregado','rematado','dev_placa','subasta'));
  END IF;
END $$;
