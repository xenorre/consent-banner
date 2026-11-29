export const DAY_MS = 86_400_000;

export function readDecision(raw, revision, ids, maxAge, now = Date.now()) {
  if (!raw) return { record: null };

  let record;
  try {
    record = JSON.parse(raw);
  } catch {
    return { record: null };
  }

  if (!record || record.revision !== revision || typeof record.locale !== "string" ||
      !Number.isSafeInteger(record.decidedAt) || record.decidedAt <= 0 || record.decidedAt > now ||
      !Number.isSafeInteger(record.expiresAt) || record.expiresAt <= record.decidedAt ||
      !record.choices || Object.keys(record.choices).length !== ids.length ||
      !ids.every(id => Object.hasOwn(record.choices, id) && typeof record.choices[id] === "boolean")) {
    return { record: null };
  }

  const expiresAt = Math.min(record.expiresAt, record.decidedAt + maxAge);
  if (now >= expiresAt) return { record: null, expired: true };

  return { record: Object.freeze({
    revision,
    locale: record.locale,
    decidedAt: record.decidedAt,
    expiresAt,
    choices: Object.freeze(Object.fromEntries(ids.map(id => [id, record.choices[id]]))),
  }) };
}

export function makeDecision(revision, locale, choices, maxAge, now = Date.now()) {
  return Object.freeze({
    revision,
    locale,
    decidedAt: now,
    expiresAt: now + maxAge,
    choices: Object.freeze(choices),
  });
}

export function sameDecision(current, next, ids) {
  if (!current || !next) return current === next;
  return current.decidedAt === next.decidedAt && current.expiresAt === next.expiresAt &&
    current.locale === next.locale && ids.every(id => current.choices[id] === next.choices[id]);
}
