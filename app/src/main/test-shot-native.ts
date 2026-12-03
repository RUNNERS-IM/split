import type { Native, NativeSnapshot } from './index'
import { t } from './i18n'

/** 촬영을 켜면 시스템 창을 읽거나 움직이는 모듈 자체를 불러오지 않는다. */
export function selectSplitNative(shooting: boolean, load: () => Native): Native {
  if (!shooting) {
    return load()
  }
  const frame = { x: 0, y: 0, width: 1496, height: 967 }
  const windows = Array.from({ length: 4 }, (_, index) => ({
    id: index + 1,
    app: ['Studio', 'Notes', 'Board', 'Calendar'][index],
    bundle: `im.runners.demo.${index + 1}`,
    title: '',
    rect: { x: 90 + index * 190, y: 70 + index * 85, width: 500, height: 350 }
  }))
  const external = (index: number, x: number) => {
    const bounds = { x, y: 0, width: 2560, height: 1440 }
    return {
      id: `demo-display-${index}`,
      name: t('LayoutDemoExternalDisplay', index),
      primary: false,
      scale: 2,
      frame: bounds,
      workArea: bounds
    }
  }
  const screens = (): NativeSnapshot['screens'] => [
    external(1, -2560),
    {
      id: 'demo-display',
      name: t('LayoutDemoBuiltInDisplay'),
      primary: true,
      scale: 2,
      frame,
      workArea: frame
    },
    external(2, frame.width)
  ]
  return {
    snapshot: (withWindows) => ({
      screens: structuredClone(screens()),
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
