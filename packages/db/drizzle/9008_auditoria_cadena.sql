-- Endurecimiento de la cadena de auditoría.
-- Se aplica como owner DESPUÉS de las migraciones Drizzle que crean
-- hash_version y auditoria_cadena_cabeza.
-- En una BD existente, ejecutar ANTES el verificador criptográfico v1:
--   pnpm --filter @plataforma/api build
--   pnpm --filter @plataforma/api audit:verify-v1
-- Requiere una ventana de mantenimiento con la API detenida: toma
-- ACCESS EXCLUSIVE sobre ambas tablas mientras reconstruye los invariantes.

BEGIN;

LOCK TABLE
  public.bitacora_auditoria,
  public.auditoria_cadena_cabeza
IN ACCESS EXCLUSIVE MODE;

-- FORCE RLS también afecta a un owner NOSUPERUSER/NOBYPASSRLS. Desactivarlo
-- después de adquirir ambos locks permite que el preflight vea la historia
-- completa sin abrir una ventana concurrente. DDL y locks son transaccionales:
-- ante cualquier error el estado RLS anterior se restaura con el rollback.
ALTER TABLE public.bitacora_auditoria DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.auditoria_cadena_cabeza DISABLE ROW LEVEL SECURITY;

-- Canonicalización idéntica a String.trim() de ECMAScript. btrim(text) sin
-- segundo argumento sólo elimina U+0020 y dejaría pasar tabs/NBSP/BOM.
CREATE OR REPLACE FUNCTION public.auditoria_trim_ecmascript(valor text)
RETURNS text
LANGUAGE sql
IMMUTABLE
STRICT
PARALLEL SAFE
SET search_path = pg_catalog
AS $$
  SELECT pg_catalog.btrim(
    valor,
    pg_catalog.chr(9)
      || pg_catalog.chr(10)
      || pg_catalog.chr(11)
      || pg_catalog.chr(12)
      || pg_catalog.chr(13)
      || pg_catalog.chr(32)
      || pg_catalog.chr(160)
      || pg_catalog.chr(5760)
      || pg_catalog.chr(8192)
      || pg_catalog.chr(8193)
      || pg_catalog.chr(8194)
      || pg_catalog.chr(8195)
      || pg_catalog.chr(8196)
      || pg_catalog.chr(8197)
      || pg_catalog.chr(8198)
      || pg_catalog.chr(8199)
      || pg_catalog.chr(8200)
      || pg_catalog.chr(8201)
      || pg_catalog.chr(8202)
      || pg_catalog.chr(8232)
      || pg_catalog.chr(8233)
      || pg_catalog.chr(8239)
      || pg_catalog.chr(8287)
      || pg_catalog.chr(12288)
      || pg_catalog.chr(65279)
  )
$$;

