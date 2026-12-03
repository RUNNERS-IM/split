import { app } from 'electron'
import { expect, it, vi } from 'vitest'
import {
  layouts,
  saveCurrentLayout,
  setupLayouts,
  withDemoLayoutStorage
} from '../src/main/layouts'

vi.mock('electron', () => ({
  ipcMain: { handle: vi.fn() },
  app: {
    getPath: vi.fn(() => {
      throw new Error('촬영에서 실제 설정 경로를 읽었습니다')
    })
  }
}))

const options = {
  native: {
    snapshot: () => ({ screens: [], windows: [] }),
    apply: vi.fn()
  },
  preload: '',
  rendererUrl: (page: string) => page,
  gap: () => 0,
  moved: vi.fn(),
  canOpenApps: false
}

it('각 촬영 조합은 빈 배치 목록으로 시작하며 설정 파일을 읽거나 쓰지 않는다', async () => {
  setupLayouts({ ...options, demo: true })
  await expect(
    withDemoLayoutStorage(async () => {
      expect(layouts()).toHaveLength(0)
      saveCurrentLayout('배치 1', false)
      expect(layouts().map(({ name }) => name)).toEqual(['배치 1'])
      throw new Error('촬영 중단')
    })
  ).rejects.toThrow('촬영 중단')
  await withDemoLayoutStorage(async () => {
    expect(layouts()).toHaveLength(0)
    expect(saveCurrentLayout('배치 1', false)?.name).toBe('배치 1')
  })
  expect(app.getPath).not.toHaveBeenCalled()
})

it('보통 실행에서는 시험용 배치 저장소를 열 수 없다', async () => {
  setupLayouts(options)
  await expect(withDemoLayoutStorage(async () => {})).rejects.toThrow('예시 배치 저장소')
})
