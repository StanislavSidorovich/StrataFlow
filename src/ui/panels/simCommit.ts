// One way to run an edit from the Simulate tables and from the element window: returns why it was refused (shown on the
// field) and keeps the global error banner quiet.
import type { FlowModel } from '../../core/metamodel'
import { useEditor } from '../store'

export function commitSim(edit: (m: FlowModel) => void, coalesce: string): string | void {
  if (useEditor.getState().apply(edit, { coalesce })) return
  const message = useEditor.getState().error ?? 'Not accepted'
  useEditor.getState().showError(null)
  return message
}
