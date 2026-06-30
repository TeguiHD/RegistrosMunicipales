import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    env: {
      DATABASE_URL: "postgres://alertas:alertas_dev@localhost:5432/alertas",
    },
  },
});
