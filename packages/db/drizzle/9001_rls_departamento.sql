-- Rol de aplicación SIN superusuario ni BYPASSRLS (clave para que RLS aísle de verdad)
DO $$ BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'app_role') THEN
    -- DEV ONLY: password local; en producción el rol se provisiona por secreto gestionado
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

-- Backstop a nivel de tabla: un tenant_id vacío jamás es legítimo.
-- Defensa en profundidad contra middleware que "falle abierto" con '' en app.tenant_id.
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT FROM pg_constraint WHERE conname = 'departamento_tenant_no_vacio'
  ) THEN
    ALTER TABLE public.departamento
      ADD CONSTRAINT departamento_tenant_no_vacio CHECK (tenant_id <> '');
  END IF;
END $$;
