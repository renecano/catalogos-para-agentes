import { defineConfig } from "vitest/config";

export default defineConfig({
  test: { include: ["pruebas/e2e/*.test.ts"], globalSetup: process.env.URL_BASE ? [] : ["pruebas/e2e/servidor.ts"], testTimeout: 30_000 },
});
