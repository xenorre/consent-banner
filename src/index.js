import { DAY_MS, makeDecision, readDecision, sameDecision } from "./decision.js";
import { messages } from "./messages.js";
import { renderBanner } from "./view.js";

let mounted = false;

function validate(config) {
  const { categories, revision, storageKey = "consent-banner", maxAgeDays = 180,
    theme = "auto", variant = "modal" } = config;
  if (!Array.isArray(categories)) throw new TypeError("Set categories to an array of optional purposes.");
  if (typeof revision !== "string" || !revision.trim()) throw new TypeError("A consent revision is required.");
  if (typeof storageKey !== "string" || !storageKey.trim()) throw new TypeError("Invalid storage key.");
  const maxAge = maxAgeDays * DAY_MS;
  if (!Number.isSafeInteger(maxAgeDays) || maxAgeDays < 1 || !Number.isSafeInteger(Date.now() + maxAge)) {
    throw new TypeError("maxAgeDays must be a positive whole number of days.");
  }
  if (!["auto", "light", "dark"].includes(theme) || !["modal", "bar", "card", "inline"].includes(variant)) {
    throw new TypeError("Unknown consent banner theme or layout.");
  }
  const ids = new Set();
  for (const { id, label, description, onGrant, onDeny } of categories) {
    if (typeof id !== "string" || !/^[a-z][a-z0-9-]*$/.test(id) || id === "necessary" || ids.has(id)) {
      throw new TypeError("Use unique optional purpose IDs containing lowercase letters, digits and hyphens.");
    }
    if (typeof label !== "string" || !label.trim() || typeof description !== "string" || !description.trim()) {
      throw new TypeError("Each optional purpose needs a label and description.");
    }
    if ((onGrant !== undefined && typeof onGrant !== "function") ||
        (onDeny !== undefined && typeof onDeny !== "function")) throw new TypeError("Invalid purpose callback.");
    ids.add(id);
  }
  return { revision, storageKey, maxAge, theme, variant, ids: [...ids] };
}

