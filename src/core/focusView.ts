// Where the canvas view goes when a row of the Simulate table is clicked (pure, so it is testable).
// Pan only when the element is not fully in view; zoom in a little only when it is small on screen and has to move
// anyway, never out, never past `maxZoom`. Returns null when the view stays as it is.
export interface View {
  x: number
  y: number
  zoom: number
}
export interface Box {
  x: number
  y: number
  width: number
  height: number
}

export interface FocusOptions {
  /** Room kept around the element on screen, px. */
  margin?: number
  /** Below this many px on screen the element counts as small. */
  small?: number
  /** A small element is brought to about this many px. */
  aim?: number
  maxZoom?: number
}

export function focusView(view: View, size: { width: number; height: number }, box: Box, o: FocusOptions = {}): View | null {
  const { margin = 40, small = 60, aim = 90, maxZoom = 1.2 } = o
  if (!(size.width > 0 && size.height > 0) || !Number.isFinite(box.x + box.y + box.width + box.height)) return null
  const left = box.x * view.zoom + view.x
  const top = box.y * view.zoom + view.y
  const inside = left >= margin && top >= margin && left + box.width * view.zoom <= size.width - margin && top + box.height * view.zoom <= size.height - margin
  if (inside) return null
  const longest = Math.max(box.width, box.height, 1)
  let zoom = view.zoom
  if (longest * zoom < small) zoom = Math.max(zoom, Math.min(maxZoom, aim / longest))
  const cx = box.x + box.width / 2
  const cy = box.y + box.height / 2
  return { x: size.width / 2 - cx * zoom, y: size.height / 2 - cy * zoom, zoom }
}
