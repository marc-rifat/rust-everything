/** Unique-value generators so parallel tests never collide. */

function randomSuffix(): string {
  return Math.random().toString(36).slice(2, 8);
}

/**
 * A brand-new throwaway email, e.g. `e2e-1760000000000-a1b2c3@e2e.local`.
 * Every test signs up its own user with one of these — never a real account.
 */
export function uniqueEmail(): string {
  return `e2e-${Date.now()}-${randomSuffix()}@e2e.local`;
}

/** A unique display/entity name, e.g. `Account-1760000000000-a1b2c3`. */
export function uniqueName(prefix: string): string {
  return `${prefix}-${Date.now()}-${randomSuffix()}`;
}

/** Default password used for throwaway e2e users (min 8 chars per server validation). */
export const E2E_PASSWORD = 'e2e-Passw0rd!';
