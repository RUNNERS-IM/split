import { app } from 'electron'
import { createHash } from 'node:crypto'
import { readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  mergeAccountSettings,
  sameAccountSettings,
  type SplitAccountSettings
} from '../core/accountSync.ts'

export type LearnedPlaceRow = {
  displaySetKey: string
  appId: string
  rect: { displayId: string; x: number; y: number; width: number; height: number }
  seenDays: number
}

type CloudPlace = LearnedPlaceRow & { id: string; updatedAt: string }
type Remembered = { data: SplitAccountSettings; placeKeys: string[]; syncedAt: string }
type SyncRequest = <T>(
  path: string,
  signal: AbortSignal,
  method?: 'PUT' | 'DELETE',
  body?: unknown
) => Promise<{ status: number; data?: T }>

type Options = {
  account: () => string | null
  pro: () => boolean
  readLocal: () => SplitAccountSettings
  readRemote: (data: unknown) => SplitAccountSettings
  apply: (settings: SplitAccountSettings) => void
  localPlaces: () => LearnedPlaceRow[]
  cloudPlaces: (places: LearnedPlaceRow[]) => void
  removePlaces: (keys: string[]) => void
  request: SyncRequest
  publishDevice: () => void
  changed: () => void
}

function cacheFile() {
  return join(app.getPath('userData'), 'AccountSync.json')
}

function readCache(): Record<string, Remembered> {
  try {
    const value: unknown = JSON.parse(readFileSync(cacheFile(), 'utf8'))
    return value && typeof value === 'object' && !Array.isArray(value)
      ? (value as Record<string, Remembered>)
      : {}
  } catch {
    return {}
  }
}

function writeCache(cache: Record<string, Remembered>) {
  const temp = `${cacheFile()}.tmp`
  writeFileSync(temp, JSON.stringify(cache), { mode: 0o600 })
  renameSync(temp, cacheFile())
}

export function accountKey(account: string) {
  return createHash('sha256').update(account.trim().toLowerCase()).digest('hex')
}

function key(row: Pick<LearnedPlaceRow, 'displaySetKey' | 'appId'>) {
  return JSON.stringify([row.displaySetKey, row.appId])
}

type SettingsResponse = { version: number; pro: boolean; data: unknown }

export function createSplitAccountSync(options: Options) {
  const cache = readCache()
  let active: { email: string; signal: AbortController } | undefined
  let timer: ReturnType<typeof setTimeout> | undefined
  let interval: ReturnType<typeof setInterval> | undefined
  let running = false
  let again = false
  let clearRequested = false

  function syncedAt() {
    return active ? (cache[accountKey(active.email)]?.syncedAt ?? null) : null
  }

  async function sync() {
    timer = undefined
    const session = active
    if (!session) {
      return
    }
    if (running) {
      again = true
      return
    }
    running = true
    const id = accountKey(session.email)
    const before = cache[id]
    const { signal } = session.signal
    const assertActive = () => signal.throwIfAborted()

    try {
      options.publishDevice()
      const fetchSettings = async () => {
        const response = await options.request<SettingsResponse>('settings', signal)
        if (response.status !== 200 || !response.data) {
          throw new Error('Split settings unavailable')
        }
        return response.data
      }
      let local = options.readLocal()
      let remote = await fetchSettings()
      let serverData = options.readRemote(remote.data)
      let merged = mergeAccountSettings(before?.data, local, serverData)
      for (let attempt = 0; attempt < 2; attempt += 1) {
        assertActive()
        if (!options.pro() || !remote.pro || sameAccountSettings(merged, serverData)) {
          break
        }
        const result = await options.request<SettingsResponse>('settings', signal, 'PUT', {
          data: merged,
          version: remote.version
        })
        if (result.status === 409 && attempt === 0) {
          remote = await fetchSettings()
          local = options.readLocal()
          serverData = options.readRemote(remote.data)
          merged = mergeAccountSettings(before?.data, local, serverData)
          continue
        }
        if (result.status !== 200 || !result.data) {
          throw new Error('Split settings save failed')
        }
        serverData = options.readRemote(result.data.data)
        merged = serverData
        break
      }
      assertActive()
      options.apply(mergeAccountSettings(local, options.readLocal(), merged))
      cache[id] = {
        data: serverData,
        placeKeys: before?.placeKeys ?? [],
        syncedAt: before?.syncedAt ?? ''
      }
      writeCache(cache)

      if (clearRequested) {
        const response = await options.request('learned-places', signal, 'DELETE')
        if (response.status !== 204) {
          throw new Error('Split learned places clear failed')
        }
        assertActive()
        clearRequested = false
      }
      const response = await options.request<{ places: CloudPlace[] }>('learned-places', signal)
      if (response.status !== 200 || !response.data) {
        throw new Error('Split learned places unavailable')
      }
      assertActive()
      const rows = new Map(response.data.places.map((row) => [key(row), row]))
      const removed = (before?.placeKeys ?? []).filter((entry) => !rows.has(entry))
      options.removePlaces(removed)
      if (options.pro() && remote.pro) {
        for (const row of options.localPlaces()) {
          const mapped = key(row)
          const previous = rows.get(mapped)
          if (
            previous &&
            (previous.seenDays >= row.seenDays ||
              Object.keys(row.rect).every((field) => {
                const coordinate = field as keyof LearnedPlaceRow['rect']
                return row.rect[coordinate] === previous.rect[coordinate]
              }))
          ) {
            continue
          }
          const updated = await options.request<CloudPlace>('learned-places', signal, 'PUT', {
            ...row,
            updatedAt: previous?.updatedAt ?? null
          })
          assertActive()
          if (updated.status === 409) {
            again = true
            break
          }
          if (updated.status !== 200 || !updated.data) {
            throw new Error('Split learned place save failed')
          }
          rows.set(mapped, updated.data)
        }
      }
      assertActive()
      options.cloudPlaces([...rows.values()])
      cache[id] = {
        data: serverData,
        placeKeys: [...rows.keys()],
        syncedAt: new Date().toISOString()
      }
      writeCache(cache)
      options.changed()
    } catch (error) {
      if (!signal.aborted) {
        console.warn('split: account sync:', error instanceof Error ? error.message : 'failed')
      }
    } finally {
      running = false
      if (again) {
        again = false
        schedule()
      }
    }
  }

  function schedule() {
    if (!active || timer) {
      return
    }
    timer = setTimeout(() => void sync(), 500)
    timer.unref()
  }

  function update() {
    const email = options.account()
    if (email === (active?.email ?? null)) {
      return
    }
    active?.signal.abort()
    clearRequested = false
    options.cloudPlaces([])
    if (interval) {
      clearInterval(interval)
      interval = undefined
    }
    active = email ? { email, signal: new AbortController() } : undefined
    if (active) {
      interval = setInterval(schedule, 60_000)
      interval.unref()
      schedule()
    }
  }

  function clearPlaces() {
    if (active) {
      clearRequested = true
      options.cloudPlaces([])
      schedule()
    }
  }

  return { update, schedule, syncedAt, clearPlaces }
}
