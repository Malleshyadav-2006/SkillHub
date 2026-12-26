import { bindings, defineConfig, defineWorker } from "cf/config";

export default defineConfig({
  worker: defineWorker({
    name: "skillhub-web",
    entrypoint: "vinext/server/fetch-handler",
    compatibilityDate: "2026-12-25",
    observability: {
      enabled: true,
      logs: { enabled: true, headSamplingRate: 1 },
      traces: { enabled: true, headSamplingRate: 0.1 },
    },
    assets: {
      htmlHandling: "none",
      notFoundHandling: "none",
      runWorkerFirst: ["/*", "!/_next/static/*", "!/*/_next/static/*", "!/illustrations/*"],
    },
    env: {
      ASSETS: bindings.assets(),
      IMAGES: bindings.images(),
      API: bindings.worker({ worker: "skillhub-api" }),
      NEXT_PUBLIC_API_URL: bindings.text("https://skillhub-api.malleshyadav49712.workers.dev"),
    },
  }),
});
