import { bindings, defineConfig } from "cf/config";
export default defineConfig({
  worker: {
    name: "saint-romain-la-motte-demo",
    entrypoint: "./src/worker.mjs",
    compatibilityDate: "2026-12-01",
    workersDev: true,
    previewUrls: false,
    assets: { runWorkerFirst: true, htmlHandling: "none", notFoundHandling: "none" },
    env: { ASSETS: bindings.assets() },
  },
});
