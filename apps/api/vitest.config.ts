import { configDefaults, defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    exclude: [...configDefaults.exclude, "test/**/*.e2e.spec.ts"],
    globals: false,
    globalSetup: "../../scripts/vitest-database-global-setup.mjs",
  },
});
