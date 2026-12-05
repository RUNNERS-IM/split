import assert from 'node:assert/strict'
import { test } from 'vitest'

import { Action } from '../../src/core/actions.ts'
import { calculate } from '../../src/core/calc.ts'
import { Rect } from '../../src/core/geometry.ts'

const SCREEN = new Rect(0, 0, 1920, 1040)

function calc(action: Action, window: Rect): Rect {
  const rect = calculate(action, window, SCREEN, SCREEN)
  assert.ok(rect !== null)
  return rect
}

test('left and right halves cycle 1/2, 2/3, 3/4, then 1/4 and 1/3 from smallest up', () => {
  for (const side of [Action.MoveToLeftHalf, Action.MoveToRightHalf]) {
    let window = new Rect(100, 100, 800, 600)
    for (const width of [960, 1152, 1536, 384, 768, 960]) {
      window = calc(side, window)
      const x = side === Action.MoveToLeftHalf ? 0 : SCREEN.width - width
      assert.deepEqual(window, new Rect(x, 0, width, 1040))
    }
  }
})

test('top and bottom halves cycle through the same five heights, keeping their edge', () => {
  for (const side of [Action.MoveToTopHalf, Action.MoveToBottomHalf]) {
    let window = new Rect(100, 100, 800, 600)
    for (const height of [520, 624, 832, 208, 416, 520]) {
      window = calc(side, window)
      const y = side === Action.MoveToTopHalf ? 0 : SCREEN.height - height
      assert.deepEqual(window, new Rect(0, y, 1920, height), side)
    }
  }
})

test('every corner cycles through the same five widths, keeping its corner', () => {
  for (const corner of [
    Action.MoveToUpperLeft,
    Action.MoveToUpperRight,
    Action.MoveToLowerLeft,
    Action.MoveToLowerRight
  ]) {
    let window = new Rect(100, 100, 800, 600)
    for (const width of [960, 1152, 1536, 384, 768, 960]) {
      window = calc(corner, window)
      const right = corner === Action.MoveToUpperRight || corner === Action.MoveToLowerRight
      const lower = corner === Action.MoveToLowerLeft || corner === Action.MoveToLowerRight
      const x = right ? SCREEN.width - width : 0
      assert.deepEqual(window, new Rect(x, lower ? 520 : 0, width, 520), corner)
    }
  }
})

test('top and bottom follow a downward y axis', () => {
  const top = calc(Action.MoveToTopHalf, new Rect(100, 100, 800, 600))
  assert.deepEqual(top, new Rect(0, 0, 1920, 520))
  const bottom = calc(Action.MoveToBottomHalf, new Rect(100, 100, 800, 600))
  assert.deepEqual(bottom, new Rect(0, 520, 1920, 520))
  const upperRight = calc(Action.MoveToUpperRight, new Rect(100, 100, 800, 600))
  assert.deepEqual(upperRight, new Rect(960, 0, 960, 520))
  const lowerLeft = calc(Action.MoveToLowerLeft, new Rect(100, 100, 800, 600))
  assert.deepEqual(lowerLeft, new Rect(0, 520, 960, 520))
})

test('center and fullscreen', () => {
  const centered = calc(Action.MoveToCenter, new Rect(0, 0, 800, 600))
  assert.deepEqual(centered, new Rect(560, 220, 800, 600))
  assert.deepEqual(calc(Action.MoveToFullscreen, new Rect(0, 0, 800, 600)), SCREEN)
})

test('thirds go left to right then top to bottom', () => {
  const first = calc(Action.MoveToNextThird, new Rect(100, 100, 800, 600))
  assert.deepEqual(first, new Rect(0, 0, 640, 1040))
  const second = calc(Action.MoveToNextThird, first)
  assert.deepEqual(second, new Rect(640, 0, 640, 1040))
  const third = calc(Action.MoveToNextThird, second)
  assert.deepEqual(third, new Rect(1280, 0, 640, 1040))
  const topRow = calc(Action.MoveToNextThird, third)
  assert.deepEqual(topRow, new Rect(0, 0, 1920, 346))
})

test('next display centers a window that fits', () => {
  const other = new Rect(1920, 0, 1280, 1000)
  const moved = calculate(Action.MoveToNextDisplay, new Rect(0, 0, 800, 600), SCREEN, other)
  assert.deepEqual(moved, new Rect(2160, 200, 800, 600))
})

test('larger grows by thirty points', () => {
  const larger = calc(Action.MakeLarger, new Rect(500, 200, 800, 600))
  assert.deepEqual(larger, new Rect(485, 185, 830, 630))
})

test('undo has no calculation', () => {
  assert.equal(calculate(Action.UndoLastMove, SCREEN, SCREEN, SCREEN), null)
})

test('maximize height keeps the column and fills top to bottom', () => {
  assert.deepEqual(
    calc(Action.MaximizeHeight, new Rect(300, 200, 800, 400)),
    new Rect(300, 0, 800, 1040)
  )
})

test('moving to an edge keeps the size', () => {
  const window = new Rect(300, 200, 800, 400)
  assert.deepEqual(calc(Action.MoveLeft, window), new Rect(0, 200, 800, 400))
  assert.deepEqual(calc(Action.MoveRight, window), new Rect(1120, 200, 800, 400))
  assert.deepEqual(calc(Action.MoveUp, window), new Rect(300, 0, 800, 400))
  assert.deepEqual(calc(Action.MoveDown, window), new Rect(300, 640, 800, 400))
})

test('two thirds fill the left or right two thirds', () => {
  const window = new Rect(100, 100, 800, 600)
  assert.deepEqual(calc(Action.FirstTwoThirds, window), new Rect(0, 0, 1280, 1040))
  assert.deepEqual(calc(Action.LastTwoThirds, window), new Rect(640, 0, 1280, 1040))
})
