import { describe, expect, it } from 'vitest'
import {
  debuggingPort,
  isOutdated,
  isToolCopy,
  parseChromeArgs,
  parseElapsed,
  reopenArgs
} from '../src/main/chromeOutdated'

const exe = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'

describe('outdated Chrome copies', () => {
  it('reads the elapsed time ps prints', () => {
    expect(parseElapsed('05:07')).toBe(307)
    expect(parseElapsed('02:05:07')).toBe(7507)
    expect(parseElapsed('11-02:05:07')).toBe(11 * 86_400 + 7507)
    expect(parseElapsed('soon')).toBeNull()
  })

  it("keeps a tool copy's options and drops the pages after them", () => {
    const args = parseChromeArgs(
      `${exe} --user-data-dir=/Users/runners/.pudding-chrome --remote-debugging-port=9342 --no-first-run --window-position=0,498 --window-size=748,469 about:blank`,
      exe
    )
    expect(args).toEqual([
      '--user-data-dir=/Users/runners/.pudding-chrome',
      '--remote-debugging-port=9342',
      '--no-first-run',
      '--window-position=0,498',
      '--window-size=748,469'
    ])
    expect(debuggingPort(args)).toBe(9342)
    expect(isToolCopy(args)).toBe(true)
  })

  it("keeps a value with spaces whole and treats the user's own Chrome as no tool copy", () => {
    const args = parseChromeArgs(
      `${exe} --user-data-dir=/Users/a/Library/Application Support/Tool Chrome --no-first-run https://example.com/x`,
      exe
    )
    expect(args).toEqual([
      '--user-data-dir=/Users/a/Library/Application Support/Tool Chrome',
      '--no-first-run'
    ])
    expect(parseChromeArgs(exe, exe)).toEqual([])
    expect(isToolCopy([])).toBe(false)
  })

  it('calls a copy outdated only when it started before the installed version arrived', () => {
    const installed = Date.UTC(2026, 11, 22, 0, 4)
    expect(isOutdated({ pid: 1, args: [], startedAt: installed - 86_400_000 }, installed)).toBe(
      true
    )
    expect(isOutdated({ pid: 1, args: [], startedAt: installed - 30_000 }, installed)).toBe(false)
    expect(isOutdated({ pid: 1, args: [], startedAt: installed + 60_000 }, installed)).toBe(false)
    expect(isOutdated({ pid: 1, args: [], startedAt: 0 }, null)).toBe(false)
  })

  it('reopens a copy as a new copy with its options and its tabs', () => {
    expect(
      reopenArgs('com.google.Chrome', ['--user-data-dir=/x', '--restore-last-session'])
    ).toEqual([
      '-n',
      '-b',
      'com.google.Chrome',
      '--args',
      '--user-data-dir=/x',
      '--restore-last-session'
    ])
  })
})
