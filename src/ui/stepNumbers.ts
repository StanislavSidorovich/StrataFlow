// "Show step numbers" (Aa menu): a view setting, off by default, kept in this browser like the other look settings.
// 'tasks' = a number on every task and sub-process; 'all' = also E / G numbers on events and gateways and the letter
// of a boundary event. The picture export copies the canvas, so it carries the numbers exactly when they are shown.
import { create } from 'zustand'

export type StepNumberMode = 'off' | 'tasks' | 'all'
export const STEP_NUMBERS_KEY = 'strataflow.stepNumbers'

export function parseStepNumberMode(v: string | null): StepNumberMode {
  return v === 'tasks' || v === 'all' ? v : 'off'
}

function read(): StepNumberMode {
  try {
    return parseStepNumberMode(localStorage.getItem(STEP_NUMBERS_KEY))
  } catch {
    return 'off'
  }
}

export const useStepNumbers = create<{ mode: StepNumberMode }>()(() => ({ mode: read() }))

export function setStepNumberMode(mode: StepNumberMode): void {
  useStepNumbers.setState({ mode })
  try {
    if (mode === 'off') localStorage.removeItem(STEP_NUMBERS_KEY)
    else localStorage.setItem(STEP_NUMBERS_KEY, mode)
  } catch {
    /* private mode: the choice is kept for this visit only */
  }
}
