import { describe, expect, it } from 'vitest'
import { dialogTabTarget } from './useDialogFocus'

describe('dialogTabTarget', () => {
  it('moves between two stops inside the dialog with the browser', () => {
    expect(dialogTabTarget(0, 3, false)).toBeNull()
    expect(dialogTabTarget(1, 3, false)).toBeNull()
    expect(dialogTabTarget(2, 3, true)).toBeNull()
  })

  it('wraps from the last stop forward to the first', () => {
    expect(dialogTabTarget(2, 3, false)).toBe(0)
  })

  it('wraps from the first stop back to the last', () => {
    expect(dialogTabTarget(0, 3, true)).toBe(2)
  })

  it('starts from the first stop when focus is on the dialog itself', () => {
    expect(dialogTabTarget(-1, 3, false)).toBe(0)
    expect(dialogTabTarget(-1, 3, true)).toBe(2)
  })

  it('has nothing to move to when the dialog has no stops', () => {
    expect(dialogTabTarget(-1, 0, false)).toBe(-1)
  })
})
