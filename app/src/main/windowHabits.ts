import { app } from 'electron'
import { readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Rect } from '../core/geometry.ts'
import type { DisplaySnapshot } from './displays.ts'
import {
  absolutePlace,
  habitKey,
  learnedPlace,
  learnedSample,
  type HabitPlace,
  pendingAppWindows,
  recordHabit,
  relativePlace,
  type Habits
} from '../core/windowHabits.ts'
import type { HabitAnswer } from '../shared/types'
import type { Move } from '../core/engine.ts'

import type { LearnedPlaceRow } from './accountSync.ts'

const syncedPlaces = new Map<string, HabitPlace>()

export function localLearnedPlaces(): LearnedPlaceRow[] {
  return Object.entries(table()).flatMap(([key, habit]) => {
    const record = learnedSample(habit)
    if (!record) {
      return []
    }
    const [ids, appId] = JSON.parse(key) as [string[], string]
    const { display, ...rect } = record.place
    return [
      {
        displaySetKey: JSON.stringify(ids),
        appId,
        rect: { ...rect, displayId: display },
        seenDays: record.days.length
      }
    ]
  })
}

function syncedKey(displaySetKey: string, appId: string) {
  try {
    const ids: unknown = JSON.parse(displaySetKey)
    if (Array.isArray(ids) && ids.every((id) => typeof id === 'string')) {
      return habitKey(ids, appId)
    }
  } catch {
    // An old or invalid key cannot be matched to a monitor combination.
  }
}

export function setSyncedPlaces(rows: LearnedPlaceRow[]) {
  syncedPlaces.clear()
  for (const { displaySetKey, appId, rect } of rows) {
    const key = syncedKey(displaySetKey, appId)
    if (key) {
      syncedPlaces.set(key, {
        display: rect.displayId,
        x: rect.x,
        y: rect.y,
        width: rect.width,
        height: rect.height
      })
    }
  }
}

export function removeSyncedPlaces(rows: string[]) {
  let changed = false
  for (const row of rows) {
    const [displaySetKey, appId] = JSON.parse(row) as [string, string]
    const key = syncedKey(displaySetKey, appId)
    if (key && table()[key]) {
      delete table()[key]
      changed = true
    }
  }
  if (changed) {
    save()
  }
}

type Candidate = {
  id: number
  bundle: string
  name: string
  before: Rect
  target: Rect
  key: string
}
type Options = {
  snapshot: () => DisplaySnapshot
  enabled: () => boolean
  arrange: (moves: Move[], previous: Move[]) => void
  suggest: (name: string, answer: (choice: HabitAnswer) => void) => void
  runningApps?: () => ReadonlySet<string>
}

function file() {
  return join(app.getPath('userData'), 'WindowHabits.json')
}

let habits: Habits | undefined
let seen: ReadonlySet<string> | undefined
let awaiting = new Set<string>()
let generation = 0
const movedBySplit = new Map<number, { bundle?: string; rect: Rect }>()

function table(): Habits {
  if (!habits) {
    try {
      const data: unknown = JSON.parse(readFileSync(file(), 'utf8'))
      habits = data && typeof data === 'object' && !Array.isArray(data) ? (data as Habits) : {}
    } catch {
      habits = {}
    }
  }
  return habits
}

function save() {
  try {
    writeFileSync(`${file()}.tmp`, JSON.stringify(table()), { mode: 0o600 })
    renameSync(`${file()}.tmp`, file())
  } catch (error) {
    console.error('split: window habits:', error)
  }
}

export function noteHabitAppChanges(opened: readonly string[], closed: readonly string[]) {
  pendingAppWindows(awaiting, opened, closed)
}

export function forgetHabitObservations() {
  generation += 1
  seen = undefined
  awaiting.clear()
  movedBySplit.clear()
}

export function clearWindowHabits() {
  forgetHabitObservations()
  habits = {}
  save()
}

function dayKey(date: Date): string {
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()].join('-')
}

