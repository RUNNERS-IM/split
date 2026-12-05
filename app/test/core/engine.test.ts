import assert from 'node:assert/strict'
import { test } from 'vitest'

import { Action, cycleStep } from '../../src/core/actions.ts'
import {
  Engine,
  type Screen,
  type Snapshot,
  screensInConsistentOrder
} from '../../src/core/engine.ts'
import { Rect } from '../../src/core/geometry.ts'

function screen(x: number, primary: boolean): Screen {
  return {
    frame: new Rect(x, 0, 1920, 1080),
    workArea: new Rect(x, 0, 1920, 1040),
    scale: 1,
    primary
  }
}

function snapshot(rect: Rect): Snapshot {
  return {
    active: { id: 7, rect, app: 'editor' },
    screens: [screen(0, true), screen(1920, false)],
    windows: []
  }
}

test('left and right halves cycle through five widths and keep their edge with a gap', () => {
  const engine = new Engine()
  const area = screen(0, true).workArea
  for (const action of [Action.MoveToLeftHalf, Action.MoveToRightHalf]) {
    let rect = new Rect(100, 100, 800, 600)
    const widths = [952, 1192, 1432, 472, 712, 952]
    const labels = [null, '5/8', '3/4', '1/4', '3/8', null]
    for (const [turn, width] of widths.entries()) {
      rect = engine.plan(action, snapshot(rect), 16).moves[0]!.rect
      const x = action === Action.MoveToLeftHalf ? 0 : area.width - width
      assert.deepEqual(rect, new Rect(x, 0, width, 1040))
      assert.equal(cycleStep(action, rect, area), labels[turn])
    }
  }
})

test('the label names each turn of the top, bottom and corner cycles', () => {
  const engine = new Engine()
  const area = screen(0, true).workArea
  for (const action of [
    Action.MoveToTopHalf,
    Action.MoveToBottomHalf,
    Action.MoveToUpperLeft,
    Action.MoveToUpperRight,
    Action.MoveToLowerLeft,
    Action.MoveToLowerRight
  ]) {
    let rect = new Rect(100, 100, 800, 600)
    const steps = []
    for (let turn = 0; turn < 6; turn += 1) {
      rect = engine.plan(action, snapshot(rect), 16).moves[0]!.rect
      steps.push(cycleStep(action, rect, area))
    }
    assert.deepEqual(steps, [null, '5/8', '3/4', '1/4', '3/8', null], action)
  }
  assert.equal(cycleStep(Action.MoveToCenter, new Rect(0, 0, 480, 260), area), null)
})

test('an app that cannot get as small as a quarter still goes on to three eighths', () => {
  const engine = new Engine()
  for (const action of [Action.MoveToLeftHalf, Action.MoveToRightHalf, Action.MoveToUpperLeft]) {
    let rect = new Rect(100, 100, 800, 600)
    for (let turn = 0; turn < 4; turn += 1) {
      rect = engine.plan(action, snapshot(rect), 16).moves[0]!.rect
    }
    // The fourth press asked for a quarter; the app keeps the window 600 points wide instead.
    const keptRight = action === Action.MoveToRightHalf
    rect = new Rect(keptRight ? rect.maxX() - 600 : rect.x, rect.y, 600, rect.height)
    const threeEighths = engine.plan(action, snapshot(rect), 16).moves[0]!.rect
    assert.equal(threeEighths.width, 712, action)
  }
})

test('a window the user resized is not taken for a step the app could not reach', () => {
  const engine = new Engine()
  let rect = engine.plan(Action.MoveToLeftHalf, snapshot(new Rect(100, 100, 800, 600)), 16)
    .moves[0]!.rect
  rect = engine.plan(Action.MoveToTopHalf, snapshot(rect), 16).moves[0]!.rect
  rect = new Rect(rect.x, rect.y, rect.width, rect.height + 100)
  const next = engine.plan(Action.MoveToLeftHalf, snapshot(rect), 16).moves[0]!.rect
  assert.equal(next.width, 952)
})

test('fullscreen twice restores', () => {
  const engine = new Engine()
  const start = new Rect(100, 100, 800, 600)
  const full = engine.plan(Action.MoveToFullscreen, snapshot(start), 0)
  assert.deepEqual(full.moves[0]!.rect, new Rect(0, 0, 1920, 1040))
  const back = engine.plan(Action.MoveToFullscreen, snapshot(full.moves[0]!.rect), 0)
  assert.deepEqual(back.moves[0]!.rect, start)
})

test('undo and redo walk the history', () => {
  const engine = new Engine()
  const start = new Rect(100, 100, 800, 600)
  const half = engine.plan(Action.MoveToRightHalf, snapshot(start), 0).moves[0]!.rect
  const undo = engine.plan(Action.UndoLastMove, snapshot(half), 0)
  assert.deepEqual(undo.moves[0]!.rect, start)
  const redo = engine.plan(Action.RedoLastMove, snapshot(start), 0)
  assert.deepEqual(redo.moves[0]!.rect, half)
  assert.deepEqual(engine.plan(Action.RedoLastMove, snapshot(half), 0).feedback, { kind: 'Failed' })
})

test('next display wraps around', () => {
  const engine = new Engine()
  const moved = engine.plan(Action.MoveToNextDisplay, snapshot(new Rect(0, 0, 800, 600)), 0)
  assert.deepEqual(moved.moves[0]!.rect, new Rect(2480, 220, 800, 600))
  const back = engine.plan(Action.MoveToNextDisplay, snapshot(moved.moves[0]!.rect), 0)
  assert.deepEqual(back.moves[0]!.rect, new Rect(560, 220, 800, 600))
})

test('arrange then one undo puts everything back', () => {
  const engine = new Engine()
  const snap = snapshot(new Rect(100, 100, 800, 600))
  snap.windows = [
    { id: 1, rect: new Rect(100, 100, 800, 600), app: 'a' },
    { id: 2, rect: new Rect(300, 200, 700, 500), app: 'b' },
    { id: 3, rect: new Rect(2000, 200, 700, 500), app: 'c' },
    { id: 4, rect: new Rect(10, 10, 40, 40), app: 'd' }
  ]
  const arranged = engine.plan(Action.ArrangeWindows, snap, 0)
  assert.deepEqual(arranged.feedback, { kind: 'Arranged', count: 2 })
  assert.deepEqual(arranged.moves[0], { id: 1, rect: new Rect(0, 0, 960, 1040) })
  const undone = engine.plan(Action.UndoLastMove, snap, 0)
  assert.deepEqual(undone.feedback, { kind: 'ArrangeUndone' })
  assert.equal(undone.moves.length, 2)
})

test('primary screen comes first', () => {
  const ordered = screensInConsistentOrder([
    screen(-1920, false),
    screen(0, true),
    screen(1920, false)
  ])
  assert.ok(ordered[0]!.primary)
  assert.equal(ordered[1]!.frame.x, 1920)
})
