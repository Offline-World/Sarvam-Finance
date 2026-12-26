import { defineConfig } from "vitest/config";

// Lets tests use the "@/" paths from tsconfig.json.
export default defineConfig({ resolve: { tsconfigPaths: true }, test: { setupFiles: ["./src/test-setup.ts"] } });
