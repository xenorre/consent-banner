import { initConsentBanner } from "../src/index.js";

const here = new URL(location.href);
const params = here.searchParams;
const variant = ["bar", "card", "inline"].includes(params.get("variant")) ? params.get("variant") : "bar";
const theme = ["light", "dark", "auto"].includes(params.get("theme")) ? params.get("theme") : "light";
const locale = params.get("locale") === "pl" ? "pl" : "en";
const storageKey = "consent-banner-demo";
const form = document.querySelector("form");
const analyticsState = document.querySelector("#analytics-state");
const mediaState = document.querySelector("#media-state");
form.elements.variant.value = variant;
form.elements.theme.value = theme;
form.elements.locale.value = locale;

document.querySelector("#reset").addEventListener("click", () => {
  localStorage.removeItem(storageKey);
  location.reload();
});

const purposes = {
  en: {
    analytics: ["Analytics", "Requests a local test file to demonstrate optional website measurement."],
    media: ["Embedded media", "Loads a local frame as a substitute for an external media player."],
  },
  pl: {
    analytics: ["Analityka", "Pobiera lokalny plik testowy, aby zademonstrować opcjonalny pomiar korzystania ze strony."],
    media: ["Osadzone multimedia", "Ładuje lokalną ramkę, która zastępuje zewnętrzny odtwarzacz."],
  },
}[locale];

here.hash = "demo-policy";
initConsentBanner({
  variant,
  theme,
  locale,
  revision: "demo-v1",
  storageKey,
  policyUrl: here.href,
  mount: document.querySelector("#inline-slot"),
  categories: [
    {
      id: "analytics",
      label: purposes.analytics[0],
      description: purposes.analytics[1],
      onGrant({ signal }) {
        analyticsState.textContent = "On";
        fetch("./analytics.json", { signal }).catch(error => {
          if (!signal.aborted) console.error(error);
        });
        return () => { analyticsState.textContent = "Off"; };
      },
    },
    {
      id: "media",
      label: purposes.media[0],
      description: purposes.media[1],
      onGrant() {
        const frame = document.createElement("iframe");
        frame.src = "./media.html";
        frame.title = "Example media player";
        document.querySelector("#media").append(frame);
        mediaState.textContent = "On";
        return () => {
          frame.remove();
          mediaState.textContent = "Off";
        };
      },
    },
  ],
});
