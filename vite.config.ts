import { defineConfig } from "vite";
// @ts-expect-error The deployment build runs in Node; app tsconfig stays DOM-only.
import { mkdir, writeFile } from "node:fs/promises";

export default defineConfig({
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
  },
  test: {
    environment: "node",
  },
});
