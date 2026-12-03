import { expect, it, vi } from 'vitest'
import { loadLanguage } from '../src/main/i18n'
import { selectSplitNative } from '../src/main/test-shot-native'

vi.mock('electron', () => ({ app: { isPackaged: true } }))

it('촬영 중에는 실제 창 모듈을 불러오지 않고 예시 창만 움직인다', () => {
  const load = vi.fn()
  const native = selectSplitNative(true, load)
  const rect = { x: 10, y: 20, width: 100, height: 80 }
  native.watch(vi.fn())
  native.apply([{ id: 1, rect }])
  expect(load).not.toHaveBeenCalled()
  expect(native.snapshot(true).windows[0].rect).toEqual(rect)
  expect(native.snapshot(false).windows).toEqual([])
  expect(native.snapshot(true).screens.find((screen) => screen.primary)?.id).toBe('demo-display')
})

it('언어를 바꾸면 예시 모니터의 이름도 바뀌고 화면 픽셀 수는 유지된다', () => {
  const native = selectSplitNative(true, vi.fn())
  const displays = () => native.snapshot(false).screens
  loadLanguage(['ko'])
  expect(displays().map((screen) => screen.name)).toEqual([
    '외장 디스플레이 1',
    '내장 Retina 디스플레이',
    '외장 디스플레이 2'
  ])
  loadLanguage(['ja'])
  expect(displays().map((screen) => screen.name)).toEqual([
    '外部ディスプレイ 1',
    '内蔵Retinaディスプレイ',
    '外部ディスプレイ 2'
  ])
  expect(displays().map(({ frame, scale }) => [frame.width * scale, frame.height * scale])).toEqual(
    [
      [5120, 2880],
      [2992, 1934],
      [5120, 2880]
    ]
  )
})
