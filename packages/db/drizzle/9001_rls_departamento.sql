-- Rol de aplicación SIN superusuario ni BYPASSRLS (clave para que RLS aísle de verdad)
DO $$ BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'app_role') THEN
    CREATE ROLE app_role NOSUPERUSER NOBYPASSRLS LOGIN PASSWORD 'app_dev';
  END IF;
END $$;

GRANT USAGE ON SCHEMA public TO app_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.departamento TO app_role;

ALTER TABLE public.departamento ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.departamento FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS departamento_aislamiento ON public.departamento;
CREATE POLICY departamento_aislamiento ON public.departamento
  USING (tenant_id = current_setting('app.tenant_id', true))
  WITH CHECK (tenant_id = current_setting('app.tenant_id', true));
