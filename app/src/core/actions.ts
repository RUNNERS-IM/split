// The window actions. Names match the macOS app: `name()` is the shortcut name and the
// translation key.

export const Action = {
  MoveToCenter: 'MoveToCenter',
  MoveToFullscreen: 'MoveToFullscreen',
  MoveToLeftHalf: 'MoveToLeftHalf',
  MoveToRightHalf: 'MoveToRightHalf',
  MoveToTopHalf: 'MoveToTopHalf',
  MoveToBottomHalf: 'MoveToBottomHalf',
  MoveToUpperLeft: 'MoveToUpperLeft',
  MoveToLowerLeft: 'MoveToLowerLeft',
  MoveToUpperRight: 'MoveToUpperRight',
  MoveToLowerRight: 'MoveToLowerRight',
  MoveToNextDisplay: 'MoveToNextDisplay',
  MoveToPreviousDisplay: 'MoveToPreviousDisplay',
  MoveToNextThird: 'MoveToNextThird',
  MoveToPreviousThird: 'MoveToPreviousThird',
  MakeLarger: 'MakeLarger',
  MakeSmaller: 'MakeSmaller',
  UndoLastMove: 'UndoLastMove',
  RedoLastMove: 'RedoLastMove',
  ArrangeWindows: 'ArrangeWindows',
  MaximizeHeight: 'MaximizeHeight',
  MoveLeft: 'MoveLeft',
  MoveRight: 'MoveRight',
  MoveUp: 'MoveUp',
  MoveDown: 'MoveDown',
  FirstTwoThirds: 'FirstTwoThirds',
  LastTwoThirds: 'LastTwoThirds'
} as const

export type Action = (typeof Action)[keyof typeof Action]

/** Settings and menu sections, in the order the macOS settings window shows them. */
export const SECTIONS: readonly (readonly [string, readonly Action[]])[] = [
  ['SectionBasic', [Action.MoveToCenter, Action.MoveToFullscreen]],
  [
    'SectionHalves',
    [Action.MoveToLeftHalf, Action.MoveToRightHalf, Action.MoveToTopHalf, Action.MoveToBottomHalf]
  ],
  [
    'SectionCorners',
    [
      Action.MoveToUpperLeft,
      Action.MoveToUpperRight,
      Action.MoveToLowerLeft,
      Action.MoveToLowerRight
    ]
  ],
  ['SectionThirds', [Action.MoveToNextThird, Action.MoveToPreviousThird]],
  ['SectionDisplays', [Action.MoveToNextDisplay, Action.MoveToPreviousDisplay]],
  ['SectionSize', [Action.MakeLarger, Action.MakeSmaller]],
  ['SectionHistory', [Action.UndoLastMove, Action.RedoLastMove]],
  ['SectionArrange', [Action.ArrangeWindows]]
]

export const ALL: readonly Action[] = [
  Action.MoveToCenter,
  Action.MoveToFullscreen,
  Action.MoveToLeftHalf,
  Action.MoveToRightHalf,
  Action.MoveToTopHalf,
  Action.MoveToBottomHalf,
  Action.MoveToUpperLeft,
  Action.MoveToLowerLeft,
  Action.MoveToUpperRight,
  Action.MoveToLowerRight,
  Action.MoveToNextDisplay,
  Action.MoveToPreviousDisplay,
  Action.MoveToNextThird,
  Action.MoveToPreviousThird,
  Action.MakeLarger,
  Action.MakeSmaller,
  Action.UndoLastMove,
  Action.RedoLastMove,
  Action.ArrangeWindows,
  Action.MaximizeHeight,
  Action.MoveLeft,
  Action.MoveRight,
  Action.MoveUp,
  Action.MoveDown,
  Action.FirstTwoThirds,
  Action.LastTwoThirds
]

export function name(action: Action): string {
  return action
}

export function fromName(name: string): Action | null {
  return ALL.find((a) => a === name) ?? null
}

/** Actions that fill a fraction of the screen and so leave a gap around the window. */
export function usesGap(action: Action): boolean {
  switch (action) {
    case Action.MoveToFullscreen:
    case Action.MoveToLeftHalf:
    case Action.MoveToRightHalf:
    case Action.MoveToTopHalf:
    case Action.MoveToBottomHalf:
    case Action.MoveToUpperLeft:
    case Action.MoveToUpperRight:
    case Action.MoveToLowerLeft:
    case Action.MoveToLowerRight:
    case Action.MoveToNextThird:
    case Action.MoveToPreviousThird:
      return true
    default:
      return false
  }
}

export function movesToDisplay(action: Action): boolean {
  return action === Action.MoveToNextDisplay || action === Action.MoveToPreviousDisplay
}

/**
 * The width or height fraction to show after a repeated shortcut. The nearest fraction wins
 * because the gap trims a few points off the result.
 */
export function cycleStep(
  action: Action,
  rect: { width: number; height: number },
  workArea: { width: number; height: number }
): '2/3' | '3/4' | '1/3' | '1/4' | null {
  let share: number
  switch (action) {
    case Action.MoveToTopHalf:
    case Action.MoveToBottomHalf:
      share = rect.height / workArea.height
      break
    case Action.MoveToLeftHalf:
    case Action.MoveToRightHalf:
    case Action.MoveToUpperLeft:
    case Action.MoveToUpperRight:
    case Action.MoveToLowerLeft:
    case Action.MoveToLowerRight:
      share = rect.width / workArea.width
      break
    default:
      return null
  }
  const regular = [
    { ratio: 1 / 3, label: '1/3' },
    { ratio: 1 / 2, label: null },
    { ratio: 2 / 3, label: '2/3' }
  ] as const
  const horizontal = action === Action.MoveToLeftHalf || action === Action.MoveToRightHalf
  const steps = horizontal
    ? ([{ ratio: 1 / 4, label: '1/4' }, ...regular, { ratio: 3 / 4, label: '3/4' }] as const)
    : regular
  return steps.reduce((best, step) =>
    Math.abs(share - step.ratio) < Math.abs(share - best.ratio) ? step : best
  ).label
}
