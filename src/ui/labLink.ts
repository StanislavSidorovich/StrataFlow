// Opening Quaera Lab in one named window, the trainer's rule (quaera `src/labLink.ts`). The link itself stays
// a plain `href` with target=_blank: it serves middle and modifier clicks, the installed app and a blocked
// popup. Flow's own page is never navigated, so the process being edited stays where it is.
import { LAB_WINDOW } from './links'
import { runsAsApp } from '../pwa/register'

type Click = Pick<MouseEvent, 'button' | 'ctrlKey' | 'metaKey' | 'shiftKey' | 'altKey' | 'preventDefault'>

/**
 * True: the click was taken over (preventDefault called), Lab's window got the address. False: let the link work.
 *
 * Not from an installed app: `window.open` by name goes from there to a browser tab, where Lab has none of
 * its saved data; an ordinary link reaches the installed Lab, whose manifest reuses its window.
 */
export function openLab(url: string, event: Click): boolean {
  if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return false
  try {
    if (runsAsApp()) return false
    const w = window.open('', LAB_WINDOW)
    if (!w) return false
    // Also for an open window: only the fragment differs, so Lab follows it without reloading.
    w.location.href = url
    try {
      w.focus()
    } catch {
      // the window stays where it was
    }
  } catch {
    return false
  }
  event.preventDefault()
  return true
}
