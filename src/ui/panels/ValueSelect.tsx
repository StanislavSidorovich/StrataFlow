// The value class dropdown (VA / BVA / NVA / not set) of a task or sub-process: in the Simulate table and in Properties.
// A native select: Tab reaches it, the arrow keys or the first letter pick a class, and Tab moves on to the next row.
import { VALUE_CLASSES, type FlowNode, type ValueClass } from '../../core/metamodel'
import { setValueClass } from '../../core/ops'
import { useEditor } from '../store'

export const VALUE_TITLE: Record<ValueClass, string> = {
  VA: 'Value-adding: the customer would pay for it',
  BVA: 'Business value-adding: the business needs it (a rule, a control, a report), the customer does not ask for it',
  NVA: 'Non-value-adding: waste (rework, hand-over, waiting, checking twice)',
}

/** Only a task or a sub-process has a class; anything else shows nothing. */
export const hasValueClass = (n: FlowNode | undefined): n is Extract<FlowNode, { type: 'task' | 'subProcess' }> => n?.type === 'task' || n?.type === 'subProcess'

export function ValueSelect({ node, testid }: { node: FlowNode; testid?: string }) {
  const apply = useEditor((s) => s.apply)
  if (!hasValueClass(node)) return null
  return (
    <select
      className="value-select"
      value={node.value ?? ''}
      aria-label={`Value class of ${node.name || node.type}`}
      title={node.value ? VALUE_TITLE[node.value] : 'Value class: VA, BVA or NVA. Not set counts as its own group.'}
      onChange={(e) => apply((m) => setValueClass(m, node.id, e.target.value === '' ? undefined : (e.target.value as ValueClass)), { coalesce: `value:${node.id}` })}
      data-testid={testid ?? `value:${node.name}`}
    >
      <option value="">—</option>
      {VALUE_CLASSES.map((v) => (
        <option key={v} value={v} title={VALUE_TITLE[v]}>
          {v}
        </option>
      ))}
    </select>
  )
}
