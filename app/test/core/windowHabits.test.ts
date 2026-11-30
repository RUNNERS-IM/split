import { describe, expect, it } from 'vitest'
import {
  habitKey,
  learnedPlace,
  pendingAppWindows,
  recordHabit,
  type Habits,
  type HabitPlace
} from '../../src/core/windowHabits.ts'

const first: HabitPlace = { display: 'main', x: 0, y: 0, width: 0.5, height: 1 }
const second = { ...first, x: 0.5 }

describe('익힌 작업 공간 자리', () => {
  const key = habitKey(['main'], 'app')
  it('같은 날 여러 번 봐도 3일을 채우기 전에는 익히지 않는다', () => {
    const table: Habits = {}
    for (const day of ['01', '01', '02']) {
      recordHabit(table, key, first, day)
    }
    expect(learnedPlace(table[key])).toBeUndefined()
    recordHabit(table, key, first, '03')
    expect(learnedPlace(table[key])).toEqual(first)
  })

  it('같은 자리가 80%보다 적으면 제안하지 않는다', () => {
    const table: Habits = {}
    for (const day of ['01', '02', '03']) {
      recordHabit(table, key, first, day)
    }
    recordHabit(table, key, second, '01')
    expect(learnedPlace(table[key])).toBeUndefined()
    recordHabit(table, key, first, '04')
    expect(learnedPlace(table[key])).toEqual(first)
  })

  it('정기 기록 사이에 닫고 다시 연 앱도 새 창을 확인한다', () => {
    const pending = new Set<string>()
    pendingAppWindows(pending, [], ['app'])
    pendingAppWindows(pending, ['app'], [])
    expect(pending.has('app')).toBe(true)
    pendingAppWindows(pending, [], ['app'])
    expect(pending.has('app')).toBe(false)
  })

  it('모니터 순서에 관계없이 같은 조합만 쓰고, 거절은 그 조합에만 적용한다', () => {
    const table: Habits = {}
    for (const day of ['01', '02', '03']) {
      recordHabit(table, key, first, day)
    }
    expect(habitKey(['main', 'wide'], 'app')).toBe(habitKey(['wide', 'main'], 'app'))
    expect(learnedPlace(table[habitKey(['main', 'wide'], 'app')])).toBeUndefined()
    table[key].choice = 'never'
    expect(learnedPlace(table[key])).toBeUndefined()
  })
})
