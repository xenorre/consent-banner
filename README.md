# Consent Banner

A dependency-free JavaScript banner for purpose-based website consent. The initial choices, settings dialog and persistent privacy control follow the flow used by Deezby, Objechane and eZwierzak. The package includes TypeScript 5 types, English and Polish copy, and an opt-in Google Tag Manager adapter for GA4.

## Install

Once the repository and the corresponding Git tag are public, install from GitHub using the repository owner's handle.

```sh
npm install github:OWNER/consent-banner#v0.1.0
```

From a local checkout, run `npm pack` and install the resulting tarball with `npm install /path/to/consent-banner-0.1.0.tgz`.

## Quick start

Run this in the browser once, after the document has a body. Load the stylesheet from your global layout. The hook below shows where to start a local analytics integration and how to stop it when the choice changes.

```js
import { initConsentBanner } from 'consent-banner';
import 'consent-banner/style.css';
import { startAnalytics } from './analytics.js';

const consent = initConsentBanner({
  revision: '2026-11-29.1',
  storageKey: 'my-site:consent',
  policyUrl: '/cookies/',
  locale: 'en',
  variant: 'modal',
  theme: 'auto',
  categories: [{
    id: 'analytics',
    label: 'Audience measurement',
    description: 'Measures visits and page interactions to improve this website.',
    onGrant({ signal }) {
      // startAnalytics must start work inside this call and return a stop function.
      return startAnalytics({ signal });
    },
  }],
});

// Check actual consent again before sending an optional application event.
if (consent.hasConsent('analytics')) {
  // Send through your analytics integration.
}
```

In Astro, import the CSS in the global layout and put the initializer inside a client `<script>`. In React or Next.js, initialize in a persistent client component after mount and return `() => consent.destroy()` for teardown. Keep any third-party script that requires a page reload on withdrawal in the persistent app shell. Imports are safe in SSR.

For plain HTML, self-host the entire `src/` directory so its relative imports resolve. Load `/vendor/consent-banner/style.css` with a stylesheet link and import `initConsentBanner` from `/vendor/consent-banner/index.js` inside a `type="module"` application script. The [browser demo](examples/index.html) uses this pattern and requires no build.

In modal mode, the policy route stays accessible before a choice. Use a dedicated policy URL, or a fragment-only URL such as `#cookie-policy` for a policy section on the current page.

Add the following button anywhere you already surface the privacy policy. The banner also provides a persistent settings button after a choice.

```html
<button type="button" aria-haspopup="dialog" data-consent-settings>
  Cookie settings
</button>
```

## Use with GA4 through GTM

Spread the adapter into the analytics purpose.

```js
import { googleTagManager } from 'consent-banner/google-tag-manager';

const analytics = {
  id: 'analytics',
  label: 'Audience measurement',
  description: 'Google Analytics 4 measures visits and page interactions.',
  ...googleTagManager({
    containerId: 'GTM-EXAMPLE',
    measurementIds: ['G-EXAMPLE'],
    cookieMaxAgeDays: 180,
  }),
};
```

Use a container dedicated to GA4 and list every GA4 measurement ID in that container. Remove any HTML snippets, GTM `noscript` iframe, standalone Google tag and preconnects that would initialize the same optional integration outside this adapter. The adapter queues denied defaults and the analytics grant before inserting the container. Advertising consent stays denied. After withdrawal it disables GA4 for the configured IDs, removes the script and matching first-party cookies, and reloads when the denied state can be applied on the next page load.

