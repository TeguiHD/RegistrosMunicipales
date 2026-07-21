export function requiredTestDatabaseUrl(
  name: "DATABASE_URL" | "APP_DATABASE_URL",
): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(
      `${name} es obligatoria; los tests de DB no tienen fallback a desarrollo`,
    );
  }
  return value;
}
