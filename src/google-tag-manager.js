const denied = Object.freeze({
  analytics_storage: "denied",
  ad_storage: "denied",
  ad_user_data: "denied",
  ad_personalization: "denied",
});

function clearCookies(names, configuredDomains, paths) {
  try {
    const host = location.hostname.split(".");
    const domains = configuredDomains ?? host.slice(0, -1).map((_, index) => host.slice(index).join("."));
    for (const name of names) {
      for (const domain of ["", ...domains]) {
        for (const path of paths) {
          document.cookie = name + "=; Max-Age=0; Path=" + path +
            (domain ? "; Domain=" + domain : "") + (location.protocol === "https:" ? "; Secure" : "");
        }
      }
    }
  } catch { /* Browser settings may block cookie access. */ }
}

export function googleTagManager({
  containerId, measurementIds, nonce, cookieMaxAgeDays = 180, cookieDomains, cookiePaths = ["/"], additionalCookieNames = [],
}) {
  if (typeof containerId !== "string" || !/^GTM-[A-Z0-9]+$/.test(containerId)) {
    throw new TypeError("Set a valid GTM container ID.");
  }
  if (!Array.isArray(measurementIds) || !measurementIds.length ||
      !measurementIds.every(id => typeof id === "string" && /^G-[A-Z0-9]+$/.test(id))) {
    throw new TypeError("List every GA4 measurement ID in the GTM container.");
  }
  if (!Number.isSafeInteger(cookieMaxAgeDays) || cookieMaxAgeDays < 1 ||
      !Number.isSafeInteger(cookieMaxAgeDays * 86_400)) {
    throw new TypeError("Set a positive GA4 cookie lifetime in whole days.");
  }
  if (cookieDomains !== undefined && (!Array.isArray(cookieDomains) ||
      !cookieDomains.every(domain => typeof domain === "string" && /^\.?[a-z0-9-]+(?:\.[a-z0-9-]+)*$/i.test(domain)))) {
    throw new TypeError("Invalid domain in GA4 cookie configuration.");
  }
  if (!Array.isArray(cookiePaths) || !cookiePaths.length ||
      !cookiePaths.every(path => typeof path === "string" && /^\/[^;\x00-\x1f\x7f]*$/.test(path))) {
    throw new TypeError("Invalid path in GA4 cookie configuration.");
  }

  if (!Array.isArray(additionalCookieNames) ||
      !additionalCookieNames.every(name => typeof name === "string" && /^[A-Za-z0-9_.-]+$/.test(name))) {
    throw new TypeError("Invalid name in GA4 cookie configuration.");
  }

  const names = new Set(["_ga", ...measurementIds.map(id => "_ga_" + id.slice(2)), ...additionalCookieNames]);
  const disableKeys = measurementIds.map(id => "ga-disable-" + id);
  const domains = cookieDomains?.slice();
  const paths = cookiePaths.slice();
  let started = false;

  function setDisabled(disabled) {
    for (const key of disableKeys) window[key] = disabled;
  }

  return {
    reloadOnRevoke: true,
    onDeny() {
      setDisabled(true);
      clearCookies(names, domains, paths);
    },
    onGrant() {
      // A previously executed tag cannot be unloaded by removing the script.
      if (started) {
        location.reload();
        return;
      }
      const layer = (window.dataLayer ??= []);
      function gtag() { layer.push(arguments); }

      gtag("consent", "default", { ...denied });
      gtag("set", "ads_data_redaction", true);
      gtag("set", "allow_google_signals", false);
      gtag("set", "allow_ad_personalization_signals", false);
      gtag("set", "cookie_expires", cookieMaxAgeDays * 86_400);
      gtag("set", "cookie_update", false);
      gtag("consent", "update", { ...denied, analytics_storage: "granted" });
      layer.push({ "gtm.start": Date.now(), event: "gtm.js" });
      const script = document.createElement("script");
      script.async = true;
      script.src = "https://www.googletagmanager.com/gtm.js?id=" + containerId;
      if (nonce) script.nonce = nonce;
      setDisabled(false);
      document.head.append(script);
      started = true;

      return () => {
        setDisabled(true);
        script.remove();
        gtag("consent", "update", { ...denied });
      };
    },
  };
}
