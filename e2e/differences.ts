import type { Mode } from './script'
import type { Difference } from './wikiwijs'

/**
 * Every place where our pages do something else than the official Wikiwijs players, and why. The spec fails on a difference that is
 * not here, and on an entry here that no longer differs, so this list is what differs: nothing more, nothing less.
 */
export interface Known {
  why: string
  /** `library`: qti-components 10 does it better than the version Wikiwijs runs; `wikiwijs`: an oddity of their player we don't copy; `open`: not decided yet. */
  kind: 'library' | 'wikiwijs' | 'open'
  mode?: Mode
  step?: RegExp
  fact: RegExp
  official: RegExp
  ours: RegExp
}

const NOTHING = /^$/

export const KNOWN: Known[] = [
  {
    kind: 'library',
    why: 'A right answer gets no copy of itself. Wikiwijs shows one for dragged answers, through a mistake in qti-components 7 (qti-components #599).',
    step: /^ITEM0(07|08|14|17): .* in review$/,
    fact: /^answerKey\.RESPONSE$/,
    official: /^copy: /,
    ours: NOTHING,
  },
  {
    kind: 'library',
    why: 'The same for the gap match: next to right words Wikiwijs repeats them.',
    mode: 'summative',
    step: /^ITEM015: .* in review$/,
    fact: /^answerKey\.RESPONSE$/,
    official: /^in place: /,
    ours: NOTHING,
  },
  {
    kind: 'open',
    why: 'In a table every chosen cell is marked right or wrong. Wikiwijs marks nothing there.',
    step: /^ITEM010: /,
    fact: /^marks\.cell \d$/,
    official: NOTHING,
    ours: /^(in)?correct$/,
  },
  {
    kind: 'wikiwijs',
    why: 'Volgende waits until a question is checked, on every question. Wikiwijs lets the first one through until it is touched.',
    mode: 'formative',
    step: /^ITEM001: Starten$/,
    fact: /^buttons\.next$/,
    official: /^on$/,
    ours: /^off$/,
  },
  {
    kind: 'open',
    why: 'Order: we mark the longest run of steps that stand in the right order towards each other, Wikiwijs each step on its exact place.',
    step: /^ITEM013: /,
    fact: /^marks\.step_data$/,
    official: /^incorrect$/,
    ours: /^correct$/,
  },
  {
    kind: 'open',
    why: 'Gap match, half right: we show a filled-in copy of the sentence, Wikiwijs the right word next to each gap.',
    mode: 'formative',
    step: /^ITEM015: .* in review$/,
    fact: /^answerKey\.RESPONSE$/,
    official: /^in place: /,
    ours: /^copy: /,
  },
]

export const explains = (known: Known, mode: Mode, difference: Difference) =>
  (!known.mode || known.mode === mode) &&
  (!known.step || known.step.test(difference.step)) &&
  known.fact.test(difference.fact) &&
  known.official.test(difference.official) &&
  known.ours.test(difference.ours)
