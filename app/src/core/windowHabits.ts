import { Rect } from './geometry.ts'

export const MIN_HABIT_DAYS = 3
export const MIN_HABIT_SHARE = 0.8
const POSITION_STEPS = 20

export type HabitPlace = { display: string; x: number; y: number; width: number; height: number }
export type Habit = {
  places: Record<string, { place: HabitPlace; days: string[]; seen: number; lastSeen: string }>
  choice?: 'always' | 'never'
}
export type Habits = Record<string, Habit>

export function habitKey(displayIds: readonly string[], bundle: string): string {
  return JSON.stringify([[...displayIds].sort(), bundle])
}

export function relativePlace(display: string, area: Rect, position: Rect): HabitPlace {
  const step = (ratio: number) => Math.round(ratio * POSITION_STEPS) / POSITION_STEPS
  return {
    display,
    x: step((position.x - area.x) / area.width),
    y: step((position.y - area.y) / area.height),
    width: step(position.width / area.width),
    height: step(position.height / area.height)
  }
}

export function absolutePlace(place: HabitPlace, area: Rect): Rect {
  return new Rect(
    area.x + area.width * place.x,
    area.y + area.height * place.y,
    area.width * place.width,
    area.height * place.height
  ).rounded()
}

export function recordHabit(table: Habits, key: string, place: HabitPlace, day: string): void {
  const habit = (table[key] ??= { places: {} })
  const sample = (habit.places[JSON.stringify(place)] ??= {
    place,
    days: [],
    seen: 0,
    lastSeen: day
  })
  sample.seen += 1
  sample.lastSeen = day
  if (!sample.days.includes(day)) {
    sample.days.push(day)
  }
}

export function learnedSample(habit?: Habit) {
  if (!habit || habit.choice === 'never') {
    return undefined
  }
  const places = Object.values(habit.places).sort((a, b) => b.seen - a.seen)
  const total = places.reduce((sum, place) => sum + place.seen, 0)
  const best = places[0]
  if (best && best.days.length >= MIN_HABIT_DAYS && best.seen / total >= MIN_HABIT_SHARE) {
    return best
  }
}

export function learnedPlace(habit?: Habit): HabitPlace | undefined {
  return learnedSample(habit)?.place
}

export function pendingAppWindows(
  waiting: Set<string>,
  opened: readonly string[],
  closed: readonly string[]
): void {
  for (const id of closed) {
    waiting.delete(id)
  }
  for (const id of opened) {
    waiting.add(id)
  }
}
