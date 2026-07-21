import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    fileParallelism: false,
    globalSetup: "../../scripts/vitest-database-global-setup.mjs",
    include: ["test/**/*.e2e.spec.ts"],
    maxWorkers: 1,
  },
});
