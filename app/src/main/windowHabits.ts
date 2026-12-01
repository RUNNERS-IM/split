import { app } from 'electron'
import { readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Rect } from '../core/geometry.ts'
import type { DisplaySnapshot } from './displays.ts'
import {
  absolutePlace,
  habitKey,
  learnedPlace,
  pendingAppWindows,
  recordHabit,
  relativePlace,
  type Habits
} from '../core/windowHabits.ts'
import type { HabitAnswer } from '../shared/types'
import type { Move } from '../core/engine.ts'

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

function readHabitTable(): Habits {
  let raw: string
  try {
    raw = readFileSync(file(), 'utf8')
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      return {}
    }
    throw error
  }
  const data: unknown = JSON.parse(raw)
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error('Invalid window habit table')
  }
  return data as Habits
}

function table(): Habits {
  try {
    return (habits ??= readHabitTable())
  } catch {
    return (habits = {})
  }
}

function save(next: Habits = table()): boolean {
  try {
    writeFileSync(`${file()}.tmp`, JSON.stringify(next), { mode: 0o600 })
    renameSync(`${file()}.tmp`, file())
    return true
  } catch (error) {
    console.error('split: window habits:', error)
    return false
  }
}

export function countWindowHabits(): number {
  return Object.keys(readHabitTable()).length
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

export function clearWindowHabits(): boolean {
  if (!save({})) {
    return false
  }
  forgetHabitObservations()
  habits = {}
  return true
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
      const place = learnedPlace(habit)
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
      if (habit.choice === 'always') {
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
      const habit = table()[candidate.key]
      if (!habit) {
        return
      }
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
