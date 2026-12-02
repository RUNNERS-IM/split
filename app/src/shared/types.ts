import type { ToastView } from '../main/runners/toast'
// What the main process and the pages (settings, overlay, shortcut list, about) send each other.
// The preload script exposes `SplitApi` as `window.split`; every shape here crosses that bridge.

export type FeedbackStyle = 'off' | 'subtle' | 'strong'
export type FeedbackColor = 'accent' | 'blue' | 'purple' | 'pink' | 'orange' | 'green' | 'gray'
export type FeedbackDuration = 'short' | 'normal' | 'long'
export type FeedbackPosition = 'bottom' | 'top' | 'center'

export type FeedbackSettings = {
  style: FeedbackStyle
  color: FeedbackColor
  showShortcut: boolean
  duration: FeedbackDuration
  position: FeedbackPosition
}

export type Settings = {
  /** Space between windows in points: 0, 8, 16 or 24. */
  gap: number
  launchAtLogin: boolean
  showTrayIcon: boolean
  autoUpdate: boolean
  /** Holding ⌥⌘ for a second shows the shortcut list. */
  shortcutSheet: boolean
  rearrangeOnDisplayChange: boolean
  aiAutoMode?: boolean
  feedback: FeedbackSettings
  /** Action name → shortcut such as "alt+super+left"; a missing action uses the default, null means cleared. */
  shortcuts: Record<string, string | null>
  /** Bundle ids (macOS) or executable names where shortcuts stay off while that app is in front. */
  disabledApps: string[]
  /** Tips already shown once under the move label. */
  shownTips: string[]
  /** "Keep Both" was chosen when Spectacle was found running, so Split no longer offers to quit it. */
  keepSpectacle: boolean
}

export type ViewState = {
  settings: Settings
  /** Action name → default shortcut. */
  defaults: Record<string, string>
  /** Settings sections in order: [title key, action names]. */
  sections: [string, string[]][]
  /** Whether Split may move other apps' windows (Accessibility on macOS). */
  trusted: boolean
  /** The Left Half shortcut as shown on screen, empty when turned off; the permission guide suggests trying it. */
  leftHalfShortcut: string
  /** Actions whose shortcut another app already holds. */
  failures: string[]
  /** The app whose window Split last failed to move, until one of its windows moves again. */
  refusingApp: string | null
  /** Names of running window apps whose default shortcuts are the same as Split's. */
  conflictingApps: string[]
  version: string
  platform: 'darwin' | 'win32' | 'linux'
  /** The App Store build has no update check. */
  store: boolean
  habitProUnlocked?: boolean
  /**
   * macOS desktop settings that make desktops pile up or change order when monitors come and go:
   * "Automatically rearrange Spaces" (reorders) and "Displays have separate Spaces" (separate).
   * Null outside macOS and in the App Store build. The settings page warns when either is on.
   */
  spaces: { reorders: boolean; separate: boolean } | null
  /** The RUNNERS account the phone app reaches this computer through (src/main/phone.ts). */
  phone: {
    status: 'signedOut' | 'connecting' | 'connected' | 'offline'
    email: string | null
    /** The account's name in every RUNNERS app (the email's first part until one is chosen). */
    nickname: string | null
    customNickname: boolean
    name: string
  }
  /** Screen text for the chosen language, already merged over English. */
  strings: Record<string, string>
  /** BCP 47 tag of that language, for dates and plural rules. */
  locale: string
}

export type LinkKind = 'website' | 'help' | 'issues' | 'accessibility' | 'spaces'

export type SettingsTab = 'shortcuts' | 'effects' | 'general' | 'account' | 'about'

/** Everything one move label or highlight needs. Rects are in the overlay window's own coordinates. */
export type HabitAnswer = 'move' | 'always' | 'never'