Configure the live Google tag and triggers to respect `analytics_storage`. Check the real container with Tag Assistant and the browser Network panel in fresh, accepted and withdrawn states. Audit all tags, custom templates and destinations, including links to advertising products. Match the real cookie lifetime and update behavior to the policy. See [Google's overview of Basic Consent Mode](https://developers.google.com/tag-platform/security/concepts/consent-mode) and the [deployment guide](docs/compliance.md).

With custom GA4 settings, provide `cookiePaths` and `cookieDomains` for cleanup as applicable. The defaults cover `/`, the host and parent-domain candidates. Use `additionalCookieNames` for custom first-party GA cookies that you have verified. `nonce` applies a CSP nonce to the dynamically inserted script. JavaScript cannot delete HttpOnly or third-party cookies. Service-specific cleanup belongs in the integration that owns them.

## Configuration

| Setting | Behavior |
| --- | --- |
| `revision` | Required identifier for the disclosed purposes, vendors and policy. Change it when terms materially change. |
| `policyUrl` | Required URL for a full, publicly accessible disclosure when optional purposes are configured. |
| `categories` | Optional purpose IDs, labels and descriptions. Add one entry per independently selectable purpose. An empty array disables the UI. |
| `storageKey` | Defaults to `consent-banner`. Give each independent site or consent scope on the same origin its own key. |
| `maxAgeDays` | Defaults to 180 for consent and refusal. Applies from the time of the decision. |
| `locale` | Defaults to the page's `lang`, or English if absent. Built-in messages use Polish for `pl` and English otherwise. Supply all UI messages for other languages. |
| `messages` | Override UI copy, including `summary`, `accept`, `reject` and `necessaryDescription`. Keep the actions explicit. |
| `variant` | `modal` (default) requires a choice before interacting with the page. `bar` is a centered bottom bar, `card` a corner card and `inline` an in-flow first layer. |
| `theme` | System preference by default. Choose `light` or `dark` to match your site. |
| `mount` | Defaults to `document.body`. For `inline`, pass a connected container near the main content so the initial choices are easy to find. |
| `onDecision` | Receives each explicit action, the effective decision and whether it was persisted. Use it to connect an evidence record if your deployment calls for one. |
| `onError` | Receives errors from integration or decision callbacks. |

`openSettings()` opens the dialog. `getDecision()` returns the current immutable record or `null`. `hasConsent(id)` checks a single purpose. `destroy()` detaches the interface and stops active integration hooks without changing stored preferences.

Each optional purpose can define `onGrant({ signal })` and `onDeny()`. Register optional requests, scripts, iframe URLs and events **inside** the grant lifecycle. Abort in-flight work with the signal and return synchronous cleanup for remaining resources. For asynchronous imports, check `signal.aborted` before invoking the imported service, and avoid modules that start tracking on import. `onDeny` also runs at startup without a grant and can clear prior optional state. For third-party scripts that stay active after their nodes are removed, implement an immediate stop and set `reloadOnRevoke: true` to refresh when the next navigation can safely honor withdrawal.

### Styling

Apply CSS custom properties to `[data-consent-banner]` or define them on an ancestor. Both first-layer decision buttons use the same tokens.

```css
[data-consent-banner] {
  --cb-font: system-ui, sans-serif;
  --cb-radius: 1rem;
  --cb-button-radius: .65rem;
  --cb-accent: #075c55;
  --cb-bar-width: 62rem;
}
```

Other tokens include `--cb-surface`, `--cb-text`, `--cb-muted`, `--cb-border`, `--cb-action`, `--cb-hover`, `--cb-backdrop`, `--cb-card-width`, `--cb-modal-width`, `--cb-modal-section`, `--cb-decision`, `--cb-decision-text`, `--cb-shadow` and `--cb-z-index`. Verify focus visibility and the prominence of both actions after applying a site's CSS.

### Adopt from the original sites

| Site | Initial configuration |
| --- | --- |
| Deezby | `modal`, language from the current route, privacy link to the cookies section. Map your site colors to the CSS tokens. |
| Objechane | `modal`, `pl`, link to `/cookies/`, map your raised surface and border tokens. |
| eZwierzak | `modal`, `pl`, the site's existing localized cookies URL, map your ink, surface and line tokens. |

Use one analytics purpose and the GA4/GTM adapter while the existing analytics feature flag is enabled. Mount it in place of the site's previous component, and move custom analytics events behind `hasConsent('analytics')`. Use a fresh key for the new schema so the first choice is based on the current implementation and disclosures.

## Demo and checks

Use Node.js 22 or newer. Run `npm run demo` from a checkout, then open `http://127.0.0.1:4173`. The demo includes all four variants, both languages and separate analytics and embedded-media choices.

```sh
npm ci
npm test
npx playwright install chromium
npm run test:browser
npm pack --dry-run
```

The [deployment guide](docs/compliance.md) covers EU and Polish requirements, site-specific verification and consent records. MIT licensed.
