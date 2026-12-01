export interface ConsentMessages {
  title: string;
  summary: string;
  purposes: string;
  reject: string;
  accept: string;
  settings: string;
  reopen: string;
  policy: string;
  settingsTitle: string;
  settingsIntro: string;
  close: string;
  save: string;
  necessary: string;
  necessaryDescription: string;
  alwaysActive: string;
  storageError: string;
  staleStorageError: string;
}

export interface ConsentCategory<Id extends string = string> {
  id: Id;
  label: string;
  description: string;
  /** Start optional work here. Return a synchronous cleanup function if needed. */
  onGrant?(context: { signal: AbortSignal }): (() => void) | void;
  /** Clear optional state at startup without consent and when consent ends. */
  onDeny?(): void;
  /** Reload after cleanup when the next navigation can apply the revoked state. */
  reloadOnRevoke?: boolean;
}

export interface ConsentDecision<Id extends string = string> {
  readonly revision: string;
  readonly locale: string;
  readonly decidedAt: number;
  readonly expiresAt: number;
  readonly choices: Readonly<Record<Id, boolean>>;
}

export interface ConsentConfig<Id extends string = string> {
  categories: readonly ConsentCategory<Id>[];
  revision: string;
  policyUrl: string;
  storageKey?: string;
  maxAgeDays?: number;
  locale?: string;
  variant?: "modal" | "bar" | "card" | "inline";
  theme?: "auto" | "light" | "dark";
  messages?: Partial<ConsentMessages>;
  mount?: HTMLElement;
  onDecision?(decision: ConsentDecision<Id>, info: {
    action: "accept" | "reject" | "save";
    persisted: boolean;
  }): void;
  onError?(error: unknown, info: { phase: "grant" | "deny" | "decision"; category?: Id }): void;
}

export interface ConsentBanner<Id extends string = string> {
  openSettings(): void;
  hasConsent(id: Id | "necessary"): boolean;
  getDecision(): ConsentDecision<Id> | null;
  destroy(): void;
}

export function initConsentBanner<const Id extends string>(config: ConsentConfig<Id>): ConsentBanner<Id>;
