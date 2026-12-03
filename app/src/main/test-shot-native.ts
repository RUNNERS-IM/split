import type { Native, NativeSnapshot } from './index'

/** 촬영을 켜면 시스템 창을 읽거나 움직이는 모듈 자체를 불러오지 않는다. */
export function selectSplitNative(shooting: boolean, load: () => Native): Native {
  if (!shooting) {
    return load()
  }
  const frame = { x: 0, y: 0, width: 1440, height: 900 }
  const windows = Array.from({ length: 4 }, (_, index) => ({
    id: index + 1,
    app: ['Studio', 'Notes', 'Board', 'Calendar'][index],
    bundle: `im.runners.demo.${index + 1}`,
    title: '',
    rect: { x: 90 + index * 190, y: 70 + index * 85, width: 500, height: 350 }
  }))
  const screens: NativeSnapshot['screens'] = [
    { id: 'demo-display', name: 'Demo Display', primary: true, scale: 1, frame, workArea: frame },
    ...[-1440, 1440].map((x, index) => ({
      id: `demo-display-${index + 2}`,
      name: `Demo Display ${index + 2}`,
      primary: false,
      scale: 1,
      frame: { ...frame, x },
      workArea: { ...frame, x }
    }))
  ]
  return {
    snapshot: (withWindows) => ({
      screens: structuredClone(screens),
      active: structuredClone(windows[0]),
      windows: withWindows ? structuredClone(windows) : []
    }),
    apply(moves) {
      for (const move of moves) {
        const window = windows.find(({ id }) => move.id === id)
        if (window) {
          window.rect = { ...move.rect }
        }
      }
    },
    isTrusted: () => true,
    frontmostApp: () => null,
    runningApps: () => [],
    watch: () => {}
  }
}
