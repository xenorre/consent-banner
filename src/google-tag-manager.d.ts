import type { ConsentCategory } from "./index.js";

export interface GoogleTagManagerConfig {
  containerId: string;
  measurementIds: readonly string[];
  nonce?: string;
  cookieMaxAgeDays?: number;
  cookieDomains?: readonly string[];
  cookiePaths?: readonly string[];
  additionalCookieNames?: readonly string[];
}

export function googleTagManager(config: GoogleTagManagerConfig):
  Pick<ConsentCategory, "onGrant" | "onDeny" | "reloadOnRevoke">;