-- No instalar invariantes sobre datos históricos corruptos: fallar con un
-- diagnóstico y exigir reparación explícita.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM public.bitacora_auditoria
    WHERE tenant_id IS NULL
       OR tenant_id = ''
       OR tenant_id <> public.auditoria_trim_ecmascript(tenant_id)
       OR (
         hash_version = 2
         AND (
           actor_id IS NULL
           OR actor_id = ''
           OR actor_id <> public.auditoria_trim_ecmascript(actor_id)
         )
       )
       OR (
         actor_id IS NOT NULL
         AND (
           actor_id = ''
           OR actor_id <> public.auditoria_trim_ecmascript(actor_id)
         )
       )
       OR accion IS NULL
       OR accion = ''
       OR accion <> public.auditoria_trim_ecmascript(accion)
       OR recurso IS NULL
       OR recurso = ''
       OR recurso <> public.auditoria_trim_ecmascript(recurso)
       OR hash IS NULL
       OR hash !~ '^[0-9a-f]{64}$'
       OR (prev_hash IS NOT NULL AND prev_hash !~ '^[0-9a-f]{64}$')
       OR hash_version IS NULL
       OR hash_version NOT IN (1, 2)
  ) THEN
    RAISE EXCEPTION
      'bitacora_auditoria contiene campos no canónicos o inválidos; no se puede endurecer';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.bitacora_auditoria AS evento
    WHERE evento.prev_hash IS NOT NULL
      AND NOT EXISTS (
        SELECT 1
        FROM public.bitacora_auditoria AS anterior
        WHERE anterior.tenant_id = evento.tenant_id
          AND anterior.hash = evento.prev_hash
      )
  ) THEN
    RAISE EXCEPTION
      'bitacora_auditoria contiene prev_hash huérfanos';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.bitacora_auditoria
    GROUP BY tenant_id, hash
    HAVING count(*) > 1
  ) OR EXISTS (
    SELECT 1
    FROM public.bitacora_auditoria
    WHERE prev_hash IS NOT NULL
    GROUP BY tenant_id, prev_hash
    HAVING count(*) > 1
  ) OR EXISTS (
    SELECT 1
    FROM public.bitacora_auditoria
    WHERE prev_hash IS NULL
    GROUP BY tenant_id
    HAVING count(*) > 1
  ) THEN
    RAISE EXCEPTION
      'bitacora_auditoria contiene hashes, sucesores o génesis duplicados';
  END IF;

  IF EXISTS (
    WITH RECURSIVE alcanzable AS (
      SELECT tenant_id, hash
      FROM public.bitacora_auditoria
      WHERE prev_hash IS NULL
      UNION ALL
      SELECT siguiente.tenant_id, siguiente.hash
      FROM public.bitacora_auditoria AS siguiente
      JOIN alcanzable AS anterior
        ON anterior.tenant_id = siguiente.tenant_id
       AND anterior.hash = siguiente.prev_hash
    )
    SELECT 1
    FROM public.bitacora_auditoria AS evento
    WHERE NOT EXISTS (
      SELECT 1
      FROM alcanzable
      WHERE alcanzable.tenant_id = evento.tenant_id
        AND alcanzable.hash = evento.hash
    )
  ) THEN
    RAISE EXCEPTION
      'bitacora_auditoria contiene ciclos o componentes desconectados';
  END IF;
END $$;

-- Rehacer por nombre, en orden de dependencias, evita que un objeto con la
-- definición desviada sobreviva sólo porque ya existe. Primero se eliminan las
-- FK que dependen de la unicidad de (tenant_id, hash).
ALTER TABLE public.auditoria_cadena_cabeza
  DROP CONSTRAINT IF EXISTS auditoria_head_fk,
  DROP CONSTRAINT IF EXISTS auditoria_head_tenant_no_vacio,
  DROP CONSTRAINT IF EXISTS auditoria_head_hash_valido;

ALTER TABLE public.bitacora_auditoria
  DROP CONSTRAINT IF EXISTS auditoria_prev_hash_fk,
  DROP CONSTRAINT IF EXISTS auditoria_campos_validos,
  DROP CONSTRAINT IF EXISTS auditoria_tenant_hash_unico,
  DROP CONSTRAINT IF EXISTS auditoria_tenant_prev_hash_unico,
  DROP CONSTRAINT IF EXISTS auditoria_tenant_genesis_unica;

-- Una definición desviada podría existir como índice independiente y no como
-- constraint; eliminar también esos nombres hace la reparación determinista.
DROP INDEX IF EXISTS public.auditoria_tenant_hash_unico;
DROP INDEX IF EXISTS public.auditoria_tenant_prev_hash_unico;
DROP INDEX IF EXISTS public.auditoria_tenant_genesis_unica;

