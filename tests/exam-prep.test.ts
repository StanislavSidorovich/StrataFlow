import { afterEach, describe, expect, it, vi } from 'vitest'
import { openLab } from '../src/ui/labLink'
import { EXAM_PREP, LAB_WINDOW } from '../src/ui/links'

const click = (over: Partial<Record<'ctrlKey' | 'metaKey' | 'shiftKey' | 'altKey', boolean>> & { button?: number } = {}) => ({
  button: 0,
  ctrlKey: false,
  metaKey: false,
  shiftKey: false,
  altKey: false,
  preventDefault: vi.fn(),
  ...over,
})

function browser({ standalone = false, popup = true } = {}) {
  const lab = { location: { href: 'about:blank' }, focus: vi.fn() }
  const open = vi.fn(() => (popup ? lab : null))
  vi.stubGlobal('window', { open })
  vi.stubGlobal('matchMedia', () => ({ matches: standalone }))
  vi.stubGlobal('navigator', {})
  return { lab, open }
}

afterEach(() => vi.unstubAllGlobals())

describe('Exam prep', () => {
  it('points at the BPM course in Quaera Lab', () => {
    expect(EXAM_PREP.map((x) => x.url)).toEqual(['https://lab.quaera.app/#course=bpm&theory=1', 'https://lab.quaera.app/#mock=bpm'])
  })

  it('sends a plain click to the one Lab window', () => {
    const { lab, open } = browser()
    const e = click()
    expect(openLab(EXAM_PREP[1].url, e)).toBe(true)
    expect(open).toHaveBeenCalledWith('', LAB_WINDOW)
    expect(lab.location.href).toBe(EXAM_PREP[1].url)
    expect(lab.focus).toHaveBeenCalled()
    expect(e.preventDefault).toHaveBeenCalled()
  })

  it.each([{ button: 1 }, { ctrlKey: true }, { metaKey: true }, { shiftKey: true }, { altKey: true }])('leaves %o to the browser', (over) => {
    const { open } = browser()
    const e = click(over)
    expect(openLab(EXAM_PREP[0].url, e)).toBe(false)
    expect(open).not.toHaveBeenCalled()
    expect(e.preventDefault).not.toHaveBeenCalled()
  })

  it.each([{ standalone: true }, { popup: false }])('leaves the ordinary link when %o', (setup) => {
    browser(setup)
    const e = click()
    expect(openLab(EXAM_PREP[0].url, e)).toBe(false)
    expect(e.preventDefault).not.toHaveBeenCalled()
  })
})
