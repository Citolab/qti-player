import { ITEMS, RIGHT, type Answer, type Player } from './player'

/**
 * What the candidate does, step by step: one script per mode, played the same in both players. After every step the spec looks at
 * everything on screen (Player.observe). Together the two scripts give every question type a right, a wrong and, where it exists, a
 * half right answer.
 */
export interface Step {
  name: string
  do(player: Player): Promise<unknown>
}

const all = (id: string) => RIGHT[id].RESPONSE as string[]
const first = (id: string): Answer => ({ RESPONSE: [all(id)[0]] })
const rest = (id: string): Answer => ({ RESPONSE: all(id).slice(1) })

/** Wrong or half right answers that the candidate then completes or replaces. */
const MISTAKE: Record<string, Answer> = {
  ITEM001: { RESPONSE: 'choice1' },
  ITEM002: first('ITEM002'),
  ITEM003: { RESPONSE: 'fout' },
  ITEM004: { RESPONSE: '43' },
  ITEM006: { RESPONSE: 'choice_hoger', RESPONSE2: 'choice2_hoger' },
  ITEM007: first('ITEM007'),
  ITEM008: first('ITEM008'),
  ITEM009: first('ITEM009'),
  ITEM017: first('ITEM017'),
  ITEM010: { RESPONSE: ['evenaar onjuist', 'helium juist', 'pluto onjuist'] },
  ITEM011: { RESPONSE1: ['ht_door'], RESPONSE2: ['ht_rapport'], RESPONSE3: ['ht_flexibiliteit'] },
  ITEM012: first('ITEM012'),
  ITEM013: { RESPONSE: ['step_data', 'step_hypothese', 'step_conclusies'] },
  ITEM015: first('ITEM015'),
  ITEM016: { RESPONSE: ['300 200'] },
}
/** Answers that add to what is there; the others replace it. */
const ADDS = ['ITEM002', 'ITEM007', 'ITEM008', 'ITEM009', 'ITEM017', 'ITEM012', 'ITEM015']
const correction = (id: string): Answer =>
  ADDS.includes(id) ? rest(id) : id === 'ITEM011' ? { RESPONSE2: RIGHT.ITEM011.RESPONSE2 } : RIGHT[id]

const next = (id: string): Step => ({
  name: `${id}: Volgende`,
  do: async player => {
    await player.press('next')
    await player.shows(id)
  },
})
const answer = (id: string, what: string, answers: Answer): Step => ({ name: `${id}: ${what}`, do: player => player.answer(id, answers) })
const open = (entry: string, why = ''): Step => ({ name: `${entry}: opened from the list${why}`, do: player => player.openFromList(entry) })
const review = ITEMS.map(id => open(id, ' in review'))

/** The oefentoets: Nakijken after every answer, as often as the candidate likes. These questions are left wrong, to see them in review. */
const LEFT_WRONG = ['ITEM003', 'ITEM006', 'ITEM009', 'ITEM010', 'ITEM013', 'ITEM015', 'ITEM016']
const check = (id: string, what: string): Step => ({ name: `${id}: Nakijken, ${what}`, do: player => player.press('check') })

const formative: Step[] = [
  { name: 'Start', do: async () => {} },
  { name: 'ITEM001: Starten', do: player => player.start() },
  ...ITEMS.flatMap(id => [
    ...(id === 'ITEM001' ? [] : [next(id)]),
    ...(MISTAKE[id] ? [answer(id, 'a mistake', MISTAKE[id]), check(id, 'a mistake')] : []),
    ...(LEFT_WRONG.includes(id) ? [] : [answer(id, 'the right answer', MISTAKE[id] ? correction(id) : RIGHT[id]), check(id, 'the right answer')]),
    ...(id === 'ITEM005' ? [{ name: `${id}: graded Deels juist`, do: (player: Player) => player.press('gradePartly') }] : []),
    // a checked question can be opened again, and a right answer changed after all
    ...(id === 'ITEM002'
      ? [
          open('ITEM001', ', checked before'),
          answer('ITEM001', 'changed to a mistake', MISTAKE.ITEM001),
          check('ITEM001', 'the changed answer'),
          answer('ITEM001', 'right again', RIGHT.ITEM001),
          check('ITEM001', 'right again'),
          open('Start', ' during the test'),
          open('ITEM002', ', checked before'),
        ]
      : []),
  ]),
  { name: 'Naar resultaat', do: player => player.press('toResult') },
  ...review,
  open('Resultaat', ' at the end'),
]

/** The toets: no Nakijken; the candidate hands in, grades the open question and then sees the result. One question stays unanswered. */
const RIGHT_AT_ONCE = ['ITEM004', 'ITEM005', 'ITEM006', 'ITEM008', 'ITEM010', 'ITEM014', 'ITEM015', 'ITEM016']
const UNANSWERED = 'ITEM012'

const summative: Step[] = [
  { name: 'Start', do: async () => {} },
  { name: 'ITEM001: Starten', do: player => player.start() },
  ...ITEMS.flatMap(id => [
    ...(id === 'ITEM001' ? [] : [next(id)]),
    ...(id === UNANSWERED ? [] : RIGHT_AT_ONCE.includes(id) ? [answer(id, 'the right answer', RIGHT[id])] : [answer(id, 'a mistake', MISTAKE[id])]),
    ...(id === 'ITEM003' ? [open('ITEM001', ', answered before'), open('ITEM003', ', answered before')] : []),
  ]),
  { name: 'Toets inleveren', do: player => player.handIn() },
  { name: 'ITEM005: graded Deels juist', do: player => player.press('gradePartly') },
  { name: 'Toets inleveren after grading', do: player => player.press('handIn') },
  ...review,
  { name: 'Naar resultaat from the last question', do: player => player.press('toResult') },
]

export const SCRIPT = { formative, summative }
export type Mode = keyof typeof SCRIPT
