import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { clearWindowHabits, countWindowHabits } from '../src/main/windowHabits.ts'

const mock = vi.hoisted(() => ({ dir: '' }))
vi.mock('electron', () => ({ app: { getPath: () => mock.dir } }))

beforeEach(() => {
  mock.dir = mkdtempSync(join(tmpdir(), 'split-window-habits-'))
})
afterEach(() => {
  rmSync(mock.dir, { recursive: true, force: true })
  vi.restoreAllMocks()
})

it('counts top-level records and persists zero only after a successful clear', () => {
  const file = join(mock.dir, 'WindowHabits.json')
  expect(countWindowHabits()).toBe(0)
  writeFileSync(file, JSON.stringify({ first: [1, 2], second: [3] }))
  expect(countWindowHabits()).toBe(2)
  mkdirSync(`${file}.tmp`)
  vi.spyOn(console, 'error').mockImplementation(() => {})
  expect(clearWindowHabits()).toBe(false)
  expect(countWindowHabits()).toBe(2)
  rmSync(`${file}.tmp`, { recursive: true })
  expect(clearWindowHabits()).toBe(true)
  expect(countWindowHabits()).toBe(0)
  expect(readFileSync(file, 'utf8')).toBe('{}')
})

it('reports unreadable records instead of treating them as an empty table', () => {
  writeFileSync(join(mock.dir, 'WindowHabits.json'), 'not json')
  expect(() => countWindowHabits()).toThrow()
})
