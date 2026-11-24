// The process model (SPEC §5): semantic model and layout kept apart, like BPMN's model vs DI.
// Coordinates are absolute (as in BPMN DI); a node's pool, lane and sub-process follow from where it sits.

export type TaskKind = 'task' | 'user' | 'service' | 'manual' | 'send' | 'receive' | 'script' | 'businessRule'
export type EventPosition = 'start' | 'intermediate' | 'end' | 'boundary'
export type EventTrigger =
  | 'none'
  | 'message'
  | 'timer'
  | 'error'
  | 'signal'
  | 'conditional'
  | 'escalation'
  | 'terminate'
  | 'link'
  | 'compensation'
/** Text size of an annotation beyond the default; the default is not stored. */
export type AnnotationSize = 'L' | 'XL'
export type GatewayKind = 'exclusive' | 'parallel' | 'inclusive' | 'eventBased' | 'complex'
/** Repeats of an activity: a loop (while a condition holds) or multi-instance, all at once (parallel) or one after another (sequential). */
export type LoopKind = 'standard' | 'parallel' | 'sequential'

interface NodeBase {
  id: string
  name: string
  /** Pool the node belongs to (undefined for a process without a pool). */
  participantId?: string
  laneId?: string
  /** Enclosing sub-process, when nested. */
  parentId?: string
  /** Figures for the time and cost analysis (stage 6): an activity's work, an intermediate event's wait. */
  sim?: SimFigures
  /** Value class of a task or sub-process (value-adding analysis); absent = not set. Kept in .flow.json only, never in the .bpmn. */
  value?: ValueClass
  /** A task or sub-process that models a wait (a duration, but nobody works): its time counts as waiting in the per-class figures. */
  isWait?: boolean
}

/** Value-adding analysis: value-adding, business value-adding (needed by the business, not by the customer), non-value-adding. */
export type ValueClass = 'VA' | 'BVA' | 'NVA'
export const VALUE_CLASSES: ValueClass[] = ['VA', 'BVA', 'NVA']

/**
 * Time and cost of one run of an activity, in the model's time unit (Dumas et al., quantitative analysis).
 * `duration` is processing time (someone works on it), `wait` is time before it starts (queue, hand-over,
 * waiting for the customer). `repeats` = runs per visit of a loop or multi-instance activity.
 */
export interface SimFigures {
  duration?: number
  wait?: number
  cost?: number
  repeats?: number
  /** The spread of `duration` / `wait` around their mean (the figure). Absent = constant, as before shapes existed. */
  durationShape?: Shape
  waitShape?: Shape
  /** Boundary event only: the share of the host's runs in which the event happens (0–1). Absent = never. */
  fires?: number
}

/**
 * The spread of a time around its mean (stage 6b). The figure typed in `duration` / `wait` is always the mean,
 * which the flow analysis uses; a shape only says how the real times scatter around it.
 */
export type Shape =
  | { kind: 'exp' } // mean = the figure, sd = mean
  | { kind: 'normal'; sd: number; min?: number; max?: number } // mean = the figure; cut to [min ?? 0, max ?? ∞]
  | { kind: 'uniform'; min: number; max: number } // the figure = (min + max) / 2
  | { kind: 'triangular'; min: number; mode: number; max: number } // the figure = (min + mode + max) / 3
export type ShapeKind = Shape['kind']

export type TimeUnit = 'min' | 'h' | 'd'

/** Settings of the analysis for the whole model. `arrivals` = new cases per time unit (for resource use). */
export interface SimSettings {
  unit?: TimeUnit
  arrivals?: number
  /** Time between arrivals: random (exponential, a Poisson stream; the default) or regular (constant). */
  arrivalShape?: 'exp' | 'const'
  /** Cases per run of the simulation (1–10 000, default 200), replications (1–20, default 5) and the random seed. */
  cases?: number
  runs?: number
  seed?: number
}

