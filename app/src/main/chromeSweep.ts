// Reopens a tool's own Chrome that still runs the version from before Chrome updated itself, so its
// windows can be moved again before anyone presses a shortcut (2026-12-24 user choice 1C). Only copies
// with their own --user-data-dir and a debugging port that nothing is connected to, and that are not
// in front, are reopened; the user's own Chrome only gets the notice when it refuses.
import { appPath, frontPid, reopenApp, runningPids } from './apps.ts'
import {
  debuggingPort,
  installedAt,
  isDebuggerAttached,
  isOutdated,
  isToolCopy,
  readCopy
} from './chromeOutdated.ts'

const CHROME_BUNDLES = [
  'com.google.Chrome',
  'com.google.Chrome.beta',
  'com.google.Chrome.dev',
  'com.google.Chrome.canary'
]
const FIRST_MS = 60_000
const EVERY_MS = 10 * 60_000

/** Whether the copy of this Chrome with this process id runs an older version than the installed one. */
export async function isOutdatedChrome(bundleId: string, pid: number | null): Promise<boolean> {
  const bundlePath = pid ? await appPath(bundleId) : null
  const copy = bundlePath && pid ? await readCopy(pid, bundlePath) : null
  return Boolean(copy && bundlePath && isOutdated(copy, installedAt(bundlePath)))
}

async function sweep(requestQuit?: (pid: number, bundleId: string) => boolean): Promise<void> {
  for (const bundleId of CHROME_BUNDLES) {
    const pids = await runningPids(bundleId)
    const bundlePath = pids.length > 0 ? await appPath(bundleId) : null
    if (!bundlePath) {
      continue
    }
    const installed = installedAt(bundlePath)
    const front = await frontPid(bundleId)
    for (const pid of pids) {
      const copy = await readCopy(pid, bundlePath)
      const port = copy ? debuggingPort(copy.args) : null
      if (!copy || pid === front || !isToolCopy(copy.args) || !isOutdated(copy, installed)) {
        continue
      }
      if (port === null || (await isDebuggerAttached(port))) {
        continue
      }
      const reopened = await reopenApp(bundleId, requestQuit, pid)
      console.info(
        `[chrome-sweep] ${reopened ? 'reopened' : 'could not reopen'} outdated ${bundleId} ${pid} (port ${port})`
      )
    }
  }
}

export function startChromeSweep(requestQuit?: (pid: number, bundleId: string) => boolean): void {
  let running = false
  const tick = (): void => {
    if (running) {
      return
    }
    running = true
    void sweep(requestQuit).finally(() => {
      running = false
    })
  }
  setTimeout(() => {
    tick()
    setInterval(tick, EVERY_MS).unref()
  }, FIRST_MS).unref()
}
