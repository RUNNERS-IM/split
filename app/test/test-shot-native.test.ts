import { expect, it, vi } from 'vitest'
import { selectSplitNative } from '../src/main/test-shot-native'

it('촬영 중에는 실제 창 모듈을 불러오지 않고 예시 창만 움직인다', () => {
  const load = vi.fn()
  const native = selectSplitNative(true, load)
  const rect = { x: 10, y: 20, width: 100, height: 80 }
  native.watch(vi.fn())
  native.apply([{ id: 1, rect }])
  expect(load).not.toHaveBeenCalled()
  expect(native.snapshot(true).windows[0].rect).toEqual(rect)
  expect(native.snapshot(false).windows).toEqual([])
  expect(native.snapshot(true).screens[0].id).toBe('demo-display')
})
