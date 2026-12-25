// Other running macOS apps, found through `lsappinfo` so Split needs no extra native code:
// Spectacle (the app Split replaced), other window apps with the same shortcuts, and System Settings.
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { readCopy, reopenArgs } from './chromeOutdated.ts'

const run = promisify(execFile)

// Why: macOS 27.2 prints `lsappinfo info` as `pid = 61224 …`, `bundleID="…"`, `bundle path="…"` instead of
// the `"pid"=` · `"CFBundleIdentifier"=` · `"LSBundlePath"=` lines of earlier versions; reading only the
// old shape found no Chrome in front on m1-max-1, so every refusal got the general notice (2026-12-25).
/** The process id in `lsappinfo info` output, in either shape. */
export function infoPid(text: string): number | null {
  const pid = Number((/"pid"=(\d+)/.exec(text) ?? /^\s*pid = (\d+)/m.exec(text))?.[1])
  return pid > 0 ? pid : null
}

/** The bundle id in `lsappinfo info` output, in either shape. */
export function infoBundleId(text: string): string | null {
  return (
    (/"CFBundleIdentifier"="([^"]+)"/.exec(text) ?? /\bbundleID="([^"]+)"/.exec(text))?.[1] ?? null
  )
}

/** The bundle path in `lsappinfo info` output, in either shape. */
export function infoBundlePath(text: string): string | null {
  return (
    (/"LSBundlePath"="([^"]+)"/.exec(text) ?? /\bbundle path="([^"]+)"/.exec(text))?.[1] ?? null
  )
}

/** Process ids of the running apps with this bundle id; empty when none or outside macOS. */
export async function runningPids(bundleId: string): Promise<number[]> {
  if (process.platform !== 'darwin') {
    return []
  }
  try {
    const { stdout } = await run('/usr/bin/lsappinfo', ['find', `bundleid=${bundleId}`])
    const pids: number[] = []
    // Why: each line is `ASN:0x0-0x1a01a-"System Settings":`; the name may hold spaces, so only the number part is kept.
    for (const asn of stdout.match(/ASN:0x[0-9a-f]+-0x[0-9a-f]+/gi) ?? []) {
      const info = await run('/usr/bin/lsappinfo', ['info', '-only', 'pid', asn])
      const pid = infoPid(info.stdout)
      if (pid !== null) {
        pids.push(pid)
      }
    }
    return pids
  } catch {
    return []
  }
}

/**
 * The process id of the app in front when it has this bundle id, or null. Several copies of one
 * app can run at once (a second Chrome with its own --user-data-dir for a tool), so the one that
 * refused is told apart by its process id, not its bundle id.
 */
export async function frontPid(bundleId: string): Promise<number | null> {
  if (process.platform !== 'darwin') {
    return null
  }
  try {
    const asn = /ASN:0x[0-9a-f]+-0x[0-9a-f]+/i.exec(
      (await run('/usr/bin/lsappinfo', ['front'])).stdout
    )?.[0]
    if (!asn) {
      return null
    }
    const { stdout } = await run('/usr/bin/lsappinfo', [
      'info',
      '-only',
      'pid',
      '-only',
      'bundleid',
      asn
    ])
    const pid = infoPid(stdout)
    return pid !== null && infoBundleId(stdout) === bundleId ? pid : null
  } catch {
    return null
  }
}

/** Where the running app with this bundle id is installed, or null when it is not running. */
export async function appPath(bundleId: string): Promise<string | null> {
  if (process.platform !== 'darwin') {
    return null
  }
  try {
    const { stdout } = await run('/usr/bin/lsappinfo', ['find', `bundleid=${bundleId}`])
    const asn = /ASN:0x[0-9a-f]+-0x[0-9a-f]+/i.exec(stdout)?.[0]
    if (!asn) {
      return null
    }
    const info = await run('/usr/bin/lsappinfo', ['info', '-only', 'bundlepath', asn])
    return infoBundlePath(info.stdout)
  } catch {
    return null
  }
}

/** Takes `name` out of the login items so it does not start again at the next login. */
export async function removeLoginItem(name: string): Promise<void> {
  if (process.platform !== 'darwin') {
    return
  }
  try {
    // Why: macOS asks once whether Split may control System Events; when refused, the item stays.
    await run('/usr/bin/osascript', [
      '-e',
      `tell application "System Events" to delete (every login item whose name is "${name}")`
    ])
  } catch {
    // Refused or not a login item.
  }
}

/** How long an app gets to quit before `reopenApp` gives up, and how often to look. */
const QUIT_WAIT_MS = 10_000
const QUIT_LOOK_MS = 300

const RESTORABLE_CHROMIUM_BUNDLES = new Set([
  'com.google.Chrome',
  'com.google.Chrome.beta',
  'com.google.Chrome.dev',
  'com.google.Chrome.canary',
  'org.chromium.Chromium',
  'com.microsoft.edgemac',
  'com.microsoft.edgemac.Beta',
  'com.microsoft.edgemac.Dev',
  'com.microsoft.edgemac.Canary',
  'com.brave.Browser',
  'com.brave.Browser.beta',
  'com.brave.Browser.nightly'
])

/**
 * Quits the app with this bundle id and opens it again. Returns false when it was still running
 * after the wait (for example it asked to save a document), and then it is not opened again.
 * With `pid`, only that copy of the app is quit; other copies with the same bundle id (a Chrome
 * a tool started with its own profile) keep running, and the app is opened as a new copy.
 */
export async function reopenApp(
  bundleId: string,
  requestQuit?: (pid: number, bundleId: string) => boolean,
  pid?: number | null
): Promise<boolean> {
  if (process.platform !== 'darwin') {
    return false
  }
  const restoreSession = RESTORABLE_CHROMIUM_BUNDLES.has(bundleId)
  const running = await runningPids(bundleId)
  const targets = pid && running.includes(pid) ? [pid] : running
  // Why: a tool's own copy (its own --user-data-dir and debugging port) must come back as itself,
  // not as the user's default Chrome; read its options before it quits.
  const bundlePath = restoreSession && targets.length === 1 ? await appPath(bundleId) : null
  const copy = bundlePath && targets[0] ? await readCopy(targets[0], bundlePath) : null
  for (const target of targets) {
    if (restoreSession) {
      if (!requestQuit?.(target, bundleId)) {
        return false
      }
      continue
    }
    try {
      process.kill(target)
    } catch {
      // Already gone.
    }
  }
  const until = Date.now() + QUIT_WAIT_MS
  let others: number[] = []
  for (;;) {
    const now = await runningPids(bundleId)
    if (!targets.some((target) => now.includes(target))) {
      others = now
      break
    }
    if (Date.now() > until) {
      return false
    }
    await new Promise((resolve) => setTimeout(resolve, QUIT_LOOK_MS))
  }
  try {
    // Why: with another copy still running, `open -b` only brings that copy to the front.
    const args = copy?.args.length
      ? reopenArgs(bundleId, copy.args)
      : others.length > 0
        ? ['-n', '-b', bundleId]
        : ['-b', bundleId]
    if (restoreSession && !copy?.args.length) {
      args.push('--args', '--restore-last-session')
    }
    await run('/usr/bin/open', args)
    return true
  } catch {
    return false
  }
}