export function observeWindowHabits(
  options: Options,
  shot: DisplaySnapshot,
  excluded?: ReadonlySet<number>
) {
  if (!options.enabled()) {
    forgetHabitObservations()
    return
  }

  const bundles = new Set(
    shot.windows.map((window) => window.bundle).filter((id): id is string => Boolean(id))
  )
  const running = options.runningApps?.() ?? bundles
  const previous = seen
  seen = running
  for (const bundle of awaiting) {
    if (!running.has(bundle)) {
      awaiting.delete(bundle)
    }
  }
  for (const bundle of running) {
    if (previous && !previous.has(bundle)) {
      awaiting.add(bundle)
    }
  }

  const windowIds = new Set(shot.windows.map(({ id }) => id))
  for (const id of movedBySplit.keys()) {
    if (!windowIds.has(id)) {
      movedBySplit.delete(id)
    }
  }

  const ids = shot.screens.map((screen) => screen.id)
  const day = dayKey(new Date())
  const observed = new Set<string>()
  const automatic: Candidate[] = []
  let prompt: Candidate | undefined
  let dirty = false

  for (const window of shot.windows) {
    const { id, bundle, app: name, rect } = window
    if (excluded?.has(id)) {
      movedBySplit.set(id, { bundle, rect })
      if (bundle) {
        awaiting.delete(bundle)
      }
      continue
    }
    if (!bundle || observed.has(bundle)) {
      continue
    }
    observed.add(bundle)
    const screen = shot.screens.find(({ frame }) => frame.containsPoint(rect.midX(), rect.midY()))
    if (!screen || screen.workArea.width <= 0 || screen.workArea.height <= 0) {
      continue
    }
    const key = habitKey(ids, bundle)
    const habit = table()[key]
    if (excluded || awaiting.has(bundle)) {
      awaiting.delete(bundle)
      const place =
        habit?.choice === 'never' ? undefined : (learnedPlace(habit) ?? syncedPlaces.get(key))
      const monitor = shot.screens.find(({ id }) => id === place?.display)
      if (!place || !monitor) {
        continue
      }
      const target = absolutePlace(place, monitor.workArea)
      if (
        target.equals(rect) ||
        JSON.stringify(relativePlace(screen.id, screen.workArea, rect)) === JSON.stringify(place)
      ) {
        continue
      }
      const candidate = { id, bundle, name, before: rect, target, key }
      if (habit?.choice === 'always') {
        automatic.push(candidate)
      } else if (!prompt) {
        prompt = candidate
      }
      continue
    }
    const moved = movedBySplit.get(id)
    if (moved?.bundle === bundle && moved.rect.equals(rect)) {
      continue
    }
    movedBySplit.delete(id)
    if (habit?.choice !== 'never') {
      recordHabit(table(), key, relativePlace(screen.id, screen.workArea, rect), day)
      dirty = true
    }
  }
  if (dirty) {
    save()
  }
  if (automatic.length) {
    for (const { id, bundle, target } of automatic) {
      movedBySplit.set(id, { bundle, rect: target })
    }
    options.arrange(
      automatic.map(({ id, target }) => ({ id, rect: target })),
      automatic.map(({ id, before }) => ({ id, rect: before }))
    )
  }
  if (prompt) {
    const candidate = prompt
    const observedGeneration = generation
    options.suggest(candidate.name, (choice) => {
      if (!options.enabled() || generation !== observedGeneration) {
        return
      }
      const habit = (table()[candidate.key] ??= { places: {} })
      const latest = options.snapshot()
      if (
        habitKey(
          latest.screens.map(({ id }) => id),
          candidate.bundle
        ) !== candidate.key
      ) {
        return
      }
      if (choice !== 'move') {
        habit.choice = choice
        save()
      }
      if (choice === 'never') {
        return
      }
      const window = latest.windows.find(
        ({ id, bundle }) => id === candidate.id && bundle === candidate.bundle
      )
      if (window?.rect.equals(candidate.before)) {
        movedBySplit.set(candidate.id, { bundle: candidate.bundle, rect: candidate.target })
        options.arrange(
          [{ id: candidate.id, rect: candidate.target }],
          [{ id: candidate.id, rect: candidate.before }]
        )
      }
    })
  }
}
