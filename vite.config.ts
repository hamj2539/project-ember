import { defineConfig } from "vite";
// @ts-expect-error The deployment build runs in Node; app tsconfig stays DOM-only.
import { mkdir, writeFile } from "node:fs/promises";
// @ts-expect-error The deployment build runs in Node; app tsconfig stays DOM-only.
import { resolve } from "node:path";

export default defineConfig({
  resolve: {
    alias: {
      phaser: resolve(
        "node_modules/phaser/dist/phaser-arcade-physics.min.js",
      ),
    },
  },
  plugins: [
    {
      name: "project-ember-sites-worker",
      async closeBundle() {
        await mkdir("dist/server", { recursive: true });
        await writeFile(
          "dist/server/index.js",
          `export default {
  async fetch(request, env) {
    const response = await env.ASSETS.fetch(request);
    if (response.status !== 404) return response;
    const url = new URL(request.url);
    url.pathname = "/index.html";
    return env.ASSETS.fetch(new Request(url, request));
  }
};`,
          "utf8",
        );
      },
    },
  ],
  server: {
    host: true,
  },
  build: {
    target: "es2022",
    outDir: "dist/client",
    emptyOutDir: true,
    // Phaser's smallest bundled distribution is the Arcade-only build at
    // ~1.27 MB minified. Keep the warning just above that intentional vendor
    // baseline so future engine growth still fails the size signal.
    chunkSizeWarningLimit: 1300,
    rollupOptions: {
      output: {
        manualChunks(id) {
          return id.includes("node_modules/phaser") ? "phaser" : undefined;
        },
      },
    },
  },
  test: {
    environment: "node",
  },
});
