import { defineConfig } from "vite";

export default defineConfig({
  plugins: [
    {
      name: "project-ember-sites-worker",
      generateBundle() {
        this.emitFile({
          type: "asset",
          fileName: "server/index.js",
          source: `export default {
  async fetch(request, env) {
    const response = await env.ASSETS.fetch(request);
    if (response.status !== 404) return response;
    const url = new URL(request.url);
    url.pathname = "/index.html";
    return env.ASSETS.fetch(new Request(url, request));
  }
};`,
        });
      },
    },
  ],
  server: {
    host: true,
  },
  build: {
    target: "es2022",
  },
  test: {
    environment: "node",
  },
});
