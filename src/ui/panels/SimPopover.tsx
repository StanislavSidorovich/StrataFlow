// The figures window of one element (v0.26.0): a click on a task, an event or a decision while Simulate is open shows
// its figures next to it, as Bizagi's properties window does. Same fields, same ops and same model as the tables, so a
// value typed here is in the table at once (and the other way round) and Undo takes it back.
import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useStore } from '@xyflow/react'
import { X } from 'lucide-react'
import { isDecision, UNIT_NAMES } from '../../core/analysis'
import type { FlowModel, FlowNode } from '../../core/metamodel'
import { nodeOf, setCapacity, setFires, setProbability, setSim } from '../../core/ops'
import { labelOf } from '../../core/simLabels'
import { simWarnings } from '../../core/simWarnings'
import { useEditor } from '../store'
import { NumField } from './NumField'
import { ShapeCell } from './ShapeCell'
import { commitSim } from './simCommit'
import { useSim } from './Simulate'
import './simPopover.css'

export type PopKind = 'task' | 'decision' | 'wait' | 'boundary'

/** What kind of figures window an element gets (undefined: none, e.g. a start event, a parallel gateway, a pool). */
export function popKind(m: FlowModel, id: string): PopKind | undefined {
  const n = nodeOf(m, id)
  if (!n) return undefined
  if (n.type === 'task' || n.type === 'subProcess') return 'task'
  if (n.type === 'gateway') return isDecision(n, m.flows.filter((f) => f.kind === 'sequence' && f.source === n.id).length) ? 'decision' : undefined
  if (n.type === 'event') {
    if (n.position === 'boundary') return m.flows.some((f) => f.kind === 'sequence' && f.source === n.id) ? 'boundary' : undefined
    if (n.position === 'intermediate' && !n.throwing) return 'wait'
  }
  return undefined
}

const W = 310
const GAP = 12
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(v, Math.max(lo, hi)))

export function SimPopover() {
  const open = useSim((s) => s.open)
  const id = useSim((s) => s.popFor)
  const model = useEditor((s) => s.model)
  // The element's box on screen and the canvas size, as one string so the store hook stays quiet while nothing moves.
  const box = useStore((s) => {
    const me = id ? s.nodeLookup.get(id) : undefined
    if (!me) return ''
    const [tx, ty, z] = s.transform
    const { x, y } = me.internals.positionAbsolute
    const w = me.measured.width ?? me.width ?? 0
    const h = me.measured.height ?? me.height ?? 0
    return [x * z + tx, y * z + ty, w * z, h * z, s.width, s.height].map(Math.round).join(',')
  })
  const close = () => useSim.setState({ popFor: null })
  useEffect(() => {
    if (!open || !id) return
    const key = (e: KeyboardEvent) => e.key === 'Escape' && close()
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [open, id])
  const kind = id ? popKind(model, id) : undefined
  const n = id ? nodeOf(model, id) : undefined
  if (!open || !id || !n || !kind || !box) return null
  const [bx, by, bw, , cw, ch] = box.split(',').map(Number)
  // A phone has no room beside a shape (and the panels leave the canvas a strip): the window is a sheet across the foot of the screen.
  const sheet = cw < 600
  const style = sheet
    ? { position: 'fixed' as const, left: 8, right: 8, bottom: 40, maxHeight: '60vh' }
    : (() => {
        const room = ch - 16
        let left = bx + bw + GAP
        if (left + W > cw - 8) left = bx - W - GAP
        if (left < 8) left = clamp(bx + bw / 2 - W / 2, 8, cw - W - 8)
        return { left, top: by, width: W, maxHeight: room }
      })()
  return (
    <PopBox style={style} fit={sheet ? undefined : ch} label={`Figures of ${labelOf(model, n.id)}`} kind={kind}>
      <header>
        <strong title={labelOf(model, n.id)}>{labelOf(model, n.id)}</strong>
        <button className="btn icon" onClick={close} aria-label="Close the figures window" title="Close (Esc)" data-testid="sim-pop-close">
          <X size={14} />
        </button>
      </header>
      {kind === 'task' && <TaskFields model={model} n={n} />}
      {kind === 'wait' && <WaitFields model={model} n={n} />}
      {kind === 'decision' && <DecisionFields model={model} n={n} />}
      {kind === 'boundary' && <BoundaryFields n={n} />}
    </PopBox>
  )
}

/** The window itself. Its height is only known once drawn, so after each render it is pulled up until its foot is inside the canvas. */
function PopBox({ style, fit, label, kind, children }: { style: React.CSSProperties; fit: number | undefined; label: string; kind: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el || fit === undefined || typeof style.top !== 'number') return
    el.style.top = `${clamp(style.top, 8, fit - 8 - el.offsetHeight)}px`
  })
  const box = (
    <div ref={ref} className="sim-pop" style={style} role="dialog" aria-label={label} data-testid="sim-pop" data-kind={kind}>
      {children}
    </div>
  )
  // The sheet is fixed to the screen and goes to <body>: the canvas is its own layer and would put it under the panels.
  return fit === undefined ? createPortal(box, document.body) : box
}

const unitOf = (m: FlowModel) => UNIT_NAMES[m.sim?.unit ?? 'min']

