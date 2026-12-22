/**
 * Accessibility (Section 508 / WCAG 2.1 AA) scanning helpers built on axe-core.
 *
 * Section 508 of the Rehabilitation Act adopts WCAG 2.0 Level AA; we scan the
 * superset of WCAG 2.0/2.1 A + AA plus axe's own `section508` ruleset so the
 * suite stays honest as the app grows.
 */

import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import type { Result } from 'axe-core';

/** Rule tags that make up the Section 508 / WCAG AA baseline. */
export const WCAG_508_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'section508'];

/**
 * Let the page settle before scanning. The UI fades content in via opacity
 * transitions, and web fonts load asynchronously; axe computes contrast against
 * whatever is painted *now*, so a scan mid-animation sees half-faded text and
 * reports false contrast failures. Wait for fonts, in-flight requests, and any
 * running animations to finish so the scan reflects the settled page.
 */
async function settle(page: Page): Promise<void> {
  await page.waitForLoadState('networkidle');
  await page.evaluate(async () => {
    await (document as unknown as { fonts: { ready: Promise<unknown> } }).fonts.ready;
  });
  await page
    .waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running'), null, {
      timeout: 2000,
    })
    .catch(() => {
      // Some infinite/decorative animations never finish — the opacity reveals
      // that matter for contrast are well under 2s, so proceed regardless.
    });
}

/** Run an axe scan against the settled page state with the 508/WCAG AA rules. */
export async function scan(page: Page): Promise<Result[]> {
  await settle(page);
  const results = await new AxeBuilder({ page }).withTags(WCAG_508_TAGS).analyze();
  return results.violations;
}

/**
 * A compact, human-readable line per violation, e.g.
 * `color-contrast (serious) x3 — .sub, .ht-label`.
 * Specs assert `expect(summarize(violations)).toEqual([])` so a failure diff
 * names exactly which rules and elements broke, instead of dumping axe's tree.
 */
export function summarize(violations: Result[]): string[] {
  return violations.map((v) => {
    const targets = v.nodes
      .slice(0, 4)
      .map((n) => (n.target as string[]).join(' '))
      .join(', ');
    const more = v.nodes.length > 4 ? `, +${v.nodes.length - 4} more` : '';
    return `${v.id} (${v.impact}) x${v.nodes.length} — ${targets}${more}`;
  });
}
