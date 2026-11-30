import { describe, expect, it } from 'vitest'
import {
  mergeAccountSettings,
  shareLayout,
  type SplitAccountSettings
} from '../../src/core/accountSync.ts'

function state(shortcuts: SplitAccountSettings['shortcuts']): SplitAccountSettings {
  return { layouts: [], shortcuts }
}

describe('Split 계정 설정 합치기', () => {
  const base = state({ Left: 'a', Right: 'b' })

  it('이 맥에서만 고친 단축키를 저장할 값에 넣는다', () => {
    expect(mergeAccountSettings(base, state({ Left: 'c', Right: 'b' }), base)).toEqual(
      state({ Left: 'c', Right: 'b' })
    )
  })

  it('다른 기기에서만 고친 값은 이 맥에 가져온다', () => {
    expect(mergeAccountSettings(base, base, state({ Left: 'a', Right: null }))).toEqual(
      state({ Left: 'a', Right: null })
    )
  })

  it('409를 받은 뒤 최신 값 위에 이 맥에서 바꾼 항목만 다시 넣는다', () => {
    const local = state({ Left: 'c', Right: 'b' })
    expect(mergeAccountSettings(base, local, state({ Left: 'a', Right: 'd' }))).toEqual(
      state({ Left: 'c', Right: 'd' })
    )
  })

  it('같은 배치에서 이름과 실행 조건을 서로 다른 기기가 고쳐도 둘 다 유지한다', () => {
    const layout = {
      id: 'layout',
      name: '회의',
      displays: ['main'],
      restoresForDisplays: false,
      opensApps: false,
      windows: []
    }
    const settings: SplitAccountSettings = { layouts: [layout], shortcuts: {} }
    const local = { ...settings, layouts: [{ ...layout, name: '오전 회의' }] }
    const remote = { ...settings, layouts: [{ ...layout, whenAppOpens: 'com.example.app' }] }
    expect(mergeAccountSettings(settings, local, remote).layouts).toEqual([
      { ...layout, name: '오전 회의', whenAppOpens: 'com.example.app' }
    ])
  })

  it('창 제목을 빼고 배치 정보를 공유한다', () => {
    const layout = shareLayout({
      id: 'layout',
      name: '회의',
      displays: ['main'],
      restoresForDisplays: false,
      opensApps: false,
      windows: [
        { title: '문서 제목', bundle: 'app', index: 0, rect: [0, 0, 900, 600], display: 'main' }
      ]
    })
    expect(layout.windows[0]).toEqual({
      bundle: 'app',
      index: 0,
      rect: [0, 0, 900, 600],
      display: 'main'
    })
    expect(JSON.stringify(layout)).not.toContain('문서 제목')
  })
})
