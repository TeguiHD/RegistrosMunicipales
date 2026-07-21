import { closeAuthDatabase } from "./auth.js";
import { seed } from "./seed.js";

async function main(): Promise<void> {
  try {
    const { tenantId, adminEmail } = await seed();
    console.log(`seed OK: tenantId=${tenantId} adminEmail=${adminEmail}`);
  } catch (error: unknown) {
    console.error("seed FALLÓ:", error);
    process.exitCode = 1;
  } finally {
    await closeAuthDatabase();
  }
}

void main().catch((error: unknown) => {
  console.error("seed FALLÓ al cerrar la conexión de autenticación:", error);
  process.exitCode = 1;
});
