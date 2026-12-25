import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";
import { createApi } from "./server/api.ts";

export default defineConfig({
  plugins: [
    react(),
    {
      name: "release-reel-export-api",
      configureServer(server) {
        const api = createApi();
        server.middlewares.use((req, res, next) => {
          void api.handle(req, res).then((handled) => {
            if (!handled) next();
          });
        });
        server.httpServer?.once("close", () => void api.close());
      },
    },
  ],
  server: { host: "127.0.0.1" },
  build: { target: "es2023", assetsInlineLimit: 0 },
  test: {
    projects: [
      { extends: true, test: { name: "unit", include: ["tests/unit/**/*.test.ts"] } },
      {
        extends: true,
        test: {
          name: "component",
          include: ["tests/component/**/*.test.tsx"],
          environment: "jsdom",
          setupFiles: ["tests/component/setup.ts"],
        },
      },
      {
        extends: true,
        test: { name: "integration", include: ["tests/integration/**/*.test.ts"], testTimeout: 60_000 },
      },
    ],
  },
});
