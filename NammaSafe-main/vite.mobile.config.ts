import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import { tanstackRouter } from "@tanstack/router-plugin/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";
import { resolveMobileApi } from "./scripts/api-build-config";

const root = (relative: string) => fileURLToPath(new URL(relative, import.meta.url));

export default defineConfig(({ mode }) => {
  const config = resolveMobileApi(mode, loadEnv(mode, root("./"), "VITE_"));
  return {
    root: root("./mobile"),
    envDir: root("./"),
    publicDir: root("./public"),
    resolve: { alias: { "@": root("./src") } },
    define: {
      "import.meta.env.VITE_MOBILE_BUILD": JSON.stringify("true"),
      "import.meta.env.VITE_API_BASE_URL": JSON.stringify(config.apiBaseUrl),
      "import.meta.env.VITE_USE_MOCK_API": JSON.stringify("false"),
    },
    plugins: [
      {
        name: "nammasafe-mobile-api-profile",
        generateBundle() {
          this.emitFile({
            type: "asset",
            fileName: "nammasafe-api-profile.json",
            source: JSON.stringify(config),
          });
        },
      },
      tanstackRouter({
        target: "react",
        autoCodeSplitting: true,
        routesDirectory: root("./src/routes"),
        generatedRouteTree: root("./src/routeTree.gen.ts"),
      }),
      react(),
      tailwindcss(),
    ],
    build: { outDir: root("./dist/mobile"), emptyOutDir: true },
  };
});
