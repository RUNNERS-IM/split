import { BrowserWindow, screen, shell } from 'electron'
import { createToast } from './runners/toast'

export function createSplitToast(preload: () => string, url: () => string, locale: () => string) {
  return createToast({
    displayAtPointer: () => screen.getDisplayNearestPoint(screen.getCursorScreenPoint()),
    beep: () => shell.beep(),
    create(view, events, width) {
      const window = new BrowserWindow({
        width,
        height: 160,
        show: false,
        frame: false,
        transparent: true,
        hasShadow: false,
        resizable: false,
        focusable: false,
        skipTaskbar: true,
        alwaysOnTop: true,
        webPreferences: { preload: preload(), contextIsolation: true, sandbox: true }
      })
      window.setAlwaysOnTop(true, 'floating')
      window.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true })
      const language = locale()
      const ipc = window.webContents.ipc
      ipc.handle('toast:view', () => ({ ...view, locale: language }))
      ipc.on('toast:measure', (_event, height: number) => events.measure(height))
      ipc.on('toast:hover', (_event, paused: boolean) => events.hover(paused === true))
      ipc.on('toast:dismiss', () => events.dismiss())
      ipc.on('toast:action', () => events.action())
      window.once('closed', events.closed)
      void window.loadURL(url()).catch((error: unknown) => {
        console.error('split: toast:', error)
        if (!window.isDestroyed()) {
          window.close()
        }
      })
      return window
    }
  })
}
