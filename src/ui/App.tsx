// The editor. Top bar: File menu and the main actions on the left, the process name in the middle, Update /
// Help / Appearance (Aa) on the right. Below: the canvas (with the Check panel under it) and Properties or Help.
// Status bar: where the work is kept, what the check says, what is shown.
import { useEffect, useRef, useState } from 'react'
import { ReactFlowProvider } from '@xyflow/react'
import { AppearanceButton } from './Appearance'
import {
  BookOpen,
  CircleAlert,
  CircleCheck,
  CircleHelp,
  ClipboardCheck,
  Download,
  FileDown,
  Image as ImageIcon,
  MoreHorizontal,
  FileText,
  FilePlus2,
  FolderOpen,
  GitCompareArrows,
  GraduationCap,
  Info,
  LayoutDashboard,
  MessageSquare,
  MousePointer2,
  PanelRight,
  Presentation,
  Play,
  RefreshCw,
  Smartphone,
  Sparkles,
  Timer,
  Share2,
  Link2,
  Save,
  TriangleAlert,
  Undo2,
  X,
} from 'lucide-react'
import { summarize } from '../core/lint'
import { isArtifact } from '../core/metamodel'
import { closeTab, newProcess, openProcess, reopenClosed, useDocs } from './docs'
import { Tabs } from './Tabs'
import { deleteElements, moveElements, nodeOf } from '../core/ops'
import { parseModel } from '../core/serialize'
import { applyUpdate, checkForUpdates, DEPLOY_DELAY_NOTE, installApp, updateCheckMessage, useUpdateReady } from '../pwa/register'
import { Canvas } from './canvas/Canvas'
import { TOOLS } from './canvas/Palette'
import { copySelection, cutSelection, duplicateSelection, groupSelection, layoutNow, pasteClipboard, renameElement, ungroupSelection } from './actions'
import { exportImage, type ExportPreset } from './exportImage'
import { exportBizagiProject, exportBizagiSheet, exportBizagiSimulation, exportBpmn, openFiles, saveModel, saveModelAs } from './files'
import { openLab } from './labLink'
import { EXAM_PREP, FEEDBACK_URL } from './links'
import { Menu, type MenuItem } from './Menu'
import { presentExample } from './story/present'
import { shareFromHash } from '../core/shareLink'
import { shareNow } from './share'
import { StoryView } from './story/StoryView'
import { useStory } from './story/storyStore'
import { CheckPanel, issueSummary, useIssues } from './panels/Check'
import { ChangesButton, ChangesPanel } from './panels/Changes'
import { compareWith, compareWithFiles, otherTabs, reviewThisModel, useReviewUi } from './review'
import { HelpPanel } from './panels/Help'
import { Properties } from './panels/Properties'
import { SimulatePanel, useSim } from './panels/Simulate'
import { hadStoredModel, useEditor } from './store'
import { startTour, Tour } from './trainer/Tour'
import { TrainerPane, TrainerVeil } from './trainer/TrainerPane'
import { useTrainer } from './trainer/trainerStore'
import { PaneResizer, SideResizer, showSide, useLayout } from './viewport'
import { openWelcome, WelcomeCard, welcomeAtStart } from './Welcome'
import { cameFromExampleLink, openKaiyo } from './exampleLink'
import example from '../data/examples/library-loan.flow.json?raw'
import expenseAsIs from '../../cases/expense-claim-as-is.flow.json?raw'
import expenseToBe from '../../cases/expense-claim-to-be.flow.json?raw'

// First visit: the example, so the canvas is not empty; later visits: what was there before.
if (!hadStoredModel && !useEditor.getState().backup) useEditor.setState({ model: parseModel(example) })

const typing = (t: EventTarget | null) => t instanceof HTMLElement && (t.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName))

const save = async (as: boolean) => {
  try {
    const note = await (as ? saveModelAs() : saveModel())
    if (note) useEditor.getState().say(note)
  } catch (e) {
    useEditor.getState().showError(`Not saved: ${(e as Error).message}`)
  }
}