ALTER TABLE public.bitacora_auditoria
  ADD CONSTRAINT auditoria_tenant_hash_unico
    UNIQUE (tenant_id, hash),
  ADD CONSTRAINT auditoria_prev_hash_fk
    FOREIGN KEY (tenant_id, prev_hash)
    REFERENCES public.bitacora_auditoria (tenant_id, hash),
  ADD CONSTRAINT auditoria_campos_validos CHECK (
    tenant_id <> ''
    AND tenant_id = public.auditoria_trim_ecmascript(tenant_id)
    AND (
      (
        hash_version = 1
        AND (
          actor_id IS NULL
          OR (
            actor_id <> ''
            AND actor_id = public.auditoria_trim_ecmascript(actor_id)
          )
        )
      )
      OR (
        hash_version = 2
        AND actor_id IS NOT NULL
        AND actor_id <> ''
        AND actor_id = public.auditoria_trim_ecmascript(actor_id)
      )
    )
    AND accion <> ''
    AND accion = public.auditoria_trim_ecmascript(accion)
    AND recurso <> ''
    AND recurso = public.auditoria_trim_ecmascript(recurso)
    AND hash ~ '^[0-9a-f]{64}$'
    AND (prev_hash IS NULL OR prev_hash ~ '^[0-9a-f]{64}$')
    AND (prev_hash IS NULL OR prev_hash <> hash)
    AND hash_version IN (1, 2)
  );

-- Además de imponer linealidad, estos índices hacen O(1) la resolución de
-- hashes y sucesores. La tabla de cabeza evita recorrer la cadena al insertar.
CREATE UNIQUE INDEX auditoria_tenant_prev_hash_unico
  ON public.bitacora_auditoria (tenant_id, prev_hash)
  WHERE prev_hash IS NOT NULL;

CREATE UNIQUE INDEX auditoria_tenant_genesis_unica
  ON public.bitacora_auditoria (tenant_id)
  WHERE prev_hash IS NULL;

-- Inicializar una sola cabeza por tenant histórico.
INSERT INTO public.auditoria_cadena_cabeza (tenant_id, head_hash)
SELECT evento.tenant_id, evento.hash
FROM public.bitacora_auditoria AS evento
WHERE NOT EXISTS (
  SELECT 1
  FROM public.bitacora_auditoria AS siguiente
  WHERE siguiente.tenant_id = evento.tenant_id
    AND siguiente.prev_hash = evento.hash
)
ON CONFLICT (tenant_id) DO NOTHING;

DO $$
BEGIN
  IF EXISTS (
    WITH hojas AS (
      SELECT evento.tenant_id, evento.hash
      FROM public.bitacora_auditoria AS evento
      WHERE NOT EXISTS (
        SELECT 1
        FROM public.bitacora_auditoria AS siguiente
        WHERE siguiente.tenant_id = evento.tenant_id
          AND siguiente.prev_hash = evento.hash
      )
    )
    SELECT 1
    FROM public.auditoria_cadena_cabeza AS cabeza
    FULL JOIN hojas
      ON hojas.tenant_id = cabeza.tenant_id
    WHERE cabeza.tenant_id IS NULL
       OR hojas.tenant_id IS NULL
       OR cabeza.head_hash IS DISTINCT FROM hojas.hash
  ) THEN
    RAISE EXCEPTION
      'auditoria_cadena_cabeza no coincide con los leaves reales';
  END IF;
END $$;

ALTER TABLE public.auditoria_cadena_cabeza
  ADD CONSTRAINT auditoria_head_tenant_no_vacio CHECK (
    tenant_id <> ''
    AND tenant_id = public.auditoria_trim_ecmascript(tenant_id)
  ),
  ADD CONSTRAINT auditoria_head_hash_valido CHECK (
    head_hash ~ '^[0-9a-f]{64}$'
  ),
  ADD CONSTRAINT auditoria_head_fk
    FOREIGN KEY (tenant_id, head_hash)
    REFERENCES public.bitacora_auditoria (tenant_id, hash);

-- Las policies permisivas se combinan con OR. Reconciliar el conjunto
-- COMPLETO impide que sobreviva un USING(true) agregado por drift.
DO $$
DECLARE
  politica record;
BEGIN
  FOR politica IN
    SELECT schemaname, tablename, policyname
    FROM pg_catalog.pg_policies
    WHERE schemaname = 'public'
      AND tablename IN (
        'bitacora_auditoria',
        'auditoria_cadena_cabeza'
      )
  LOOP
    EXECUTE pg_catalog.format(
      'DROP POLICY %I ON %I.%I',
      politica.policyname,
      politica.schemaname,
      politica.tablename
    );
  END LOOP;
