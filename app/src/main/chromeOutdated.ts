// A Chrome left running while Chrome updated itself keeps running the old version, and macOS then
// refuses every window move on that copy (kAXErrorAPIDisabled) until it is opened again.
// Why: 2026-12-24 on m2-pro-3 (macOS 27.0) the four copies still on 158.x / 159.0.8154.108 refused
// and the five on the installed 159.0.8154.113 worked; reopening the four fixed them. User choice 1C:
// say why and reopen that one copy, and reopen a tool's own Chrome (its own --user-data-dir) by itself
// when nothing is using it.
import { execFile } from 'node:child_process'
import { lstatSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { promisify } from 'node:util'

const run = promisify(execFile)

/** Seconds from `ps -o etime=` (`[[dd-]hh:]mm:ss`). */
export function parseElapsed(text: string): number | null {
  const match = /^\s*(?:(\d+)-)?(?:(\d+):)?(\d+):(\d+)\s*$/.exec(text)
  if (!match) {
    return null
  }
  const [, days, hours, minutes, seconds] = match
  return (
    Number(days ?? 0) * 86_400 + Number(hours ?? 0) * 3_600 + Number(minutes) * 60 + Number(seconds)
  )
}

/**
 * The options a Chrome copy was started with, from its `ps` command line. Each option starts with
 * `--`, so a value with spaces stays whole; pages given at the end (about:blank, a URL) are left
 * out because the restored session brings the tabs back.
 */
export function parseChromeArgs(command: string, executable: string): string[] {
  const rest = command.startsWith(executable) ? command.slice(executable.length) : command
  const parts = rest
    .split(/\s+(?=--)/)
    .map((part) => part.trim())
    .filter((part) => part.startsWith('--'))
  const last = parts.length - 1
  if (last >= 0) {
    // Why: pages given after the last option belong to no option.
    parts[last] = (parts[last] ?? '').replace(
      /\s+(?:about:|chrome:|https?:|file:)\S*(?:\s.*)?$/,
      ''
    )
  }
  return parts
}

export function debuggingPort(args: readonly string[]): number | null {
  for (const arg of args) {
    const match = /^--remote-debugging-port=(\d+)$/.exec(arg)
    if (match) {
      return Number(match[1])
    }
  }
  return null
}

/** A copy a tool started with its own profile; the user's own Chrome has no --user-data-dir. */
export function isToolCopy(args: readonly string[]): boolean {
  return args.some((arg) => arg.startsWith('--user-data-dir='))
}

/** When the installed version took its place: the framework's `Versions/Current` link. */
export function installedAt(bundlePath: string): number | null {
  try {
    const frameworks = join(bundlePath, 'Contents', 'Frameworks')
    const framework = readdirSync(frameworks).find((name) => name.endsWith(' Framework.framework'))
    return framework ? lstatSync(join(frameworks, framework, 'Versions', 'Current')).mtimeMs : null
  } catch {
    return null
  }
}

export type ChromeCopy = { pid: number; args: string[]; startedAt: number }

export async function readCopy(pid: number, bundlePath: string): Promise<ChromeCopy | null> {
  try {
    const { stdout } = await run('/bin/ps', ['-ww', '-o', 'etime=,command=', '-p', String(pid)])
    const match = /^\s*(\S+)\s+(.*)$/.exec(stdout.trim())
    const elapsed = match ? parseElapsed(match[1] ?? '') : null
    if (!match || elapsed === null) {
      return null
    }
    const executable = join(
      bundlePath,
      'Contents',
      'MacOS',
      bundlePath.replace(/^.*\/|\.app$/g, '')
    )
    return {
      pid,
      args: parseChromeArgs(match[2] ?? '', executable),
      startedAt: Date.now() - elapsed * 1000
    }
  } catch {
    return null
  }
}

/** Started before the installed version arrived, so it still runs the old one (a minute of slack). */
export function isOutdated(copy: ChromeCopy, installed: number | null): boolean {
  return installed !== null && copy.startedAt < installed - 60_000
}

/** Something other than Chrome itself holds a connection to the copy's debugging port. */
export async function isDebuggerAttached(port: number): Promise<boolean> {
  try {
    const { stdout } = await run('/usr/sbin/lsof', [
      '-nP',
      `-iTCP:${port}`,
      '-sTCP:ESTABLISHED',
      '-Fc'
    ])
    return stdout
      .split('\n')
      .filter((line) => line.startsWith('c'))
      .some((line) => !/^c(Google|Chromium|Microsoft Edge|Brave)/.test(line))
  } catch {
    // lsof exits 1 when nothing matches.
    return false
  }
}

/** The `open` arguments that start this copy again as a new copy with its own options and its tabs. */
export function reopenArgs(bundleId: string, args: readonly string[]): string[] {
  const kept = args.filter((arg) => arg !== '--restore-last-session')
  return ['-n', '-b', bundleId, '--args', ...kept, '--restore-last-session']
}
