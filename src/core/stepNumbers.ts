// Step numbers (v0.24.0): one number per task so a figure, a table and a report can point to the same step.
// Derived, never stored: the same model always gives the same numbers, and an edit renumbers what it changes.
// Pure functions, no React.
//
// - Tasks and sub-processes: 1, 2, 3 … in the order of the flow. They never depend on the "events and gateways"
//   switch: events are E1, E2 … and gateways G1, G2 … in sequences of their own.
// - Order: from the start events along the sequence flows. A join comes after all the branches that reach it; loops
//   (a flow back to an element already on the way) do not renumber anything. Branches that are ready at the same time
//   go by lane order (top lane first), then by x (left first), then by y; x counts in 24-unit steps so a small nudge
//   never swaps two steps. What no start event reaches comes last, in the same order.
// - A pool after another continues the count. A sub-process's own steps are numbered under its number: 4.1, 4.2,
//   and E4.1 / G4.1 for its events and gateways.
// - A boundary event takes its host's number and a letter by position: 7a, 7b.
// - Names play no part: an unnamed step and three steps called "Visit site" all get a number of their own.
import type { FlowModel, FlowNode } from './metamodel'

const SNAP = 24

/** A step that gets a number of the plain kind (tasks and sub-processes), or an E / G one (events, gateways). */
type Kind = 'step' | 'event' | 'gateway'
const kindOf = (n: FlowNode): Kind | null =>
  n.type === 'task' || n.type === 'subProcess' ? 'step' : n.type === 'event' && n.position !== 'boundary' ? 'event' : n.type === 'gateway' ? 'gateway' : null
const LETTER: Record<Kind, string> = { step: '', event: 'E', gateway: 'G' }

/** `a`, `b` … `z`, `aa`, `ab` …: the boundary events of one host. */
export function letters(i: number): string {
  let s = ''
  for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(97 + ((n - 1) % 26)) + s
  return s
}

export interface StepNumbers {
  /** Number of every task, sub-process, event and gateway by id; data, notes and flows have none. */
  numbers: Map<string, string>
  /** The elements in numbering order (steps, then nothing else is ordered across kinds). */
  order: string[]
}

/** Numbers of a model; the tables and the canvas share this one function. Cached per model object. */
const cache = new WeakMap<FlowModel, StepNumbers>()

export function stepNumbers(m: FlowModel): StepNumbers {
  const hit = cache.get(m)
  if (hit) return hit
  const result = compute(m)
  cache.set(m, result)
  return result
}

/** The number of an element, or undefined for one that has none (data, notes, flows). */
export function numberOf(m: FlowModel, id: string): string | undefined {
  return stepNumbers(m).numbers.get(id)
}