END $$;

-- Restaurar explícitamente la postura RLS de ambas tablas. Al conservar todo
-- dentro de la transacción, nunca quedan desprotegidas si un paso falla.
ALTER TABLE public.bitacora_auditoria ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bitacora_auditoria FORCE ROW LEVEL SECURITY;
ALTER TABLE public.auditoria_cadena_cabeza ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.auditoria_cadena_cabeza FORCE ROW LEVEL SECURITY;
CREATE POLICY auditoria_aislamiento
  ON public.bitacora_auditoria
  USING (tenant_id = current_setting('app.tenant_id', true))
  WITH CHECK (tenant_id = current_setting('app.tenant_id', true));
CREATE POLICY auditoria_head_aislamiento
  ON public.auditoria_cadena_cabeza
  USING (tenant_id = current_setting('app.tenant_id', true))
  WITH CHECK (tenant_id = current_setting('app.tenant_id', true));

-- Reconciliar grants de tabla explícitos. Los grants de columna inesperados
-- fallan cerrados: requieren reparación operativa, no un replay verde.
DO $$
DECLARE
  rol text;
BEGIN
  IF EXISTS (
    SELECT 1
    FROM pg_catalog.pg_attribute
    WHERE attrelid IN (
      'public.bitacora_auditoria'::regclass,
      'public.auditoria_cadena_cabeza'::regclass
    )
      AND attnum > 0
      AND NOT attisdropped
      AND attacl IS NOT NULL
  ) THEN
    RAISE EXCEPTION
      'auditoría contiene grants de columna inesperados; reparar antes de continuar';
  END IF;

  FOR rol IN
    SELECT DISTINCT roles.rolname
    FROM pg_catalog.pg_class AS tablas
    CROSS JOIN LATERAL pg_catalog.aclexplode(
      COALESCE(
        tablas.relacl,
        pg_catalog.acldefault('r', tablas.relowner)
      )
    ) AS permisos
    JOIN pg_catalog.pg_roles AS roles
      ON roles.oid = permisos.grantee
    WHERE tablas.oid IN (
      'public.bitacora_auditoria'::regclass,
      'public.auditoria_cadena_cabeza'::regclass
    )
      AND permisos.grantee <> tablas.relowner
  LOOP
    EXECUTE pg_catalog.format(
      'REVOKE ALL PRIVILEGES ON TABLE public.bitacora_auditoria, public.auditoria_cadena_cabeza FROM %I CASCADE',
      rol
    );
  END LOOP;
END $$;

REVOKE ALL ON public.bitacora_auditoria FROM app_role, PUBLIC CASCADE;
REVOKE ALL ON public.auditoria_cadena_cabeza FROM app_role, PUBLIC CASCADE;
GRANT SELECT, INSERT ON public.bitacora_auditoria TO app_role;
GRANT SELECT ON public.auditoria_cadena_cabeza TO app_role;

-- Todo INSERT, incluso SQL directo vía app_role, queda serializado y debe
-- enlazar exactamente la cabeza actual. Las funciones SECURITY DEFINER son
-- necesarias porque app_role no puede mutar la tabla de cabeza.
CREATE OR REPLACE FUNCTION public.validar_enlace_auditoria()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  cabeza_actual text;
  tenant_contexto text;