export type FlowNode = NodeBase &
  (
    | { type: 'task'; kind: TaskKind; loop?: LoopKind }
    | { type: 'subProcess'; collapsed: boolean; loop?: LoopKind }
    | { type: 'event'; position: EventPosition; trigger: EventTrigger; throwing: boolean; interrupting?: boolean; attachedTo?: string }
    | { type: 'gateway'; kind: GatewayKind; defaultFlow?: string }
    | { type: 'dataObject'; state?: string }
    | { type: 'dataStore' }
    | { type: 'annotation'; size?: AnnotationSize; bold?: boolean }
  )

export interface Participant {
  id: string
  name: string
  /** Undefined for a black-box pool. */
  processId?: string
}

export interface Lane {
  id: string
  name: string
  participantId?: string
  parentLaneId?: string
  /** How many people (or machines) of this role work in parallel: the resource pool of the analysis. */
  capacity?: number
  /** Cost added to every run of an activity in this lane, and cost per hour of its processing time (stage 6b). */
  useCost?: number
  hourlyCost?: number
}

export type FlowKind = 'sequence' | 'message' | 'association' | 'data'

export interface Flow {
  id: string
  kind: FlowKind
  source: string
  target: string
  name: string
  condition?: string
  /** Share of cases that take this branch of a decision (0–1), for the time analysis. */
  probability?: number
  /** The side of the source / target the flow leaves / enters by, when the user chose it (else the facing sides). */
  sourceSide?: Side
  targetSide?: Side
  /** Where the user dragged the name: its distance from the place the app would put it (follows the line when it is re-routed). Absent = the default place. */
  labelOffset?: { dx: number; dy: number }
}

export type Side = 'top' | 'right' | 'bottom' | 'left'

export interface Bounds {
  x: number
  y: number
  width: number
  height: number
}

export interface Diagram {
  shapes: Record<string, Bounds>
  edges: Record<string, { x: number; y: number }[]>
}

export interface FlowModel {
  format: 'strata-flow'
  version: 1
  name: string
  participants: Participant[]
  lanes: Lane[]
  nodes: FlowNode[]
  flows: Flow[]
  diagram: Diagram
  sim?: SimSettings
  /** Compared with an earlier version (her draft, the AS-IS): what changed is numbered on the canvas. */
  review?: Review
}

/** A note on one change: what to change and why, and what the task text says about it. */
export interface ReviewNote {
  text?: string
  quote?: string
}

/**
 * One fix of a review: the changes that make it (keys `r:<id>` an element of this model, `b:<id>` one only in the
 * base), one note and one quote. Fixes are numbered by their place in the list, so a number stays put.
 */
export interface ReviewFix extends ReviewNote {
  id: string
  keys: string[]
}

export interface Review {
  /** The model before: a classmate's draft, the AS-IS, an earlier version. Never has a review of its own. */
  base: FlowModel
  /** The overall note (`general`). Files before v0.7 kept a note per change here: they are read as fixes. */
  notes: Record<string, ReviewNote>
  /** The fixes, in the order the reviewer gave them (1, 2, 3…); changes in no fix are numbered after them. */
  fixes?: ReviewFix[]
  /** Elements of this model paired with the base by their place only, that the user says are not the same. */
  unpair?: string[]
}

export type ElementType = FlowNode['type']
export type Point = { x: number; y: number }

/** Default shape sizes, as in bpmn.io (Bizagi draws a little smaller). */
export const SIZES: Record<ElementType, { width: number; height: number }> = {
  task: { width: 100, height: 80 },
  subProcess: { width: 100, height: 80 },
  event: { width: 36, height: 36 },
  gateway: { width: 50, height: 50 },
  dataObject: { width: 36, height: 50 },
  dataStore: { width: 50, height: 50 },
  annotation: { width: 100, height: 50 },
}
/** Width of the vertical name strip on the left of a pool and of a lane. */
export const POOL_HEADER = 30
export const POOL_SIZE = { width: 800, height: 250 }
export const LANE_HEIGHT = 150

export function emptyModel(name = 'New process'): FlowModel {
  return { format: 'strata-flow', version: 1, name, participants: [], lanes: [], nodes: [], flows: [], diagram: { shapes: {}, edges: {} } }
}

/** Data and annotations are artifacts: they sit on the canvas but are not steps of the process. */
export const isArtifact = (n: FlowNode) => n.type === 'dataObject' || n.type === 'dataStore' || n.type === 'annotation'
