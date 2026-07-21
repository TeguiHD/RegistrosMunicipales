-- Rol de aplicación SIN superusuario ni BYPASSRLS (clave para que RLS aísle de verdad)
DO $$ BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'app_role') THEN
    -- Fail-safe: el schema nunca instala una credencial conocida. Desarrollo
    -- y CI provisionan LOGIN/password por canales explícitos; producción usa
    -- un secreto gestionado antes de iniciar la aplicación.
    CREATE ROLE app_role
      NOLOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE NOREPLICATION;
  END IF;
END $$;

-- pg_temp se busca implícitamente para relaciones aunque no aparezca en
-- search_path. app_role no debe poder crear tablas temporales que sombreen
-- relaciones de dominio ni crear objetos persistentes en la base/esquema.
DO $$
BEGIN
  EXECUTE format(
    'REVOKE CREATE, TEMPORARY ON DATABASE %I FROM PUBLIC, app_role CASCADE',
    current_database()
  );
END
$$;

REVOKE CREATE ON SCHEMA public FROM PUBLIC, app_role CASCADE;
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