export type OverlayPayload = {
  habit?: { id: number; move: string; always: string; never: string; rtl: boolean }
  /** "frame": highlight around moved windows; "label": text only; "preview": outline while hovering a menu row. */
  kind: 'frame' | 'label' | 'preview'
  rects: { x: number; y: number; width: number; height: number }[]
  title: string
  shortcut: string
  tip: string
  feedback: FeedbackSettings
  /** Milliseconds the label stays before fading. */
  duration: number
}

export type SheetPayload = {
  strings: Record<string, string>
  sections: { title: string; rows: { name: string; keys: string }[] }[]
}

/** The update window's words in the chosen language (update.* keys); it arrives in the page URL's hash as JSON. */
export type UpdatePageText = {
  lang: string
  rtl: boolean
  text: Record<string, string>
}

/** What the update window shows now (runners-app-kit UpdateOffer): sent again on every change. */
export type UpdateOffer = {
  version: string
  /** "What's new" lines in Korean or English, or null when the release text has none. */
  notes: string[] | null
  /** True while the download runs (a check from the menu); the buttons show once it is done. */
  downloading: boolean
  percent: number
  /** True for the one-time "updated to this version" note after an install while away; it only has a close button. */
  installed?: boolean
}

/** What the "Save Current Layout" window shows; it arrives in the page URL's hash as JSON. */
export type LayoutSavePayload = {
  kind: 'save'
  title: string
  message: string
  /** Filled in already ("Layout 3"); also used when the field is left empty. */
  defaultName: string
  placeholder: string
  /** "Restore automatically for these monitors", on at first. */
  auto: string
  /** "Also open apps that are closed", off at first. Left out where Split cannot start other apps. */
  openApps?: string
  /** The "open apps" box is a Pro feature and this Mac has not bought Pro: the box cannot be ticked. */
  openAppsLocked?: boolean
  trigger?: { apps: { id: string; name: string }[]; label: string; none: string; locked: boolean }
  save: string
  cancel: string
}

/** What the Split Pro window shows; same page as LayoutSavePayload. */
export type ProPayload = {
  kind: 'pro'
  title: string
  features: string
  monthly: string
  yearly: string
  /** The buy button, off until buying opens. */
  comingSoon: string
  signIn: string
  restore: string
  done: string
  /** "Free until launch", under the buttons. */
  note: string
}

export type LayoutPagePayload = LayoutSavePayload | ProPayload

/** The save window's answer; null is Cancel or closing the window. */
export type LayoutSaveAnswer = {
  name: string
  restoresForDisplays: boolean
  opensApps: boolean
  whenAppOpens?: string
} | null

/** One line of the tray panel (macOS), made from the menu template by src/core/panelItems.ts. */
type PanelLine = {
  label: string
  /** The template item's id, for lines the page gives its own picture (the on/off lines). */
  name?: string
  /** A data URL; template pictures are drawn in the text colour. */
  image?: string
  template?: boolean
  enabled: boolean
  toolTip?: string
}

export type PanelItem =
  | { kind: 'separator' }
  | { kind: 'heading'; label: string }
  | { kind: 'layouts'; card: unknown }
  | (PanelLine & {
      kind: 'item'
      id: string
      checked: boolean
      shortcut?: string
      sublabel?: string
      pill?: string
    })
  | (PanelLine & { kind: 'switch'; id: string; on: boolean })
  | (PanelLine & { kind: 'group'; id: string; items: PanelItem[] })

export type PanelView = {
  items: PanelItem[]
  /** The line on top: who is signed in and how the phone connection stands, with its two words in the chosen language. */
  account: ViewState['phone'] & { signInLine: string; connecting: string; locale: string }
}

