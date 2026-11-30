import type { Rect } from './geometry.ts'

/** A window remembered in a saved layout. Field names are the macOS app's Layouts.json keys. */
export type SavedWindow = {
  /** Bundle id of the app (macOS). */
  bundle: string
  title: string
  /** Which window of that app it was, front to back, for when titles changed. */
  index: number
  /** x, y, width, height, top-left based. */
  rect: [number, number, number, number]
  display: string
}

/** A named arrangement of every visible window, saved with the monitors it was made on. */
export type SavedLayout = {
  id: string
  name: string
  displays: string[]
  /** Put back by itself when exactly these monitors are connected again. */
  restoresForDisplays: boolean
  /** Choosing it in the menu also starts the apps that have no window open. */
  opensApps: boolean
  whenAppOpens?: string
  windows: SavedWindow[]
}

/** Keeps what LayoutFromDictionary in SplitLayouts.m keeps; anything unreadable is left out. */
export function readLayout(input: unknown, newId: () => string): SavedLayout | null {
  if (!input || typeof input !== 'object') {
    return null
  }
  const raw = input as Record<string, unknown>
  if (typeof raw.name !== 'string') {
    return null
  }
  const text = (value: unknown) => (typeof value === 'string' ? value : '')
  const windows: SavedWindow[] = []
  for (const item of Array.isArray(raw.windows) ? raw.windows : []) {
    if (!item || typeof item !== 'object') {
      continue
    }
    const w = item as Record<string, unknown>
    const rect = w.rect
    if (!Array.isArray(rect) || rect.length !== 4 || !rect.every((n) => typeof n === 'number')) {
      continue
    }
    windows.push({
      bundle: text(w.bundle),
      title: text(w.title),
      index: typeof w.index === 'number' && w.index >= 0 ? Math.floor(w.index) : 0,
      rect: rect as [number, number, number, number],
      display: text(w.display)
    })
  }
  return {
    id: typeof raw.id === 'string' && raw.id ? raw.id : newId(),
    name: raw.name,
    displays: Array.isArray(raw.displays)
      ? raw.displays.filter((d): d is string => typeof d === 'string')
      : [],
    restoresForDisplays: raw.restoresForDisplays === true || raw.restoresForDisplays === 1,
    opensApps: raw.opensApps === true,
    ...(typeof raw.whenAppOpens === 'string' && raw.whenAppOpens.trim()
      ? { whenAppOpens: raw.whenAppOpens.trim() }
      : {}),
    windows
  }
}

export function appChanges(previous: ReadonlySet<string>, current: ReadonlySet<string>) {
  return {
    opened: [...current].filter((id) => !previous.has(id)),
    closed: [...previous].filter((id) => !current.has(id))
  }
}

export function uniqueApps(apps: readonly { id: string; name: string }[]) {
  return [...new Map(apps.map((app) => [app.id, app])).values()]
}

const RESTORE_TOLERANCE = 6

function atPosition(rect: Rect, target: Rect) {
  return (
    Math.abs(rect.x - target.x) <= RESTORE_TOLERANCE &&
    Math.abs(rect.y - target.y) <= RESTORE_TOLERANCE
  )
}

function atTarget(rect: Rect, target: Rect) {
  return (
    atPosition(rect, target) &&
    Math.abs(rect.width - target.width) <= RESTORE_TOLERANCE &&
    Math.abs(rect.height - target.height) <= RESTORE_TOLERANCE
  )
}

export type TriggerMove = { id: number; app: string; before: Rect; after: Rect }

/** Ignore a stale snapshot and allow the app to adjust its size, but not its position. */
export function appliedTarget(
  move: TriggerMove,
  window: { app: string; rect: Rect } | undefined
): Rect | undefined {
  if (
    window?.app === move.app &&
    !window.rect.equals(move.before) &&
    atPosition(window.rect, move.after)
  ) {
    return window.rect
  }
}

export function movesToRestore(
  recorded: readonly TriggerMove[],
  current: ReadonlyMap<number, { app: string; rect: Rect }>
) {
  return recorded.flatMap(({ id, app, before, after }) => {
    const window = current.get(id)
    return window?.app === app && atTarget(window.rect, after) ? [{ id, rect: before }] : []
  })
}
