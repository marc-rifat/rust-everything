/**
 * Remembers a page's filter-chip selection so a refresh doesn't clear it.
 *
 * Selections are stored as bare ids, which can outlive what they point at: a
 * label or category the user deletes leaves an id behind that matches nothing.
 * Left alone, that id would filter the list down to zero rows with no chip on
 * screen to clear it, and no refresh would ever shake it loose. Pages must feed
 * what they load through pruneFilterIds() before trusting a stored selection.
 */

const PREFIX = 'pf.filter.';

/** Empty means "no filter" — every page treats that as show-everything. */
export function storedFilterIds(key: string): ReadonlySet<number> {
  let raw: string | null;
  try {
    raw = localStorage.getItem(PREFIX + key);
  } catch {
    // Storage disabled (private mode, blocked cookies). Unfiltered is the safe view.
    return new Set();
  }
  if (!raw) {
    return new Set();
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return new Set();
    }
    return new Set(parsed.filter((id): id is number => typeof id === 'number' && Number.isInteger(id)));
  } catch {
    // Hand-edited or half-written value: drop it rather than break the page.
    return new Set();
  }
}

export function storeFilterIds(key: string, ids: ReadonlySet<number>): void {
  try {
    if (ids.size === 0) {
      localStorage.removeItem(PREFIX + key);
      return;
    }
    localStorage.setItem(PREFIX + key, JSON.stringify([...ids]));
  } catch {
    // Storage full or disabled: the filter still works, it just won't outlive the page.
  }
}

/**
 * Drops selected ids that no longer exist and rewrites storage when any went
 * away, so a deleted label cannot leave the page permanently filtered to
 * nothing. Returns `selected` itself when everything still resolves, letting
 * callers skip a pointless signal write.
 */
export function pruneFilterIds(
  key: string,
  selected: ReadonlySet<number>,
  available: Iterable<number>,
): ReadonlySet<number> {
  if (selected.size === 0) {
    return selected;
  }
  const live = new Set(available);
  const kept = new Set([...selected].filter((id) => live.has(id)));
  if (kept.size === selected.size) {
    return selected;
  }
  storeFilterIds(key, kept);
  return kept;
}
