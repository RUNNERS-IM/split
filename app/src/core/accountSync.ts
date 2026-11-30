import type { SavedLayout, SavedWindow } from './layoutTriggers.ts'

export type AccountLayout = Omit<SavedLayout, 'windows'> & { windows: Omit<SavedWindow, 'title'>[] }
export type SplitAccountSettings = {
  layouts: AccountLayout[]
  shortcuts: Record<string, string | null>
}

export function shareLayout(layout: SavedLayout): AccountLayout {
  const { id, name, displays, restoresForDisplays, opensApps, whenAppOpens, windows } = layout
  return {
    id,
    name,
    displays,
    restoresForDisplays,
    opensApps,
    whenAppOpens,
    windows: windows.map(({ bundle, index, rect, display }) => ({ bundle, index, rect, display }))
  }
}

function same(left: unknown, right: unknown): boolean {
  return JSON.stringify(left) === JSON.stringify(right)
}

/** Replay each local change on the latest server value, including a removed item. */
function mergeMap<T>(
  base: ReadonlyMap<string, T> | undefined,
  local: ReadonlyMap<string, T>,
  remote: ReadonlyMap<string, T>,
  mergeBoth?: (base: T, local: T, remote: T) => T
): Map<string, T> {
  const result = new Map(remote)
  for (const key of new Set([...local.keys(), ...(base?.keys() ?? [])])) {
    const mine = local.get(key)
    const before = base?.get(key)
    const theirs = remote.get(key)
    if (!base ? remote.has(key) : same(mine, before)) {
      continue
    }
    if (mine === undefined) {
      result.delete(key)
    } else {
      result.set(
        key,
        mergeBoth && before && theirs && !same(before, theirs)
          ? mergeBoth(before, mine, theirs)
          : mine
      )
    }
  }
  return result
}

function mergeLayout(
  base: AccountLayout,
  local: AccountLayout,
  remote: AccountLayout
): AccountLayout {
  const entries = (layout: AccountLayout) => new Map<string, unknown>(Object.entries(layout))
  return Object.fromEntries(
    mergeMap(entries(base), entries(local), entries(remote))
  ) as AccountLayout
}

export function mergeAccountSettings(
  base: SplitAccountSettings | undefined,
  local: SplitAccountSettings,
  remote: SplitAccountSettings
): SplitAccountSettings {
  const layouts = (value: SplitAccountSettings) =>
    new Map(value.layouts.map((row) => [row.id, row]))
  const shortcuts = (value: SplitAccountSettings) => new Map(Object.entries(value.shortcuts))
  return {
    layouts: [
      ...mergeMap(base && layouts(base), layouts(local), layouts(remote), mergeLayout).values()
    ],
    shortcuts: Object.fromEntries(
      mergeMap(base && shortcuts(base), shortcuts(local), shortcuts(remote))
    )
  }
}

export function sameAccountSettings(
  left: SplitAccountSettings,
  right: SplitAccountSettings
): boolean {
  const normalize = (value: SplitAccountSettings) => ({
    layouts: [...value.layouts].sort((a, b) => a.id.localeCompare(b.id)),
    shortcuts: Object.entries(value.shortcuts).sort(([a], [b]) => a.localeCompare(b))
  })
  return same(normalize(left), normalize(right))
}
