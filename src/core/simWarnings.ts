// Figures that Bizagi's Simulation View turned into zero time or zero resource use (found 2026-11-30): a triangular
// shape whose most likely value equals its min or its max, and a role with no people, and a waiting timer without a duration. Pure function, no React.
import type { FlowModel, FlowNode, Shape } from './metamodel'
import { labelOf } from './simLabels'

export interface SimWarning {
  /** The element (a lane id for a role with no people). */
  id: string
  text: string
}

/** A triangular shape with the most likely value on its edge, or the edge-to-edge range empty. */
export function triangularEdge(shape: Shape | undefined): 'min' | 'max' | undefined {
  if (shape?.kind !== 'triangular') return undefined
  if (shape.mode <= shape.min) return 'min'
  if (shape.mode >= shape.max) return 'max'
  return undefined
}

const timed = (n: FlowNode) => n.type === 'task' || n.type === 'subProcess'

export function simWarnings(m: FlowModel): SimWarning[] {
  const out: SimWarning[] = []
  for (const n of m.nodes) {
    if (n.type !== 'task' && n.type !== 'subProcess' && n.type !== 'event') continue
    for (const [key, word] of [['durationShape', 'processing time'], ['waitShape', 'waiting time']] as const) {
      if (key === 'durationShape' && !timed(n)) continue
      const edge = triangularEdge(n.sim?.[key])
      if (edge) out.push({ id: n.id, text: `"${labelOf(m, n.id)}": the most likely value of the ${word} is equal to its ${edge}. Bizagi showed zero time for such a step: put it strictly between min and max.` })
    }
  }
  // A timer that waits: no duration means the case does not wait there at all.
  for (const n of m.nodes) {
    if (n.type !== 'event' || n.position !== 'intermediate' || n.throwing || n.trigger !== 'timer' || n.sim?.wait) continue
    out.push({ id: n.id, text: `"${labelOf(m, n.id)}": the timer has no duration, so a case does not wait there. Type how long it waits.` })
  }
  for (const l of m.lanes) {
    if (l.capacity === undefined || l.capacity >= 1) continue
    const used = m.nodes.some((n) => n.laneId === l.id && timed(n) && n.sim?.duration)
    out.push({ id: l.id, text: `"${l.name?.trim() || 'Lane'}" has ${l.capacity} people${used ? ' but has timed steps' : ''}. Bizagi showed zero use for a resource with quantity 0: the quantity must be 1 or more.` })
  }
  return out
}