const exportNow = async (reusable: boolean | 'sheet' | 'sim' = false) => {
  try {
    const done = await (reusable === 'sheet' ? exportBizagiSheet() : reusable === 'sim' ? exportBizagiSimulation() : reusable ? exportBizagiProject() : exportBpmn())
    if (!done) return
    const { say } = useEditor.getState()
    say(done.problems ? `${done.note} ${done.problems} ${done.problems === 1 ? 'problem' : 'problems'}: Bizagi may reject the file.` : done.note)
    if (done.problems) useEditor.setState({ goCheck: true })
  } catch (e) {
    useEditor.getState().showError(`Not exported: ${(e as Error).message}`)
  }
}

const exportPicture = async (format: 'png' | 'svg', preset: ExportPreset = 'plain') => {
  try {
    // The file shows 0 KB until the picture is drawn, which takes a minute or two for a wide diagram.
    if (format === 'png') useEditor.getState().say('Drawing the picture: a wide diagram can take a minute or two. The file stays empty until it is done.')
    const name = await exportImage(format, preset)
    useEditor.getState().say(name ? `Exported ${name}: the whole diagram as an image, ready for slides and reports.` : 'Export cancelled.')
  } catch (e) {
    useEditor.getState().showError(`Not exported: ${(e as Error).message}`)
  }
}

const THEME_KEY = 'strataflow.theme'

/** The theme chosen last time, else the system's. */
function initialDark(): boolean {
  try {
    const t = localStorage.getItem(THEME_KEY)
    if (t === 'light' || t === 'dark') return t === 'dark'
  } catch {
    /* no storage */
  }
  return matchMedia('(prefers-color-scheme: dark)').matches
}