export type SplitApi = {
  getState(): Promise<ViewState>
  /** Signs in for the phone app (making the account takes the code `phoneSendCode` mailed); `error` is the code the
   *  shared sign-in sheet shows (`bad`, `none`, `format`, `exists`, `code`, `many`, `network`), or null. */
  phoneSignIn(
    mode: 'login' | 'signup',
    email: string,
    password: string,
    code?: string
  ): Promise<{ error: string | null; state: ViewState }>
  /** Mails a six-digit code for making the account (`signup`) or choosing a new password (`reset`). */
  phoneSendCode(
    purpose: 'signup' | 'reset',
    email: string
  ): Promise<{ error: string | null; state: ViewState }>
  /** Sets a new password with the mailed code and signs in. */
  phoneResetPassword(
    email: string,
    code: string,
    password: string
  ): Promise<{ error: string | null; state: ViewState }>
  phoneSignOut(): Promise<ViewState>
  /** Saves the nickname every RUNNERS app shows; empty goes back to the email's first part. `error` is `format`
   *  (over 30 characters) or `network`, or null. */
  phoneSetNickname(name: string): Promise<{ error: 'format' | 'network' | null; state: ViewState }>
  saveSettings(settings: Settings): Promise<ViewState>
  restoreDefaultShortcuts(): Promise<ViewState>
  /** While recording, Split lets go of its own shortcuts so the keys reach the page. */
  setRecording(recording: boolean): Promise<void>
  previewFeedback(): Promise<void>
  openLink(kind: LinkKind): Promise<void>
  /** Asks macOS for Accessibility access (shows the system prompt the first time). */
  requestTrust(): Promise<boolean>
  /** The update window: its state now, its later changes, the button pressed, and its content height. */
  updateOffer(): Promise<UpdateOffer | null>
  onUpdateOffer(listener: (offer: UpdateOffer) => void): () => void
  answerUpdate(answer: 'install' | 'later'): Promise<void>
  fitUpdateHeight(height: number): void
  /** The "Save Current Layout" window's answer. */
  answerLayoutSave(answer: LayoutSaveAnswer): Promise<void>
  /** Opens the Split Pro window as a sheet on the window that asks (the Pro mark was clicked). */
  showPro(): Promise<void>
  /** Accessibility guide: "Later" closes it; reset clears Split's entry so the switch can be turned on again. */
  guideLater(): Promise<void>
  guideReset(): Promise<void>
  /** Called whenever the main process has newer state (permission granted, shortcut failed…). */
  onState(listener: (state: ViewState) => void): () => void
  onOverlay(listener: (payload: OverlayPayload | null) => void): () => void
  onSheet(listener: (payload: SheetPayload) => void): () => void
  /** Looks for a new version now and tells the result, like the update window does. */
  countWindowHabits(): Promise<number>
  clearWindowHabits(): Promise<boolean>
  answerWindowHabit(id: number, answer: HabitAnswer): Promise<void>
  checkForUpdates(): Promise<void>
  /** The main process asks the settings window to show a tab, and the sign-in sheet over it. */
  onSettingsTab(listener: (tab: SettingsTab, signIn: boolean) => void): () => void
  /** Tray panel (macOS): what it shows, and what happens on a click. */
  panelView(): Promise<PanelView>
  /** Runs a line; a switch answers with the panel as it is now and the panel stays open. */
  panelRun(id: string): Promise<PanelView | null>
  /** A monitor shape ("shape:<name>\t<display id>") or a saved layout ("saved:<id>") from the layout card. */
  panelChoose(chosen: string): Promise<void>
  /** Closes the panel and opens Settings: ⌘,, or the account line on the Account tab. */
  panelSettings(tab?: 'account', signIn?: boolean): Promise<void>
  panelAccountMenu(
    open: boolean
  ): Promise<{ side: 'left' | 'right'; offset: number; submenuWidth: number } | null>
  panelFit(height: number): void
  panelClose(): void
  /** The panel was opened again: fold everything and read the items anew. */
  onPanelShown(listener: (view: PanelView) => void): () => void
}

declare global {
  // oxlint-disable-next-line typescript/consistent-type-definitions -- adding to the global Window needs an interface
  interface Window {
    split: SplitApi
    splitToast: {
      view: () => Promise<ToastView & { locale: string }>
      measure: (height: number) => void
      hover: (paused: boolean) => void
      dismiss: () => void
      action: () => void
    }
  }
}
