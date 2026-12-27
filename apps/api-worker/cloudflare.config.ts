import { bindings, defineConfig } from "cf/config";
import * as entrypoint from "./src/index.ts" with { type: "cf-worker" };

export default defineConfig({
  worker: {
    name: "skillhub-api",
    entrypoint,
    compatibilityDate: "2026-12-25",
    compatibilityFlags: ["nodejs_compat"],
    observability: {
      enabled: true,
      logs: { enabled: true, headSamplingRate: 1 },
      traces: { enabled: true, headSamplingRate: 0.1 },
    },
    env: {
      DB: bindings.d1({ id: "46672a51-f721-4311-8c4d-db233f93e231" }),
      AI: bindings.ai({ dev: { remote: true } }),
      SCANNER_VERSION: bindings.text("1.0.0"),
      RULESET_VERSION: bindings.text("1.1.0"),
      ENVIRONMENT: bindings.text("production"),
      CORS_ORIGINS: bindings.text(
        "https://skillhub-web.malleshyadav49712.workers.dev,http://localhost:3000,http://127.0.0.1:3000",
      ),
    },
  },
});