export function App() {
  const doc = useEditor((s) => s.doc)
  const name = useEditor((s) => s.model.name)
  const active = useDocs((s) => s.active)
  const tabCount = useDocs((s) => s.tabs.length)
  const closedCount = useDocs((s) => s.closed.length)
  const hasContent = useEditor((s) => s.model.nodes.length + s.model.participants.length > 0)
  const storyOn = useStory((s) => s.story !== null)
  const error = useEditor((s) => s.error)
  const message = useEditor((s) => s.message)
  const goCheck = useEditor((s) => s.goCheck)
  const help = useEditor((s) => s.help)
  const checkOpen = useEditor((s) => s.checkOpen)
  const simOpen = useSim((s) => s.open)
  const updateReady = useUpdateReady()
  const trainerOpen = useTrainer((s) => s.open)
  const inTask = useTrainer((s) => s.session !== null)
  const side = useLayout((s) => s.side)
  const sideW = useLayout((s) => s.sideW)
  const narrow = useLayout((s) => s.narrow)
  const phone = useLayout((s) => s.phone)
  const trainerW = useLayout((s) => s.trainerW)
  const [dark, setDark] = useState(initialDark)
  const input = useRef<HTMLInputElement>(null)
  const compareInput = useRef<HTMLInputElement>(null)
  const changesOpen = useReviewUi((s) => s.open)
  const reviewed = useEditor((s) => !!s.model.review)
  useDocs((s) => s.parked) // the "Compare with" entries list the other tabs

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark)
    try {
      localStorage.setItem(THEME_KEY, dark ? 'dark' : 'light')
    } catch {
      /* private mode: the theme follows the system next time */
    }
  }, [dark])
  useEffect(() => {
    if (!message) return
    const t = setTimeout(() => useEditor.getState().say(null), 8000)
    return () => clearTimeout(t)
  }, [message])

  useEffect(() => {
    // On a phone the notice comes instead; the tour is one of the welcome card's choices.
    if (!useLayout.getState().phone && !shareFromHash(location.hash) && !useStory.getState().story && !cameFromExampleLink()) welcomeAtStart()
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const s = useEditor.getState()
      const mod = e.ctrlKey || e.metaKey
      // Shortcuts follow the physical key when the layout is not Latin (Russian: Ctrl+Ы is Ctrl+S).
      const lower = e.key.toLowerCase()
      const key = /^[a-z]$/.test(lower) || !/^Key[A-Z]$/.test(e.code) ? lower : e.code.slice(3).toLowerCase()
      if (mod && key === 's') {
        e.preventDefault()
        void save(e.shiftKey)
        return
      }
      if (mod && key === 'o') {
        e.preventDefault()
        input.current?.click()
        return
      }
      // In a text field the browser's own undo and keys apply.
      if (typing(e.target)) return
      if (mod && key === 'z') {
        e.preventDefault()
        if (e.shiftKey) s.redo()
        else s.undo()
      } else if (mod && key === 'g') {
        e.preventDefault()
        if (e.shiftKey) ungroupSelection()
        else groupSelection()
      } else if (mod && key === 'y') {
        e.preventDefault()
        s.redo()
      } else if (mod && (key === 'c' || key === 'x') && !e.shiftKey && !e.altKey) {
        // Text selected on the page (a help card, a lesson) is copied by the browser as usual.
        if (!window.getSelection()?.isCollapsed) return
        if ((key === 'c' ? copySelection() : cutSelection())) e.preventDefault()
      } else if (mod && key === 'v' && !e.shiftKey && !e.altKey) {
        if (pasteClipboard()) e.preventDefault()
      } else if (mod && key === 'd' && !e.shiftKey && !e.altKey) {
        // No bookmark dialog over the canvas, also when nothing can be duplicated.
        e.preventDefault()
        duplicateSelection()
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && s.selection.length) {
        e.preventDefault()
        s.apply((m) => deleteElements(m, s.selection))
      } else if (e.key === 'Escape') {
        if (useLayout.getState().narrow) useLayout.getState().setSide(false)
        s.setTool({ id: 'select' })
        s.select([])
      } else if (e.key === 'F2' && s.selection.length === 1) {
        e.preventDefault()
        renameElement(s.selection[0])
      } else if (e.key === 'F1' || (e.key === '?' && !mod)) {
        e.preventDefault()
        s.openHelp(s.help ? null : 'index')
      } else if (!mod && !e.altKey) {
        const t = TOOLS.find((x) => x.key.toLowerCase() === key)
        if (t) s.setTool(t.tool)
      }
    }
    // Arrow keys nudge the selected shapes. React Flow would move them on its own, but only on screen: the
    // model never heard of it and the next click put them back. Here the move is an edit (one undo step).
    const onArrow = (e: KeyboardEvent) => {
      const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]
      if (!d || e.ctrlKey || e.metaKey || e.altKey || typing(e.target) || useEditor.getState().editing || useEditor.getState().menu) return
      if (e.target instanceof Element && e.target.closest('[role=menu], [role=dialog], [role=radiogroup], [role=tablist], .look-panel')) return
      const s = useEditor.getState()
      const step = e.shiftKey ? 20 : 5
      const to: Record<string, { x: number; y: number }> = {}
      for (const id of s.selection) {
        const b = s.model.diagram.shapes[id]
        if (b && !s.model.lanes.some((l) => l.id === id)) to[id] = { x: b.x + d[0] * step, y: b.y + d[1] * step }
      }
      if (!Object.keys(to).length) return
      e.preventDefault()
      e.stopPropagation()
      s.apply((m) => moveElements(m, to))
    }
    window.addEventListener('keydown', onArrow, true)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onArrow, true)
      window.removeEventListener('keydown', onKey)
    }
  }, [])

  return (
    <div className={`app${phone ? ' is-phone' : ''}`} style={{ '--trainer-w': `${trainerW}px`, ...(sideW ? { '--side-w': `${sideW}px` } : {}) } as React.CSSProperties}>
      <header className="topbar">
        <div className="topbar-left">
          <div className="brand">
            <quaera-switcher app="flow" />
            <span className="stage-pill">preview</span>
          </div>
          <Menu
            label="File"
            testid="file-menu"
            items={[
              { label: 'New', icon: <FilePlus2 size={15} />, title: 'Start an empty process in a new tab (the open ones stay)', testid: 'new', onPick: () => void newProcess() },
              { label: 'Open…', icon: <FolderOpen size={15} />, keys: 'Ctrl+O', title: 'Open a .flow.json file, or a .bpmn file (for example one exported from Bizagi Modeler); for a Bizagi project with reusable sub-processes pick all its .bpmn files, or a .zip of them', testid: 'open', onPick: () => input.current?.click() },
              ...(closedCount > 0
                ? [{ label: 'Reopen closed process', icon: <Undo2 size={15} />, title: 'Brings back the process you closed last, in a new tab', testid: 'reopen', onPick: () => void reopenClosed() }]
                : []),
              'sep',
              { label: 'Save', icon: <Save size={15} />, keys: 'Ctrl+S', title: 'Save as a .flow.json file', testid: 'save', onPick: () => void save(false) },
              { label: 'Save as…', keys: 'Ctrl+Shift+S', title: 'Choose where to save', testid: 'save-as', onPick: () => void save(true) },
              { label: 'Export BPMN', icon: <FileDown size={15} />, title: 'Export as BPMN 2.0 XML (.bpmn) for Bizagi Modeler, bpmn.io and other BPMN tools', testid: 'export-bpmn', onPick: () => void exportNow() },
              { label: 'Export for Bizagi, reusable sub-processes', icon: <FileDown size={15} />, title: 'A .zip of BPMN files as the course practice draws them: each sub-process a call activity, its page in a file of its own with the pool and only the lane of the sub-process', testid: 'export-bizagi-project', onPick: () => void exportNow(true) },
              { label: 'Export for Bizagi simulation', icon: <FileDown size={15} />, title: 'A .bpmn for the Simulation View of Bizagi: a timer or message wait becomes an activity and an event-based gateway an exclusive one, because Bizagi stops the simulation at those. The drawing here does not change', testid: 'export-bizagi-sim', onPick: () => void exportNow('sim') },
              { label: 'Export numbers for Bizagi', icon: <FileDown size={15} />, title: 'An Excel sheet of the Simulate figures in the units of Bizagi (minutes, Most likely / Min / Max, arrival interval) to type into its Simulation View: Bizagi does not read them from the .bpmn', testid: 'export-bizagi-sheet', onPick: () => void exportNow('sheet') },
              { label: 'Export PNG', icon: <ImageIcon size={15} />, title: 'The whole diagram as a PNG picture, for slides and reports', testid: 'export-png', onPick: () => void exportPicture('png') },
              { label: 'Export SVG', icon: <ImageIcon size={15} />, title: 'The whole diagram as an SVG picture (sharp at any size)', testid: 'export-svg', onPick: () => void exportPicture('svg') },
              { label: 'Export PNG for slides', icon: <ImageIcon size={15} />, title: 'The same picture with larger text, thicker lines and coloured shapes, so it stays readable when scaled down in a slide or a post. The editor does not change', testid: 'export-png-slides', onPick: () => void exportPicture('png', 'slides') },
              { label: 'Export SVG for slides', icon: <ImageIcon size={15} />, title: 'The slides version as SVG', testid: 'export-svg-slides', onPick: () => void exportPicture('svg', 'slides') },
              { label: 'Share as file…', icon: <Share2 size={15} />, title: 'One .flow.html file to send: opening it lands in Quaera Flow with this process (or the story on the screen) loaded. Nothing is uploaded', testid: 'share-file', onPick: () => void shareNow(false) },
              { label: 'Copy share link', icon: <Link2 size={15} />, title: 'The same as a link in the clipboard (long; a file is tidier in a chat)', testid: 'share-link', onPick: () => void shareNow(true) },
              'sep',
              { label: 'Review this model…', icon: <GitCompareArrows size={15} />, title: 'Correct a copy of this model (a classmate’s draft): each change is numbered on the diagram, with a note', testid: 'review-copy', onPick: reviewThisModel },
              { label: 'Compare with a file…', icon: <GitCompareArrows size={15} />, title: 'Show what changed since another version: the file you pick (.flow.json or a Bizagi .bpmn) is the “before”, this process the “after”', testid: 'compare-file', onPick: () => compareInput.current?.click() },
              ...otherTabs()
                .slice(0, 4)
                .map((t) => ({ label: `Compare with “${t.name.length > 28 ? `${t.name.slice(0, 26)}…` : t.name}”`, title: `What changed since the process in the tab “${t.name}” (the “before”)`, testid: `compare-tab:${t.name}`, onPick: () => compareWith(t.model, `“${t.name}”`) })),
              ...(reviewed ? [{ label: 'Changes panel', title: 'The numbered changes with their notes', testid: 'changes-open', onPick: () => useReviewUi.setState({ open: true }) }] : []),
              'sep',
              {
                label: 'Open the example',
                icon: <BookOpen size={15} />,
                title: 'A library lends a book (opens in a new tab)',
                testid: 'example',
                onPick: () => {
                  openProcess(parseModel(example))
                  useEditor.getState().say('Opened the example: a library lends a book. Your other processes stay in their tabs.')
                },
              },
              {
                label: 'Example: story, online shop',
                icon: <Presentation size={15} />,
                title: 'The online shop process told in 19 beats, ending with a sub-process (Present = full screen)',
                testid: 'example-story',
                onPick: presentExample,
              },
              {
                label: 'Example: Kaiyo Trading order',
                icon: <BookOpen size={15} />,
                title: 'A distributor order with the main BPMN elements, and where a row of the data is born (opens in a new tab)',
                testid: 'example-kaiyo',
                onPick: openKaiyo,
              },
              {
                label: 'Example: expense claim AS-IS',
                icon: <Timer size={15} />,
                title: 'A paper expense claim with its times and costs: open Simulate to see the cycle time',
                testid: 'example-as-is',
                onPick: () => {
                  openProcess(parseModel(expenseAsIs))
                  useSim.setState({ open: true, tab: 'figures', play: null })
                  useEditor.getState().say('Opened the AS-IS expense claim. Keep as AS-IS, then open the TO-BE (or change this one) to compare. Your other processes stay in their tabs.')
                },
              },
              {
                label: 'Example: expense claim TO-BE',
                icon: <Timer size={15} />,
                title: 'The redesigned expense claim: an app, triage, parallel checks, weekly payments',
                testid: 'example-to-be',
                onPick: () => {
                  openProcess(parseModel(expenseToBe))
                  useSim.setState({ open: true, tab: 'figures', play: null })
                  useEditor.getState().say('Opened the TO-BE expense claim. With AS-IS kept, each figure shows the change. Your other processes stay in their tabs.')
                },
              },
            ]}
          />
          <input
            ref={input}
            type="file"
            accept=".json,.bpmn,.xml,.zip"
            multiple
            hidden
            data-testid="open-input"
            onChange={async (e) => {
              await openFiles([...(e.target.files ?? [])])
              e.target.value = ''
            }}
          />
          <input
            ref={compareInput}
            type="file"
            accept=".json,.bpmn,.xml,.zip"
            multiple
            hidden
            data-testid="compare-input"
            onChange={async (e) => {
              await compareWithFiles([...(e.target.files ?? [])])
              e.target.value = ''
            }}
          />
          <button className="btn" onClick={() => void layoutNow()} title="Auto layout: steps left to right, each in its own lane (Undo puts everything back)" data-testid="auto-layout">
            <LayoutDashboard size={15} /> <span className="btn-label">Auto layout</span>
          </button>
          <CheckButton />
          <ChangesButton />
          <button
            className={`btn${simOpen ? ' is-open' : ''}`}
            onClick={() => useSim.getState().setOpen(!simOpen)}
            title="Simulate: play a case step by step; times, costs and how busy each lane is (AS-IS vs TO-BE)"
            data-testid="simulate"
          >
            <Timer size={15} /> <span className="btn-label">Simulate</span>
          </button>
          <button
            className={`btn${trainerOpen ? ' is-open' : ''}`}
            onClick={() => useTrainer.getState().setOpen(!trainerOpen)}
            title="Trainer: cases from easy to hard (worked example, tag the text, complete, build yourself) and lessons"
            data-testid="trainer"
          >
            <GraduationCap size={15} /> <span className="btn-label">Trainer</span>{inTask && <span className="count is-task">task</span>}
          </button>
        </div>
        <div className="topbar-doc">
          <button className="topbar-file" title="The process: click to see and rename it" onClick={() => {
              useEditor.setState({ selection: [], help: null })
              showSide()
            }}
            data-testid="doc-name"
          >
            {name || 'Untitled process'}
          </button>
          {(hasContent || tabCount > 1) && !inTask && (
            <button
              type="button"
              className="icon-btn"
              onClick={() => closeTab(active)}
              title={`Close “${name || 'Untitled process'}” (File → Reopen closed process brings it back)`}
              aria-label="Close process"
              data-testid="close-model"
            >
              <X size={14} aria-hidden />
            </button>
          )}
        </div>
        <div className="topbar-right">
          {updateReady && (
            <button className="btn accent" onClick={applyUpdate} title="A new version of Quaera Flow is ready: reload to use it (your process is kept)" data-testid="update">
              <RefreshCw size={15} /> Update
            </button>
          )}
          <div className="topbar-more">
            <Menu
              label=""
              icon={<MoreHorizontal size={15} />}
              testid="more-menu"
              items={[
                { label: 'Auto layout', icon: <LayoutDashboard size={15} />, title: 'Steps left to right, each in its own lane (Undo puts everything back)', testid: 'more-layout', onPick: () => void layoutNow() },
                { label: 'Check', icon: <CircleCheck size={15} />, title: 'Open or close the Check panel', testid: 'more-check', onPick: () => useEditor.getState().setCheckOpen(!checkOpen) },
                { label: 'Simulate', icon: <Timer size={15} />, title: 'Play a case; times, costs and lane load', testid: 'more-simulate', onPick: () => useSim.getState().setOpen(!simOpen) },
                { label: 'Trainer', icon: <GraduationCap size={15} />, title: 'Cases from easy to hard, and lessons', testid: 'more-trainer', onPick: () => useTrainer.getState().setOpen(!trainerOpen) },
              ]}
            />
          </div>
          <div className="topbar-exam">
            <Menu
              label={
                <>
                  Exam<span className="exam-long"> prep</span>
                </>
              }
              icon={<ClipboardCheck size={15} />}
              testid="exam-menu"
              items={examItems('exam')}
            />
          </div>
          <Menu
            label="Help"
            icon={<CircleHelp size={15} />}
            testid="help-menu"
            items={[
              { label: 'Help cards', icon: <BookOpen size={15} />, keys: 'F1', title: 'BPMN ideas one by one: elements, rules, typical mistakes', testid: 'help-cards', onPick: () => useEditor.getState().openHelp('index') },
              { label: 'Welcome', icon: <Sparkles size={15} />, title: 'Where to start: lessons, a process built step by step, cases, a Bizagi file', testid: 'welcome-menu', onPick: openWelcome },
              { label: 'Tour', icon: <Play size={15} />, title: 'Six stops: drawing, files, check, trainer, help', testid: 'tour-menu', onPick: startTour },
              { label: 'How to draw', icon: <MousePointer2 size={15} />, title: 'Shortcuts and gestures (in Properties when nothing is selected)', onPick: () => {
                  useEditor.setState({ selection: [], help: null })
                  showSide()
                },
              },
              'sep',
              ...examItems('help'),
              'sep',
              ...(FEEDBACK_URL
                ? [{ label: 'Send feedback…', icon: <MessageSquare size={15} />, title: 'Stuck or found a mistake? A short form, no account needed', testid: 'feedback', onPick: () => window.open(FEEDBACK_URL, '_blank', 'noopener') }]
                : []),
              'sep',
              {
                label: 'Check for updates',
                icon: <RefreshCw size={15} />,
                title: DEPLOY_DELAY_NOTE,
                testid: 'check-updates',
                onPick: async () => {
                  useEditor.getState().say('Checking for updates…')
                  useEditor.getState().say(updateCheckMessage(await checkForUpdates(), __APP_VERSION__))
                },
              },
              {
                label: 'Install as app',
                icon: <Download size={15} />,
                title: 'Its own window; works without Wi-Fi',
                onPick: async () => {
                  const note = await installApp()
                  if (note) useEditor.getState().say(note)
                },
              },
              {
                label: 'Third-party licences',
                icon: <FileText size={15} />,
                title: 'The open-source packages Quaera Flow uses, with their licence texts',
                testid: 'licences',
                onPick: () => window.open('./third-party-licenses.txt', '_blank', 'noopener'),
              },
              {
                label: `About · v${__APP_VERSION__}`,
                icon: <Info size={15} />,
                onPick: () =>
                  useEditor
                    .getState()
                    .say(`Quaera Flow ${__APP_VERSION__}: learn BPMN process modeling, part of Quaera (quaera.app). Unofficial student project. Code Apache-2.0, learning content CC BY-NC-SA 4.0; open-source packages: Help → Third-party licences. BPMN is an OMG standard; Bizagi is a trademark of its owner, Quaera Flow is not affiliated with it.`),
              },
            ]}
          />
          <button
            className={`btn icon${side ? ' is-open' : ''}`}
            onClick={() => useLayout.getState().setSide(!side)}
            title={side ? 'Hide Properties and help' : 'Show Properties and help'}
            aria-label="Properties and help"
            data-testid="side-toggle"
          >
            <PanelRight size={15} />
          </button>
          <AppearanceButton dark={dark} onToggleTheme={() => setDark((d) => !d)} />
        </div>
      </header>
      <Tabs />
      {(error || message) && (
        <div className={`notice${error ? ' is-error' : ''}`} role="status" data-testid="notice">
          {error && <TriangleAlert size={14} />}
          <span>{error || message}</span>
          {!error && goCheck && (
            <button className="link" data-testid="notice-check" onClick={() => useEditor.setState({ checkOpen: true, message: null, goCheck: false })}>
              Open Check
            </button>
          )}
          <button className="notice-close" aria-label="Close" onClick={() => useEditor.setState({ error: null, message: null })}>
            <X size={14} />
          </button>
        </div>
      )}
      <main className="main">
        {storyOn && <StoryView />}
        {!storyOn && trainerOpen && (
          <>
            <TrainerPane />
            {!phone && <PaneResizer />}
          </>
        )}
        {!storyOn && <ReactFlowProvider key={doc}>
          <div className="workspace">
            <Canvas />
            <TrainerVeil />
            {checkOpen && <CheckPanel />}
            {changesOpen && reviewed && <ChangesPanel />}
            {simOpen && <SimulatePanel />}
          </div>
        </ReactFlowProvider>}
        {!storyOn && side && (
          <div className={`side-wrap${narrow ? ' is-over' : ''}`}>
            {!narrow && <SideResizer />}
            {narrow && !help && (
              <button className="side-close" aria-label="Close" title="Close (Esc)" onClick={() => useLayout.getState().setSide(false)} data-testid="side-close">
                <X size={15} />
              </button>
            )}
            {help ? <HelpPanel id={help} /> : <Properties />}
          </div>
        )}
      </main>
      <StatusBar />
      <Tour />
      <PhoneNotice />
      <WelcomeCard onOpenFile={() => input.current?.click()} />
    </div>
  )
}

