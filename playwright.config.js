import { defineConfig } from "@playwright/test";

const port = 4297;
const baseURL = "http://127.0.0.1:" + port;
export default defineConfig({
  testDir: "./test",
  testMatch: "**/*.spec.js",
  use: { baseURL },
  webServer: {
    command: "node test/server.mjs",
    env: { CONSENT_DEMO_PORT: String(port) },
    url: baseURL + "/examples/",
  },
});
