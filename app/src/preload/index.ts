// Gives every Split page `window.split` (see src/shared/types.ts) and nothing else from Node.
import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'
import type {
  OverlayPayload,
  PanelView,
  SettingsTab,
  SheetPayload,
  SplitApi,
  UpdateOffer,
  ViewState
} from '../shared/types'

function listen<T>(channel: string, listener: (value: T) => void): () => void {
  const handler = (_event: IpcRendererEvent, value: T) => listener(value)
  ipcRenderer.on(channel, handler)
  return () => ipcRenderer.removeListener(channel, handler)
}

const api: SplitApi = {
  getState: () => ipcRenderer.invoke('state:get'),
  phoneSignIn: (mode, email, password, code) =>
    ipcRenderer.invoke('phone:signIn', mode, email, password, code),
  phoneSendCode: (purpose, email) => ipcRenderer.invoke('phone:sendCode', purpose, email),
  phoneResetPassword: (email, code, password) =>
    ipcRenderer.invoke('phone:resetPassword', email, code, password),
  phoneSignOut: () => ipcRenderer.invoke('phone:signOut'),
  phoneSetNickname: (name) => ipcRenderer.invoke('phone:setNickname', name),
  saveSettings: (settings) => ipcRenderer.invoke('settings:save', settings),
  restoreDefaultShortcuts: () => ipcRenderer.invoke('shortcuts:restore'),
  setRecording: (recording) => ipcRenderer.invoke('shortcuts:recording', recording),
  previewFeedback: () => ipcRenderer.invoke('feedback:preview'),
  openLink: (kind) => ipcRenderer.invoke('link:open', kind),
  requestTrust: () => ipcRenderer.invoke('trust:request'),
  countWindowHabits: () => ipcRenderer.invoke('habit:count'),
  clearWindowHabits: () => ipcRenderer.invoke('habit:clear'),
  answerWindowHabit: (id, answer) => ipcRenderer.invoke('habit:answer', id, answer),
  checkForUpdates: () => ipcRenderer.invoke('update:check'),
  onSettingsTab: (listener) => {
    const handler = (_event: IpcRendererEvent, tab: SettingsTab, signIn: boolean) =>
      listener(tab, signIn)
    ipcRenderer.on('settings:tab', handler)
    return () => ipcRenderer.removeListener('settings:tab', handler)
  },
  updateOffer: () => ipcRenderer.invoke('update:offer'),
  answerUpdate: (answer) => ipcRenderer.invoke('update:answer', answer),
  fitUpdateHeight: (height) => ipcRenderer.send('update:fit', height),
  answerLayoutSave: (answer) => ipcRenderer.invoke('layout:answer', answer),
  showPro: () => ipcRenderer.invoke('pro:show'),
  guideLater: () => ipcRenderer.invoke('guide:later'),
  guideReset: () => ipcRenderer.invoke('guide:reset'),
  onState: (listener) => listen<ViewState>('state:changed', listener),
  onOverlay: (listener) => listen<OverlayPayload | null>('overlay:show', listener),
  onSheet: (listener) => listen<SheetPayload>('sheet:show', listener),
  onUpdateOffer: (listener) => listen<UpdateOffer>('update:offerChanged', listener),
  panelView: () => ipcRenderer.invoke('panel:view'),
  panelRun: (id) => ipcRenderer.invoke('panel:run', id),
  panelChoose: (chosen) => ipcRenderer.invoke('panel:choose', chosen),
  panelSettings: (tab, signIn) => ipcRenderer.invoke('panel:settings', tab, signIn),
  panelAccountMenu: (open) => ipcRenderer.invoke('panel:accountMenu', open),
  panelFit: (height) => ipcRenderer.send('panel:fit', height),
  panelClose: () => ipcRenderer.send('panel:close'),
  onPanelShown: (listener) => listen<PanelView>('panel:shown', listener)
}

contextBridge.exposeInMainWorld('split', api)

/*
 * Every page's html lang follows the app language. The shared font list picks the Korean, Japanese
 * or Chinese font first by lang, so a page left at lang="en" draws Japanese or Chinese Han
 * characters in a Korean font on Windows.
 */
let locale: string | null = null
function applyLocale(): void {
  if (locale !== null && document.documentElement) {
    document.documentElement.lang = locale
  }
}
window.addEventListener('DOMContentLoaded', applyLocale)
void ipcRenderer.invoke('state:get').then((state: ViewState) => {
  locale = state.locale
  applyLocale()
})
ipcRenderer.on('state:changed', (_event: IpcRendererEvent, state: ViewState) => {
  locale = state.locale
  applyLocale()
})

contextBridge.exposeInMainWorld('splitToast', {
  view: () => ipcRenderer.invoke('toast:view'),
  measure: (height: number) => ipcRenderer.send('toast:measure', height),
  hover: (paused: boolean) => ipcRenderer.send('toast:hover', paused),
  dismiss: () => ipcRenderer.send('toast:dismiss'),
  action: () => ipcRenderer.send('toast:action')
})