function compute(m: FlowModel): StepNumbers {
  const numbers = new Map<string, string>()
  const order: string[] = []
  const byId = new Map(m.nodes.map((n) => [n.id, n]))
  const doc = new Map(m.nodes.map((n, i) => [n.id, i]))

  // Lane rank: top to bottom by where the lane is drawn (falls back to the list order).
  const laneRank = new Map<string, number>()
  const lanesSorted = [...m.lanes].sort((a, b) => (m.diagram.shapes[a.id]?.y ?? 0) - (m.diagram.shapes[b.id]?.y ?? 0) || m.lanes.indexOf(a) - m.lanes.indexOf(b))
  lanesSorted.forEach((l, i) => laneRank.set(l.id, i))
  const pos = (n: FlowNode): [number, number, number, number] => {
    const s = m.diagram.shapes[n.id]
    return [n.laneId ? laneRank.get(n.laneId) ?? 1e6 : 1e6, s ? Math.floor(s.x / SNAP) : 0, s ? s.y : 0, doc.get(n.id) ?? 0]
  }
  const cmp = (a: FlowNode, b: FlowNode) => {
    const pa = pos(a)
    const pb = pos(b)
    for (let i = 0; i < 4; i++) if (pa[i] !== pb[i]) return pa[i] - pb[i]
    return 0
  }

  // The element a flow really leaves from: a boundary event's flows leave its host.
  const host = (id: string): string => {
    const n = byId.get(id)
    return n?.type === 'event' && n.position === 'boundary' && n.attachedTo && byId.has(n.attachedTo) ? n.attachedTo : id
  }

  // A level = the numbered elements of one pool at the top, or of one sub-process.
  const levelKey = (n: FlowNode) => (n.parentId && byId.has(n.parentId) ? `sp:${n.parentId}` : `pool:${n.participantId ?? ''}`)
  const levels = new Map<string, FlowNode[]>()
  for (const n of m.nodes) {
    if (!kindOf(n)) continue
    const k = levelKey(n)
    levels.set(k, [...(levels.get(k) ?? []), n])
  }

  const counters = new Map<string, number>() // `${prefix}|${kind}` → last used
  const next = (prefix: string, kind: Kind) => {
    const key = `${prefix}|${kind}`
    const i = (counters.get(key) ?? 0) + 1
    counters.set(key, i)
    return i
  }

  const numberLevel = (nodes: FlowNode[], prefix: string) => {
    const inLevel = new Set(nodes.map((n) => n.id))
    // Edges inside the level, boundary-event flows counted from the host.
    const outs = new Map<string, string[]>()
    for (const f of m.flows) {
      if (f.kind !== 'sequence') continue
      const s = host(f.source)
      if (s === f.target || !inLevel.has(s) || !inLevel.has(f.target)) continue
      outs.set(s, [...(outs.get(s) ?? []), f.target])
    }
    const sorted = [...nodes].sort(cmp)
    const isStart = (n: FlowNode) => n.type === 'event' && n.position === 'start'
    // DFS from the starts, then from whatever is left, to find the flows that go back (loops).
    const state = new Map<string, 1 | 2>() // 1 = on the way, 2 = done
    const back = new Set<string>()
    const reached = new Set<string>()
    const dfs = (id: string, isRoot: boolean) => {
      state.set(id, 1)
      if (isRoot) reached.add(id)
      for (const t of [...(outs.get(id) ?? [])].sort((a, b) => cmp(byId.get(a)!, byId.get(b)!))) {
        if (state.get(t) === 1) back.add(`${id}>${t}`)
        else if (!state.has(t)) {
          if (isRoot) reached.add(t)
          dfs(t, isRoot)
        }
      }
      state.set(id, 2)
    }
    for (const n of sorted.filter(isStart)) if (!state.has(n.id)) dfs(n.id, true)
    for (const n of sorted) if (!state.has(n.id)) dfs(n.id, false)
    // Kahn's algorithm without the back flows; the next one is the best-placed of those ready.
    const preds = new Map<string, number>()
    for (const n of nodes) preds.set(n.id, 0)
    for (const [s, ts] of outs) for (const t of ts) if (!back.has(`${s}>${t}`)) preds.set(t, (preds.get(t) ?? 0) + 1)
    const ready = sorted.filter((n) => preds.get(n.id) === 0)
    const rank = (n: FlowNode) => (reached.has(n.id) ? 0 : 1)
    const done: FlowNode[] = []
    while (ready.length) {
      ready.sort((a, b) => rank(a) - rank(b) || cmp(a, b))
      const n = ready.shift()!
      done.push(n)
      for (const t of outs.get(n.id) ?? []) {
        if (back.has(`${n.id}>${t}`)) continue
        const left = (preds.get(t) ?? 1) - 1
        preds.set(t, left)
        if (left === 0) ready.push(byId.get(t)!)
      }
    }
    for (const n of done) {
      const kind = kindOf(n)!
      const i = next(prefix, kind)
      numbers.set(n.id, `${LETTER[kind]}${prefix ? `${prefix}.` : ''}${i}`)
      order.push(n.id)
    }
  }

  // Top level: the pools in their order (a pool after another continues the count), then the free canvas.
  const pools = [...m.participants.map((p) => `pool:${p.id}`), 'pool:']
  for (const key of pools) {
    const nodes = levels.get(key)
    if (nodes) numberLevel(nodes, '')
  }
  // Sub-processes, outer ones first: a page's steps sit under the number of their sub-process (E and G keep the
  // letter in front: E4.1). Nested pages go deeper, 4.2.1.
  const spDepth = (id: string): number => {
    let d = 0
    for (let n = byId.get(id); n?.parentId && byId.has(n.parentId) && d < 50; n = byId.get(n.parentId)) d++
    return d
  }
  const spKeys = [...levels.keys()].filter((k) => k.startsWith('sp:')).sort((a, b) => spDepth(a.slice(3)) - spDepth(b.slice(3)))
  for (const key of spKeys) {
    const id = key.slice(3)
    const parentNumber = numbers.get(id)
    if (parentNumber === undefined) continue
    numberLevel(levels.get(key)!, parentNumber)
  }

  // Boundary events: the host's number and a letter, left to right.
  const boundaries = new Map<string, FlowNode[]>()
  for (const n of m.nodes) if (n.type === 'event' && n.position === 'boundary' && n.attachedTo && numbers.has(n.attachedTo)) boundaries.set(n.attachedTo, [...(boundaries.get(n.attachedTo) ?? []), n])
  for (const [hostId, list] of boundaries) {
    list.sort((a, b) => (m.diagram.shapes[a.id]?.x ?? 0) - (m.diagram.shapes[b.id]?.x ?? 0) || (doc.get(a.id) ?? 0) - (doc.get(b.id) ?? 0))
    list.forEach((b, i) => {
      numbers.set(b.id, `${numbers.get(hostId)}${letters(i)}`)
      order.push(b.id)
    })
  }
  return { numbers, order }
}
