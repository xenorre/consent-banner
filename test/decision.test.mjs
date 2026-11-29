import assert from "node:assert/strict";
import test from "node:test";
import { DAY_MS, makeDecision, readDecision, sameDecision } from "../src/decision.js";
import { googleTagManager } from "../src/google-tag-manager.js";
import { initConsentBanner } from "../src/index.js";

const ids = ["analytics", "media"];
const now = 1_800_000_000_000;
const age = 180 * DAY_MS;
const saved = makeDecision("v1", "pl", { analytics: true, media: false }, age, now);
const parse = (record, time = now) => readDecision(JSON.stringify(record), "v1", ids, age, time).record;

test("restores a frozen, purpose-specific choice", () => {
  const restored = parse(saved);
  assert.deepEqual(restored, saved);
  assert.ok(Object.isFrozen(restored.choices));
  assert.ok(sameDecision(saved, restored, ids));
  assert.equal(parse({ ...saved, choices: { analytics: false, media: false } }).choices.analytics, false);
});

test("fails closed for wrong revisions, changed purposes, invalid values and future choices", () => {
  assert.equal(parse({ ...saved, revision: "old" }), null);
  assert.equal(parse({ ...saved, choices: { analytics: true } }), null);
  assert.equal(parse({ ...saved, choices: { analytics: true, media: "true" } }), null);
  assert.equal(parse({ ...saved, choices: { analytics: true, media: false, extra: true } }), null);
  assert.equal(parse({ ...saved, decidedAt: now + 1 }), null);
  assert.equal(parse({ ...saved, expiresAt: now }), null);
  assert.equal(readDecision("{broken", "v1", ids, age, now).record, null);
});

test("expires approval and refusal at the same deadline without extending a stored choice", () => {
  assert.ok(parse(saved, now + age - 1));
  assert.equal(parse(saved, now + age), null);
  assert.equal(parse({ ...saved, choices: { analytics: false, media: false } }, now + age), null);
  assert.equal(readDecision(JSON.stringify(saved), "v1", ids, 2 * age, now + age).record, null);
  assert.equal(readDecision(JSON.stringify(saved), "v1", ids, DAY_MS, now + DAY_MS).record, null);
});

test("empty categories can be feature-flagged off and imports are server-safe", () => {
  const disabled = initConsentBanner({ revision: "off", policyUrl: "/cookies", categories: [] });
  assert.equal(disabled.getDecision(), null);
  assert.equal(disabled.hasConsent("analytics"), false);
  assert.equal(disabled.hasConsent("necessary"), true);
  assert.throws(() => googleTagManager({ containerId: "invalid", measurementIds: ["G-VALID"] }), TypeError);
  assert.throws(() => googleTagManager({ containerId: "GTM-VALID", measurementIds: [] }), TypeError);
});