function Warnings({ model, ids }: { model: FlowModel; ids: string[] }) {
  const list = simWarnings(model).filter((w) => ids.includes(w.id))
  if (!list.length) return null
  return (
    <ul className="sim-notes sim-warnings" data-testid="sim-pop-warnings">
      {list.map((w) => (
        <li key={w.id + w.text}>{w.text}</li>
      ))}
    </ul>
  )
}

function TaskFields({ model, n }: { model: FlowModel; n: FlowNode }) {
  const unit = unitOf(model)
  const lane = model.lanes.find((l) => l.id === n.laneId)
  const pool = model.participants.find((p) => p.id === n.participantId)
  const role = lane?.name?.trim() || pool?.name?.trim()
  return (
    <>
      <div className="pop-block">
        <label className="pop-row">
          <span>Processing ({unit})</span>
          <NumField value={n.sim?.duration} placeholder="?" onCommit={(v) => commitSim((m) => setSim(m, n.id, { duration: v }), `sim:${n.id}:duration`)} testid={`pop-dur:${n.name}`} />
        </label>
        <ShapeCell node={n} which="duration" unit={unit} />
      </div>
      <div className="pop-block">
        <label className="pop-row">
          <span>Waiting ({unit})</span>
          <NumField value={n.sim?.wait} placeholder="0" onCommit={(v) => commitSim((m) => setSim(m, n.id, { wait: v }), `sim:${n.id}:wait`)} testid={`pop-wait:${n.name}`} />
        </label>
        <ShapeCell node={n} which="wait" unit={unit} />
      </div>
      <div className="pop-block">
        <div className="pop-row">
          <span>Resource</span>
          <span data-testid={`pop-res:${n.name}`}>{role || <span className="muted">no role: put the task in a lane</span>}</span>
        </div>
        {lane && (
          <label className="pop-row" title="People working at once in this role; the same for every task of the role">
            <span>Quantity</span>
            <NumField value={lane.capacity} placeholder="1" onCommit={(v) => commitSim((m) => setCapacity(m, lane.id, v), `cap:${lane.id}`)} testid={`pop-cap:${n.name}`} />
            <span className="muted">for the whole role</span>
          </label>
        )}
      </div>
      <Warnings model={model} ids={[n.id, ...(lane ? [lane.id] : [])]} />
    </>
  )
}

function WaitFields({ model, n }: { model: FlowModel; n: FlowNode }) {
  const unit = unitOf(model)
  return (
    <>
      <div className="pop-block">
        <label className="pop-row">
          <span>{n.type === 'event' && n.trigger === 'timer' ? 'Duration' : 'Waiting'} ({unit})</span>
          <NumField value={n.sim?.wait} placeholder="0" onCommit={(v) => commitSim((m) => setSim(m, n.id, { wait: v }), `sim:${n.id}:wait`)} testid={`pop-wait:${n.name}`} />
        </label>
        <ShapeCell node={n} which="wait" unit={unit} />
      </div>
      <Warnings model={model} ids={[n.id]} />
    </>
  )
}

function DecisionFields({ model, n }: { model: FlowModel; n: FlowNode }) {
  const outs = model.flows.filter((f) => f.kind === 'sequence' && f.source === n.id)
  const typed = outs.map((f) => f.probability).filter((p): p is number => p !== undefined)
  const total = Math.round(typed.reduce((x, y) => x + y, 0) * 1000) / 10
  const off = typed.length > 0 && (typed.length === outs.length ? Math.abs(total - 100) > 0.05 : total > 100.05)
  return (
    <div className="pop-block">
      {outs.map((f) => (
        <label key={f.id} className="pop-row">
          <span title={f.name || labelOf(model, f.target)}>{f.name || labelOf(model, f.target)}</span>
          <NumField
            percent
            value={f.probability === undefined ? undefined : Math.round(f.probability * 1000) / 10}
            placeholder="auto"
            onCommit={(v) => commitSim((m) => setProbability(m, f.id, v === undefined ? undefined : v / 100), `p:${f.id}`)}
            testid={`pop-p:${n.name}:${f.name || nodeOf(model, f.target)?.name}`}
          />
          <span className="muted">%</span>
        </label>
      ))}
      <p className={`sim-hint ${off ? 'sim-sub-warn' : 'muted'}`} data-testid="pop-sum">
        {off ? `The shares add up to ${total} %: they should make 100 %.` : 'Blank shares split what is left.'}
      </p>
    </div>
  )
}

function BoundaryFields({ n }: { n: FlowNode }) {
  return (
    <div className="pop-block">
      <label className="pop-row" title="Share of the activity's runs in which the event happens; blank = the path after it is not counted">
        <span>Happens in</span>
        <NumField
          percent
          value={n.sim?.fires === undefined ? undefined : Math.round(n.sim.fires * 1000) / 10}
          placeholder="0"
          onCommit={(v) => commitSim((m) => setFires(m, n.id, v === undefined ? undefined : v / 100), `fires:${n.id}`)}
          testid={`pop-fires:${n.name}`}
        />
        <span className="muted">% of runs</span>
      </label>
    </div>
  )
}
