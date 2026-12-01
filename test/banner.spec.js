import { expect, test } from "@playwright/test";

const banner = page => page.locator(".cb-banner");
const dialog = page => page.getByRole("dialog", { name: "Cookie settings" });
const savedChoice = page => page.evaluate(() => JSON.parse(localStorage.getItem("consent-banner-demo")));
const settingsButton = page => page.locator(".cb-reopen");

test("requires a choice in the centered modal and exposes policy without saving one", async ({ page }) => {
  for (const viewport of [{ width: 1280, height: 800 }, { width: 320, height: 620 }]) {
    await page.setViewportSize(viewport);
    await page.goto("/examples/?theme=light");
    const prompt = page.getByRole("dialog", { name: "Cookies and privacy" });
    await expect(prompt).toBeVisible();
    await expect(prompt.getByRole("heading")).toBeFocused();
    const box = await prompt.boundingBox();
    expect(Math.abs(box.x + box.width / 2 - viewport.width / 2)).toBeLessThan(2);
    expect(Math.abs(box.y + box.height / 2 - viewport.height / 2)).toBeLessThan(2);
    expect(await prompt.evaluate(node => getComputedStyle(node, "::backdrop").backgroundColor))
      .not.toBe("rgba(0, 0, 0, 0)");
    await page.mouse.click(1, 1);
    await page.keyboard.press("Escape");
    await expect(prompt).toBeVisible();
    expect(await page.locator("[data-consent-settings]").evaluate(node => {
      node.focus();
      return document.activeElement === node;
    })).toBe(false);

    const settings = prompt.getByRole("button", { name: "Settings" });
    await settings.click();
    await expect(dialog(page)).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(settings).toBeFocused();
    await expect(prompt).toBeVisible();
    expect(await savedChoice(page)).toBeNull();

    await prompt.getByRole("link", { name: "Cookie policy" }).click();
    await expect(page).toHaveURL(/#demo-policy$/);
    await expect(prompt).toBeHidden();
    await expect(page.getByRole("heading", { name: "Demo cookie policy" })).toBeVisible();
    expect(await savedChoice(page)).toBeNull();
    await page.goBack();
    await expect(prompt).toBeVisible();
  }
  await banner(page).getByRole("button", { name: "Reject all" }).click();
  await expect(page.getByRole("heading", { name: "Optional services" })).toBeVisible();
});

test("blocks both optional requests before a choice, and remembers refusal", async ({ page }) => {
  const requests = [];
  page.on("request", request => {
    if (/\/(analytics\.json|media\.html)$/.test(request.url())) requests.push(request.url());
  });
  await page.goto("/examples/");
  await expect(banner(page)).toBeVisible();
  await expect(banner(page).getByRole("button", { name: "Reject all" })).toBeVisible();
  await expect(banner(page).getByRole("button", { name: "Accept all" })).toBeVisible();
  await expect(banner(page).getByText(/Analytics and Embedded media/)).toBeVisible();
  expect(await savedChoice(page)).toBeNull();
  await banner(page).getByRole("button", { name: "Reject all" }).click();
  await expect(settingsButton(page)).toBeFocused();
  expect((await savedChoice(page)).choices).toEqual({ analytics: false, media: false });
  await page.reload();
  await expect(banner(page)).toBeHidden();
  await expect(settingsButton(page)).toBeVisible();
  expect(requests).toEqual([]);
});

test("saves one purpose, restores it, and revokes it across tabs", async ({ page, context }) => {
  await page.goto("/examples/");
  await banner(page).getByRole("button", { name: "Settings" }).click();
  await expect(dialog(page)).toBeVisible();
  await expect(dialog(page).getByRole("checkbox", { name: "Analytics" })).not.toBeChecked();
  await expect(dialog(page).getByRole("checkbox", { name: "Embedded media" })).not.toBeChecked();
  await dialog(page).getByRole("checkbox", { name: "Analytics" }).check();
  const analytics = page.waitForRequest("**/analytics.json");
  await dialog(page).getByRole("button", { name: "Save choices" }).click();
  await analytics;
  await expect(page.locator("#analytics-state")).toHaveText("On");
  await expect(page.locator("#media-state")).toHaveText("Off");

  const second = await context.newPage();
  await second.goto("/examples/");
  await expect(second.locator("#analytics-state")).toHaveText("On");
  await expect(second.locator("#media-state")).toHaveText("Off");
  await second.locator("[data-consent-settings]").click();
  await dialog(second).getByRole("button", { name: "Reject all" }).click();
  await expect(second.locator("[data-consent-settings]")).toBeFocused();
  await expect(second.locator("#analytics-state")).toHaveText("Off");
  await expect(page.locator("#analytics-state")).toHaveText("Off");
  expect((await savedChoice(page)).choices).toEqual({ analytics: false, media: false });
});

test("supports keyboard settings and leaves draft choices unsaved on Escape", async ({ page }) => {
  await page.goto("/examples/?variant=inline");
  const trigger = banner(page).getByRole("button", { name: "Settings" });
  await trigger.focus();
  await page.keyboard.press("Enter");
  await expect(dialog(page).getByRole("heading", { name: "Cookie settings" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(dialog(page).getByRole("button", { name: "Close without saving" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(dialog(page).getByRole("checkbox", { name: "Analytics" })).toBeFocused();
  await page.keyboard.press("Space");
  await expect(dialog(page).getByRole("checkbox", { name: "Analytics" })).toBeChecked();
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
  expect(await savedChoice(page)).toBeNull();
  await page.keyboard.press("Enter");
  await expect(dialog(page).getByRole("checkbox", { name: "Analytics" })).not.toBeChecked();
  await dialog(page).getByRole("link", { name: "Cookie policy" }).click();
  await expect(page).toHaveURL(/#demo-policy$/);
  await expect(dialog(page)).toBeHidden();
});

test("acceptance expires in an open tab and removes the optional frame", async ({ page }) => {
  await page.clock.install();
  await page.goto("/examples/");
  await banner(page).getByRole("button", { name: "Accept all" }).click();
  await expect(page.locator("#analytics-state")).toHaveText("On");
  await expect(page.locator("#media iframe")).toHaveCount(1);
  await page.clock.fastForward(179 * 86_400_000);
  await expect(banner(page)).toBeHidden();
  await page.clock.fastForward(86_400_001);
  await expect(banner(page)).toBeVisible();
  await expect(page.locator("#analytics-state")).toHaveText("Off");
  await expect(page.locator("#media iframe")).toHaveCount(0);
  expect(await savedChoice(page)).toBeNull();
});

test("fails closed when the browser cannot persist an acceptance", async ({ page }) => {
  await page.addInitScript(() => {
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (this === localStorage) throw new DOMException("Test storage failure", "QuotaExceededError");
      return set.call(this, key, value);
    };
  });
  await page.goto("/examples/");
  await banner(page).getByRole("button", { name: "Accept all" }).click();
  await expect(page.getByRole("status")).toHaveText(/could not save your choice/);
  await expect(page.locator("#analytics-state")).toHaveText("Off");
  await expect(page.locator("#media iframe")).toHaveCount(0);
});

test("renders both first-layer choices at 320px in the Polish dark card", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 620 });
  await page.goto("/examples/?variant=card&theme=dark&locale=pl");
  await expect(banner(page).getByRole("heading", { name: "Cookies i prywatność" })).toBeVisible();
  const reject = banner(page).getByRole("button", { name: "Odrzuć wszystko" });
  const accept = banner(page).getByRole("button", { name: "Zaakceptuj wszystko" });
  await expect(reject).toBeInViewport();
  await expect(accept).toBeInViewport();
  expect(await reject.evaluate(button => getComputedStyle(button).backgroundColor))
    .toBe(await accept.evaluate(button => getComputedStyle(button).backgroundColor));
  await banner(page).getByRole("button", { name: "Ustawienia" }).click();
  await expect(page.getByRole("dialog").getByRole("checkbox", { name: "Osadzone multimedia" })).toBeInViewport();
});

test("loads GTM only after opt-in and tears it down after withdrawal", async ({ page, context }) => {
  const requests = [];
  await context.route("https://www.googletagmanager.com/**", async route => {
    requests.push(route.request().url());
    await route.fulfill({
      contentType: "text/javascript",
      body: "window.googleMockLoaded = true; document.cookie = '_ga_TEST=1; Path=/';",
    });
  });
  await page.goto("/test/gtm.html");
  await expect(banner(page)).toBeVisible();
  expect(requests).toEqual([]);
  await banner(page).getByRole("button", { name: "Accept all" }).click();
  await expect.poll(() => page.evaluate(() => window.googleMockLoaded)).toBe(true);
  expect(requests).toHaveLength(1);
  const commands = await page.evaluate(() => window.dataLayer.slice(0, -1).map(args => Array.from(args)));
  expect(commands[0]).toMatchObject(["consent", "default", { analytics_storage: "denied" }]);
  expect(commands.at(-1)).toMatchObject(["consent", "update", {
    analytics_storage: "granted", ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied",
  }]);
  expect(await page.evaluate(() => document.cookie)).toContain("_ga_TEST=1");
  await settingsButton(page).click();
  const reload = page.waitForRequest(request => request.isNavigationRequest() && request.url().endsWith("/test/gtm.html"));
  await dialog(page).getByRole("button", { name: "Reject all" }).click();
  await reload;
  await expect(settingsButton(page)).toBeVisible();
  expect(requests).toHaveLength(1);
  await expect.poll(() => page.evaluate(() => window["ga-disable-G-TEST"])).toBe(true);
  expect(await page.evaluate(() => document.cookie)).not.toContain("_ga_TEST");
});

test("an earlier grant cannot restart GTM in the same tab after a failed withdrawal write", async ({ page, context }) => {
  const requests = [];
  await context.route("https://www.googletagmanager.com/**", async route => {
    requests.push(route.request().url());
    await route.fulfill({ contentType: "text/javascript", body: "window.googleMockLoaded = true;" });
  });
  await page.addInitScript(() => {
    const { setItem, removeItem } = Storage.prototype;
    Storage.prototype.setItem = function (key, value) {
      if (this === localStorage && sessionStorage.getItem("test-storage-lock")) {
        throw new DOMException("Test storage failure", "QuotaExceededError");
      }
      return setItem.call(this, key, value);
    };
    Storage.prototype.removeItem = function (key) {
      if (this === localStorage && sessionStorage.getItem("test-storage-lock")) {
        throw new DOMException("Test storage failure", "QuotaExceededError");
      }
      return removeItem.call(this, key);
    };
  });
  await page.goto("/test/gtm.html");
  await banner(page).getByRole("button", { name: "Accept all" }).click();
  await expect.poll(() => page.evaluate(() => window.googleMockLoaded)).toBe(true);
  await page.evaluate(() => sessionStorage.setItem("test-storage-lock", "1"));
  await settingsButton(page).click();
  const reload = page.waitForRequest(request => request.isNavigationRequest() && request.url().endsWith("/test/gtm.html"));
  await dialog(page).getByRole("button", { name: "Reject all" }).click();
  await reload;
  await expect(banner(page)).toBeVisible();
  await expect(page.getByRole("status")).toHaveText(/previously saved choice/);
  expect(requests).toHaveLength(1);
  expect(await page.evaluate(() => window["ga-disable-G-TEST"])).toBe(true);
});
