// Value-adding analysis on a simulation result (BPM course: value-adding VA, business value-adding BVA, non-value-adding NVA).
// One place computes the per-class figures, so the Run panel, the Excel sheet and "Copy table" agree.
//
// Work = processing time of the tasks of the class, waiting = typed waiting + waiting for a person of those tasks, plus
// the whole duration of a task flagged "this is a wait" (nobody works there). All are per case: totals over every run
// divided by the cases that started. They are sums over all steps (person-time), not the critical path, so the work
// column is the "work" figure of the run, and work + waiting can exceed the cycle time when branches run in parallel.
import type { FlowModel, ValueClass } from './metamodel'
import type { SimResult } from './simulate'

export type ValueKey = ValueClass | 'none'
export const VALUE_KEYS: ValueKey[] = ['VA', 'BVA', 'NVA', 'none']
export const VALUE_LABEL: Record<ValueKey, string> = {
  VA: 'VA · value-adding',
  BVA: 'BVA · business value-adding',
  NVA: 'NVA · non-value-adding',
  none: 'Not set',
}

export interface ValueRow {
  key: ValueKey
  /** Steps of this class that the run reached (started at least once) and in the model. */
  tasks: number
  /** Per case, in the model's time unit. */
  work: number
  waiting: number
  /** Share of all work, and of all waiting (undefined when the total is 0: no division by 0). */
  workShare?: number
  waitShare?: number
}

export interface ValueSummary {
  rows: ValueRow[]
  /** Every class is "not set": the table says so instead of splitting. */
  noneSet: boolean
  totalWork: number
  totalWaiting: number
}

const classOf = (model: FlowModel, id: string): { key: ValueKey; isWait: boolean } => {
  const n = model.nodes.find((x) => x.id === id)
  return { key: n?.value ?? 'none', isWait: !!n?.isWait }
}

export function valueSummary(r: SimResult, model: FlowModel): ValueSummary {
  const cases = Math.max(1, r.started)
  const acc = new Map<ValueKey, { tasks: number; work: number; waiting: number }>(VALUE_KEYS.map((k) => [k, { tasks: 0, work: 0, waiting: 0 }]))
  for (const e of r.elements) {
    if (e.type === 'dataObject' || e.type === 'dataStore' || e.type === 'annotation') continue
    // Waits of events (a timer, a message) have no class: they stay under "not set".
    const { key, isWait } = e.type === 'task' || e.type === 'subProcess' ? classOf(model, e.id) : { key: 'none' as ValueKey, isWait: false }
    const a = acc.get(key)!
    if (e.started > 0 && (e.type === 'task' || e.type === 'subProcess')) a.tasks++
    if (isWait) a.waiting += e.time.total
    else a.work += e.time.total
    a.waiting += e.typedWait.total + e.resourceWait.total
  }
  const totalWork = [...acc.values()].reduce((s, a) => s + a.work, 0) / cases
  const totalWaiting = [...acc.values()].reduce((s, a) => s + a.waiting, 0) / cases
  const rows = VALUE_KEYS.map((key): ValueRow => {
    const a = acc.get(key)!
    const work = a.work / cases
    const waiting = a.waiting / cases
    return { key, tasks: a.tasks, work, waiting, workShare: totalWork > 0 ? work / totalWork : undefined, waitShare: totalWaiting > 0 ? waiting / totalWaiting : undefined }
  })
  const noneSet = !model.nodes.some((n) => n.value)
  return { rows, noneSet, totalWork, totalWaiting }
}