/** The BPM course in Quaera Lab, for the Exam prep menu and Help. */
function examItems(where: 'exam' | 'help'): MenuItem[] {
  return EXAM_PREP.map((x) => ({
    label: x.label,
    icon: x.id === 'theory' ? <BookOpen size={15} /> : <ClipboardCheck size={15} />,
    title: 'Exam prep: opens in Quaera Lab, your process stays here',
    testid: `${where}-${x.id}`,
    href: x.url,
    onClick: (e) => void openLab(x.url, e),
  }))
}

/** On a phone: the app is made for a bigger screen; what works here is reading. Asked once per browser. */
function PhoneNotice() {
  const phone = useLayout((s) => s.phone)
  const ok = useLayout((s) => s.phoneOk)
  if (!phone || ok) return null
  const go = (then?: () => void) => {
    useLayout.getState().continueOnPhone()
    then?.()
  }
  return (
    <div className="phone-notice" role="dialog" aria-modal="true" aria-labelledby="phone-notice-title" data-testid="phone-notice">
      <div className="phone-card">
        <Smartphone size={28} className="phone-icon" />
        <h2 id="phone-notice-title">Best on a laptop or a tablet</h2>
        <p>Drawing a process needs room: pools, lanes and the tools beside them do not fit on a phone screen.</p>
        <p>On a phone you can read the help cards and the lessons.</p>
        <div className="phone-actions">
          <button className="btn accent" onClick={() => go(() => useEditor.getState().openHelp('index'))} data-testid="phone-help">
            <BookOpen size={15} /> Help cards
          </button>
          <button className="btn" onClick={() => go(() => useTrainer.getState().setOpen(true))} data-testid="phone-lessons">
            <GraduationCap size={15} /> Lessons
          </button>
          <button className="btn" onClick={() => go()} data-testid="phone-continue">
            Continue anyway
          </button>
        </div>
      </div>
    </div>
  )
}