export function initConsentBanner(config) {
  const { revision, storageKey, maxAge, theme, variant, ids } = validate(config);
  const categories = config.categories.map(category => ({ ...category }));
  if (!categories.length) {
    return { openSettings: () => {}, hasConsent: id => id === "necessary", getDecision: () => null, destroy: () => {} };
  }
  if (mounted) throw new Error("A consent banner is already mounted on this page.");
  if (!document.body) throw new Error("Mount the consent banner after the document body exists.");
  const locale = Intl.getCanonicalLocales(config.locale ?? (document.documentElement.lang || "en"))[0];
  const baseLanguage = locale.split("-")[0];
  const copy = { ...(baseLanguage === "pl" ? messages.pl : messages.en), ...config.messages };
  if (typeof config.policyUrl !== "string" || !config.policyUrl.trim()) {
    throw new TypeError("A cookie policy URL is required.");
  }
  const mount = config.mount ?? document.body;
  if (!(mount instanceof HTMLElement) || !mount.isConnected || mount.ownerDocument !== document) {
    throw new TypeError("Mount the consent banner in a connected element of the current document.");
  }
  const policyUrl = new URL(config.policyUrl, document.baseURI);
  if (!["https:", "http:"].includes(policyUrl.protocol)) throw new TypeError("Invalid cookie policy URL.");
  const modal = variant === "modal";
  const fragmentOnly = config.policyUrl.trim().startsWith("#");
  const normalizePath = path => path.replace(/\/+$/, "");
  const onPolicyRoute = () => policyUrl.origin === location.origin &&
    normalizePath(policyUrl.pathname) === normalizePath(location.pathname) &&
    (!fragmentOnly || policyUrl.hash === location.hash);
  const view = renderBanner({ categories, copy, locale, policyUrl: policyUrl.href, theme, variant });
  const stopListening = new AbortController();
  const listen = { signal: stopListening.signal };
  const running = new Map();
  const denyKey = storageKey + ":volatile-denial";
  let decision = null;
  let opener = null;
  let expiryTimer;
  let volatile = false;
  let destroyed = false;
  let followPolicy = false;

  function readLocal() {
    try {
      const raw = localStorage.getItem(storageKey);
      const { record, expired } = readDecision(raw, revision, ids, maxAge);
      if (expired) {
        try {
          if (localStorage.getItem(storageKey) === raw) localStorage.removeItem(storageKey);
        } catch { /* Expired choices are ignored even in read-only storage. */ }
      }
      return { ok: true, record };
    } catch {
      return { ok: false, record: null };
    }
  }

  function sessionDenial() {
    try {
      return sessionStorage.getItem(denyKey) === "1";
    } catch {
      return false;
    }
  }

  function storedDecision() {
    return sessionDenial() ? null : readLocal().record;
  }

  function report(error, phase, category) {
    if (typeof config.onError === "function") {
      try {
        config.onError(error, { phase, category });
        return;
      } catch (reportError) {
        console.error(reportError);
      }
    }
    console.error("[consent-banner]", phase, category ?? "", error);
  }

  function updateInputs() {
    for (const [id, input] of view.inputs) input.checked = decision?.choices[id] === true;
  }

  function stopPurpose(category, run) {
    running.delete(category.id);
    run.abort.abort();
    try {
      run.cleanup?.();
    } catch (error) {
      report(error, "deny", category.id);
    }
  }

  function scheduleExpiry() {
    clearTimeout(expiryTimer);
    if (decision && !volatile) {
      expiryTimer = window.setTimeout(sync, Math.max(1, Math.min(DAY_MS, decision.expiresAt - Date.now())));
    }
  }

  function renderPrompt() {
    const policyVisible = modal && onPolicyRoute();
    const prompt = !decision && !policyVisible;

    if (modal) {
      if (prompt && view.status.parentElement !== view.banner) view.banner.append(view.status);
      if (!prompt && view.status.parentElement === view.banner) view.reopen.after(view.status);
      if (prompt && !view.banner.open && !view.dialog.open) view.banner.showModal();
      else if (!prompt && view.banner.open) view.banner.close();
    } else {
      view.banner.hidden = !prompt;
    }
    view.reopen.hidden = prompt;
    view.root.toggleAttribute("data-decided", !prompt);
  }

  function apply(next, { initial = false, canReload = true, notify } = {}) {
    const previous = decision;
    decision = next;
    renderPrompt();
    updateInputs();
    scheduleExpiry();

    let reload = false;
    for (const category of categories) {
      const granted = next?.choices[category.id] === true;
      const wasGranted = previous?.choices[category.id] === true;
      if (granted || (!initial && !wasGranted)) continue;
      const run = running.get(category.id);
      if (run) stopPurpose(category, run);
      try {
        category.onDeny?.();
      } catch (error) {
        report(error, "deny", category.id);
      }
      reload ||= Boolean(run && category.reloadOnRevoke);
    }
    notify?.();
    if (destroyed) return;
    if (reload && canReload) {
      window.location.reload();
      return;
    }

    for (const category of categories) {
      if (!category.onGrant || next?.choices[category.id] !== true || running.has(category.id)) continue;
      const run = { abort: new AbortController(), cleanup: undefined };
      running.set(category.id, run);
      try {
        run.cleanup = category.onGrant({ signal: run.abort.signal });
        if (run.abort.signal.aborted) run.cleanup?.();
      } catch (error) {
        stopPurpose(category, run);
        report(error, "grant", category.id);
      }
    }
  }

  function sync() {
    if (destroyed || volatile) return;
    const locallyStored = readLocal();
    const denyInSession = sessionDenial();
    const next = denyInSession ? null : locallyStored.record;
    if (sameDecision(decision, next, ids)) {
      scheduleExpiry();
      return;
    }
    apply(next, { canReload: locallyStored.ok || denyInSession });
  }

  function openSettings() {
    if (destroyed || view.dialog.open) return;
    opener = document.activeElement;
    updateInputs();
    view.dialog.showModal();
  }

  function choose(action, fromBanner) {
    const choices = Object.fromEntries(ids.map(id => [
      id, action === "accept" || (action === "save" && view.inputs.get(id).checked),
    ]));
    let record = makeDecision(revision, locale, choices, maxAge);
    let staleGrant = false;
    let canReload = true;
    try {
      if (sessionDenial()) sessionStorage.removeItem(denyKey);
      localStorage.setItem(storageKey, JSON.stringify(record));
      volatile = false;
    } catch {
      volatile = true;
      try { localStorage.removeItem(storageKey); } catch { /* Storage may be read-only. */ }
      const remaining = readLocal();
      staleGrant = remaining.record ? Object.values(remaining.record.choices).includes(true) : !remaining.ok;
      canReload = remaining.ok && !staleGrant;
      if (!canReload) {
        try {
          sessionStorage.setItem(denyKey, "1");
          canReload = true;
        } catch { /* Keep the failed write fail-closed for this document. */ }
      }
      record = makeDecision(revision, locale, Object.fromEntries(ids.map(id => [id, false])), maxAge);
    }

    const status = volatile ? (staleGrant ? copy.staleStorageError : copy.storageError) : "";
    apply(record, {
      canReload,
      notify: () => {
        if (view.dialog.open) view.dialog.close();
        else if (fromBanner) view.reopen.focus({ preventScroll: true });
        view.status.textContent = status;
        try {
          config.onDecision?.(record, { action, persisted: !volatile });
        } catch (error) {
          report(error, "decision");
        }
      },
    });
  }

  if (modal) {
    view.banner.addEventListener("cancel", event => event.preventDefault(), listen);
    window.addEventListener("hashchange", renderPrompt, listen);
  }

  view.dialog.addEventListener("close", () => {
    if (view.dialog.open) return;
    if (!followPolicy) {
      renderPrompt();
      if (opener?.isConnected && opener.getClientRects().length) opener.focus({ preventScroll: true });
      else if (!view.reopen.hidden) view.reopen.focus();
      else view.settings.focus();
    }
    followPolicy = false;
    opener = null;
  }, listen);

  function followPolicyLink(event) {
    if (!event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey &&
        policyUrl.hash && policyUrl.origin === location.origin &&
        policyUrl.pathname === location.pathname && policyUrl.search === location.search) {
      if (view.dialog.open) {
        followPolicy = true;
        view.dialog.close();
      }
      if (modal && view.banner.open) view.banner.close();
    }
  }

  view.dialogPolicy.addEventListener("click", followPolicyLink, listen);
  if (modal) view.bannerPolicy.addEventListener("click", followPolicyLink, listen);

  document.addEventListener("click", event => {
    const target = event.target instanceof Element
      ? event.target.closest("[data-cb-action], button[data-consent-settings]")
      : null;
    if (!target || event.defaultPrevented || target.disabled) return;
    if (target.matches("button[data-consent-settings]")) {
      openSettings();
      return;
    }
    if (!view.root.contains(target)) return;
    const action = target.dataset.cbAction;
    if (action === "settings") openSettings();
    else if (action === "close") view.dialog.close();
    else choose(action, view.banner.contains(target));
  }, listen);

  window.addEventListener("storage", event => {
    if (event.key === storageKey || event.key === null) sync();
  }, listen);
  window.addEventListener("pageshow", sync, listen);
  window.addEventListener("focus", sync, listen);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") sync();
  }, listen);

  function getDecision() {
    if (decision && (Date.now() >= decision.expiresAt || Date.now() < decision.decidedAt)) sync();
    return decision;
  }

  mount.append(view.root);
  if (sessionDenial()) view.status.textContent = copy.staleStorageError;
  mounted = true;
  apply(storedDecision(), { initial: true });

  return {
    openSettings,
    getDecision,
    hasConsent: id => id === "necessary" || getDecision()?.choices[id] === true,
    destroy() {
      if (destroyed) return;
      destroyed = true;
      stopListening.abort();
      clearTimeout(expiryTimer);
      decision = null;
      for (const category of categories) {
        const run = running.get(category.id);
        if (run) stopPurpose(category, run);
      }
      if (view.dialog.open) view.dialog.close();
      if (modal && view.banner.open) view.banner.close();
      view.root.remove();
      mounted = false;
    },
  };
}
