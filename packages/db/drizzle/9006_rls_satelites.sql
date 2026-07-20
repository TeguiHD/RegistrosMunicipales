-- RLS forzada + política de aislamiento para los satélites de custodia
-- (propietario, pago_arancel, entrega, adjunto).
-- Idempotente; se aplica como owner DESPUÉS de db:migrate (patrón 9001/9003/9004).
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['propietario','pago_arancel','entrega','adjunto'] LOOP
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO app_role', t);
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', t || '_aislamiento', t);
    EXECUTE format(
      'CREATE POLICY %I ON public.%I USING (tenant_id = current_setting(''app.tenant_id'', true)) WITH CHECK (tenant_id = current_setting(''app.tenant_id'', true))',
      t || '_aislamiento', t
    );
    IF NOT EXISTS (SELECT FROM pg_constraint WHERE conname = t || '_tenant_no_vacio') THEN
      EXECUTE format('ALTER TABLE public.%I ADD CONSTRAINT %I CHECK (tenant_id <> '''')', t, t || '_tenant_no_vacio');
    END IF;
  END LOOP;
END $$;
