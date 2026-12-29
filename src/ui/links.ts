// Outside links shown in the app.

/** Feedback form (Google Forms: no account needed). Empty: the feedback entries stay hidden. */
export const FEEDBACK_URL = 'https://docs.google.com/forms/d/e/1FAIpQLSc33WggF-tY0A0l7x4L07rBm7fCwxVRdlF28lTI0Lf-84wEyQ/viewform'

/** Quaera Lab, where the BPM course lives. */
export const LAB_URL = 'https://lab.quaera.app/'
/** The window name Lab gives itself (family/switcher.js), so a second click reuses its window. */
export const LAB_WINDOW = 'quaera-lab'

/** The "Exam prep" entries (top bar, Help, Welcome). Lab owns these addresses: change both sides together. */
export const EXAM_PREP = [
  { id: 'theory', label: 'Theory in short: BPM in 8 chapters', url: `${LAB_URL}#course=bpm&theory=1` },
  { id: 'mock', label: 'Mock exam: 30 questions, 45 minutes', url: `${LAB_URL}#mock=bpm` },
] as const