BEGIN
  tenant_contexto := current_setting('app.tenant_id', true);
  IF tenant_contexto IS NULL
     OR public.auditoria_trim_ecmascript(tenant_contexto) = ''
     OR NEW.tenant_id IS DISTINCT FROM tenant_contexto THEN
    RAISE EXCEPTION
      'tenant de auditoría no coincide con el contexto verificado'
      USING ERRCODE = '42501';
  END IF;

  -- hash_version=1 queda permitido por el CHECK sólo para preservar el
  -- histórico. Desde esta migración, toda escritura nueva debe usar v2.
  IF NEW.hash_version IS DISTINCT FROM 2 THEN
    RAISE EXCEPTION
      'nuevos eventos de auditoría requieren hash_version 2'
      USING ERRCODE = '23514';
  END IF;

  PERFORM pg_advisory_xact_lock(
    hashtextextended('auditoria:' || NEW.tenant_id, 0::bigint)
  );

  SELECT head_hash
  INTO cabeza_actual
  FROM public.auditoria_cadena_cabeza
  WHERE tenant_id = NEW.tenant_id;

  IF FOUND THEN
    IF NEW.prev_hash IS DISTINCT FROM cabeza_actual THEN
      RAISE EXCEPTION
        'prev_hash no coincide con la cabeza actual de auditoría'
        USING ERRCODE = '23514';
    END IF;
  ELSE
    IF NEW.prev_hash IS NOT NULL OR EXISTS (
      SELECT 1
      FROM public.bitacora_auditoria
      WHERE tenant_id = NEW.tenant_id
    ) THEN
      RAISE EXCEPTION
        'cadena de auditoría sin cabeza válida'
        USING ERRCODE = '23514';
    END IF;
  END IF;

  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.avanzar_cabeza_auditoria()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
BEGIN
  IF TG_OP <> 'INSERT'
     OR TG_RELID <> 'public.bitacora_auditoria'::regclass
     OR NEW.hash_version IS DISTINCT FROM 2
     OR NEW.tenant_id IS DISTINCT FROM
       current_setting('app.tenant_id', true) THEN
    RAISE EXCEPTION
      'invocación inválida del avance de cabeza de auditoría'
      USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.auditoria_cadena_cabeza (tenant_id, head_hash)
  VALUES (NEW.tenant_id, NEW.hash)
  ON CONFLICT (tenant_id) DO UPDATE
  SET head_hash = EXCLUDED.head_hash;
  RETURN NEW;
END $$;

-- CREATE OR REPLACE conserva ACL previas: eliminar grants explícitos a
-- cualquier rol no-owner, además de PUBLIC/app_role.
DO $$
DECLARE
  rol text;
BEGIN
  FOR rol IN
    SELECT DISTINCT roles.rolname
    FROM pg_catalog.pg_proc AS funciones
    CROSS JOIN LATERAL pg_catalog.aclexplode(
      COALESCE(
        funciones.proacl,
        pg_catalog.acldefault('f', funciones.proowner)
      )
    ) AS permisos
    JOIN pg_catalog.pg_roles AS roles
      ON roles.oid = permisos.grantee
    WHERE funciones.oid IN (
      'public.validar_enlace_auditoria()'::regprocedure,
      'public.avanzar_cabeza_auditoria()'::regprocedure
    )
      AND permisos.grantee <> funciones.proowner
  LOOP
    EXECUTE pg_catalog.format(
      'REVOKE ALL ON FUNCTION public.validar_enlace_auditoria(), public.avanzar_cabeza_auditoria() FROM %I CASCADE',
      rol
    );
  END LOOP;
END $$;

REVOKE ALL ON FUNCTION public.validar_enlace_auditoria()
  FROM PUBLIC, app_role CASCADE;
REVOKE ALL ON FUNCTION public.avanzar_cabeza_auditoria()
  FROM PUBLIC, app_role CASCADE;

DROP TRIGGER IF EXISTS trg_auditoria_validar_enlace
  ON public.bitacora_auditoria;
CREATE TRIGGER trg_auditoria_validar_enlace
  BEFORE INSERT ON public.bitacora_auditoria
  FOR EACH ROW EXECUTE FUNCTION public.validar_enlace_auditoria();

DROP TRIGGER IF EXISTS trg_auditoria_avanzar_cabeza
  ON public.bitacora_auditoria;
CREATE TRIGGER trg_auditoria_avanzar_cabeza
  AFTER INSERT ON public.bitacora_auditoria
  FOR EACH ROW EXECUTE FUNCTION public.avanzar_cabeza_auditoria();

COMMIT;
