import { seed } from "./seed.js";

// `process.exit(...)` explícito porque `./auth.js` abre su propio pool de
// conexión (module-level, en auth.ts) que nunca se cierra: sin este exit el
// proceso Node queda colgado indefinidamente aunque `seed()` ya haya
// terminado y cerrado SU propia conexión (verificado: sin esto, `node
// dist/seed-cli.js` no retorna nunca).
seed()
  .then(({ tenantId, adminEmail }) => {
    console.log(`seed OK: tenantId=${tenantId} adminEmail=${adminEmail}`);
    process.exit(0);
  })
  .catch((error: unknown) => {
    console.error("seed FALLÓ:", error);
    process.exit(1);
  });