/** Opens and closes the Check panel; the badge counts errors and warnings. */
function CheckButton() {
  const open = useEditor((s) => s.checkOpen)
  const c = summarize(useIssues())
  const worst = c.error ? 'error' : c.warning ? 'warning' : null
  return (
    <button
      className={`btn${open ? ' is-open' : ''}`}
      onClick={() => useEditor.getState().setCheckOpen(!open)}
      title="Check the model: every step reachable, splits closed by matching joins, names (course rules P01–P22)"
      data-testid="check"
    >
      {worst ? <TriangleAlert size={15} className={`is-${worst}`} /> : <CircleCheck size={15} className="is-ok" />} <span className="btn-label">Check</span>
      {worst && <span className={`count is-${worst}`}>{c.error + c.warning}</span>}
    </button>
  )
}

/** Left: where the work is kept. Centre: what the check says. Right: what is shown, and the version. */
function StatusBar() {
  const savedAt = useEditor((s) => s.savedAt)
  const backup = useEditor((s) => s.backup !== null)
  const model = useEditor((s) => s.model)
  const page = useEditor((s) => s.page)
  const selection = useEditor((s) => s.selection)
  const issues = useIssues()
  const c = summarize(issues)
  const where = page ? nodeOf(model, page)?.name || 'Sub-process' : 'Main process'
  const steps = model.nodes.filter((n) => !isArtifact(n)).length
  return (
    <footer className="statusbar">
      <span className="status-left" title="Every change is kept in this browser. File → Save writes a file you can move or hand in.">
        {backup ? 'Trainer task · your own process waits until you leave it' : savedAt ? `Kept in this browser · ${new Date(savedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : 'Kept in this browser'}
      </span>
      <button className="status-check" onClick={() => useEditor.getState().setCheckOpen(!useEditor.getState().checkOpen)} title="Open or close the Check panel" data-testid="status-check">
        {c.error ? <CircleAlert size={13} className="is-error" /> : c.warning ? <TriangleAlert size={13} className="is-warning" /> : <CircleCheck size={13} className="is-ok" />}
        {issueSummary(issues)}
      </button>
      <span className="status-right">
        {where} · {steps} steps{selection.length ? ` · ${selection.length} selected` : ''} · v{__APP_VERSION__}
      </span>
    </footer>
  )
}
