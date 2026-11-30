import { describe, expect, it } from 'vitest'
import { Rect } from '../../src/core/geometry.ts'
import {
  appChanges,
  appliedTarget,
  movesToRestore,
  readLayout,
  uniqueApps
} from '../../src/core/layoutTriggers.ts'

describe('앱이 열리고 닫힐 때 배치 전환', () => {
  it('새 앱과 종료된 앱만 구분한다', () => {
    expect(appChanges(new Set(['회의', '메모']), new Set(['편집', '메모']))).toEqual({
      opened: ['편집'],
      closed: ['회의']
    })
  })

  it('자동 배치 뒤 그대로인 창만 되돌린다', () => {
    const before = new Rect(0, 0, 100, 100)
    const after = new Rect(100, 100, 100, 100)
    const saved = [1, 2, 3, 4].map((id) => ({ id, app: '메모', before, after }))
    const current = new Map([
      [1, { app: '메모', rect: after }],
      [2, { app: '메모', rect: new Rect(200, 100, 100, 100) }],
      [3, { app: '다른 앱', rect: after }]
    ])
    expect(movesToRestore(saved, current)).toEqual([{ id: 1, rect: before }])
  })

  it('요청한 위치에서 6포인트 이내인 창은 이전 자리로 되돌린다', () => {
    const before = new Rect(0, 0, 100, 100)
    const after = new Rect(100, 100, 120, 100)
    const actual = new Rect(100, 101, 115, 102)
    const recorded = [{ id: 1, app: '계산기', before, after }]
    expect(movesToRestore(recorded, new Map([[1, { app: '계산기', rect: actual }]]))).toEqual([
      { id: 1, rect: before }
    ])
  })

  it('옛 응답은 무시하고 앱이 크기를 제한한 실제 자리는 복원 대상으로 기억한다', () => {
    const before = new Rect(-536, -757, 971, 712)
    const move = { id: 1, app: '체스', before, after: new Rect(60, 80, 971, 712) }
    expect(appliedTarget(move, { app: '체스', rect: before })).toBeUndefined()

    const actual = new Rect(60, 80, 906, 712)
    const after = appliedTarget(move, { app: '체스', rect: actual })
    expect(after).toBe(actual)
    const recorded = [{ ...move, after: after! }]
    expect(movesToRestore(recorded, new Map([[1, { app: '체스', rect: actual }]]))).toEqual([
      { id: 1, rect: before }
    ])
    const manuallyResized = new Rect(60, 80, 800, 712)
    expect(
      movesToRestore(recorded, new Map([[1, { app: '체스', rect: manuallyResized }]]))
    ).toEqual([])
  })

  it('같은 앱의 여러 실행 항목을 한 번만 표시한다', () => {
    const chrome = { id: 'com.google.Chrome', name: 'Chrome' }
    expect(uniqueApps([chrome, chrome])).toEqual([chrome])
  })

  it('이전 배치는 모니터 조건을 유지하고 앱 조건 없이 읽는다', () => {
    const saved = readLayout({ name: '회의', restoresForDisplays: 1 }, () => 'id')
    expect(saved).toEqual({
      id: 'id',
      name: '회의',
      displays: [],
      restoresForDisplays: true,
      opensApps: false,
      windows: []
    })
    expect(
      readLayout({ name: '회의', whenAppOpens: 'com.example.app' }, () => 'id')?.whenAppOpens
    ).toBe('com.example.app')
  })
})
