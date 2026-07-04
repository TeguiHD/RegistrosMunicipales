GRANT SELECT, INSERT ON public.bitacora_auditoria TO app_role;
-- Nada de UPDATE/DELETE para la app:
REVOKE UPDATE, DELETE ON public.bitacora_auditoria FROM app_role;

ALTER TABLE public.bitacora_auditoria ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bitacora_auditoria FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS auditoria_aislamiento ON public.bitacora_auditoria;
CREATE POLICY auditoria_aislamiento ON public.bitacora_auditoria
  USING (tenant_id = current_setting('app.tenant_id', true))
  WITH CHECK (tenant_id = current_setting('app.tenant_id', true));

-- Defensa extra a nivel de BD: rechazar mutaciones aunque alguien tuviera el grant.
CREATE OR REPLACE FUNCTION rechazar_mutacion_auditoria() RETURNS trigger AS $$
BEGIN RAISE EXCEPTION 'bitacora_auditoria es append-only'; END; $$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS trg_auditoria_append_only ON public.bitacora_auditoria;
CREATE TRIGGER trg_auditoria_append_only BEFORE UPDATE OR DELETE ON public.bitacora_auditoria
  FOR EACH ROW EXECUTE FUNCTION rechazar_mutacion_auditoria();

-- Backstop: tenant_id vacío jamás es legítimo (paridad con departamento_tenant_no_vacio).
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT FROM pg_constraint
    WHERE conname = 'auditoria_tenant_no_vacio' AND conrelid = 'public.bitacora_auditoria'::regclass
  ) THEN
    ALTER TABLE public.bitacora_auditoria
      ADD CONSTRAINT auditoria_tenant_no_vacio CHECK (tenant_id <> '');
  END IF;
END $$;

-- TRUNCATE no dispara triggers de fila: negarlo explícitamente (defensa ante GRANT ALL futuro).
REVOKE TRUNCATE ON public.bitacora_auditoria FROM app_role, PUBLIC;
