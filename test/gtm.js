import { initConsentBanner } from "../src/index.js";
import { googleTagManager } from "../src/google-tag-manager.js";

initConsentBanner({
  policyUrl: "#policy",
  revision: "test-1",
  storageKey: "test-gtm",
  categories: [{
    id: "analytics",
    label: "Analytics",
    description: "Measures visits.",
    ...googleTagManager({ containerId: "GTM-TEST", measurementIds: ["G-TEST"] }),
  }],
});
