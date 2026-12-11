import { afterEach, expect, test, vi } from 'vitest'
import { pause } from './pause'
import { closeFrame, openPage, until, type QtiTest } from './frame'

/**
 * The adaptive demos, driven through the real controls: answer, Nakijken, Volgende.
 *
 * The tester page is the shell, so each test loads the example it needs in an iframe (same origin, so the test can
 * reach into it).
 */

afterEach(closeFrame)

async function openPlayer(route: string) {
  const { doc } = await openPage(`examples/${route}/index.html`)
  const qtiTest = doc.querySelector('qti-test') as QtiTest
  const current = () => qtiTest.state?.session?.navItemRefId
  const item = () => doc.querySelector('test-container')?.shadowRoot?.querySelector('qti-assessment-item')
  const button = (tag: string) => doc.querySelector(tag) as HTMLElement
  /** Enabled, and not held by the page (Volgende waits with `pointer-events: none` while a wrong answer may be tried again). */
  const enabled = (tag: string) =>
    !button(tag).hasAttribute('disabled') && doc.defaultView!.getComputedStyle(button(tag)).pointerEvents !== 'none'

  /** Click an element inside the item that is on screen. */
  const click = async (selector: string) => {
    const el = await until(() => item()?.querySelector<HTMLElement>(selector), `${selector} not found on ${current()}`)
    await pause()
    el.click()
  }

  /** Nakijken: end the attempt. */
  const check = async () => {
    await until(() => enabled('test-end-attempt'), `Nakijken stays disabled on ${current()}`)
    await pause()
    button('test-end-attempt').click()
  }

  /** Volgende: wait until it unlocks, click it, and return the item the test moved to. */
  const next = async () => {
    const from = current()
    await until(() => enabled('test-next'), `Volgende stays disabled on ${from}`)
    await pause()
    button('test-next').click()
    return until(() => current() !== from && current(), `stayed on ${from}`)
  }

  /** Volgende on the last item: the test ends, there is no next item to wait for. */
  const finish = async () => {
    await until(() => enabled('test-next'), 'Volgende stays disabled on the last item')
    button('test-next').click()
  }

  /** Answer the item on screen, check it and go on. */
  const answer = async (selector: string) => {
    await click(selector)
    await check()
    return next()
  }

  /** Resultaat: open the dialog; the numbers come from the stamp (no code on the page), as "<points> / <max>". */
  const results = async () => {
    const dialog = doc.querySelector('#results') as HTMLDialogElement
    ;(Array.from(doc.querySelectorAll('button')).find(b => b.textContent?.includes('Overzicht')) as HTMLElement).click()
    await until(() => dialog.open, 'the results did not open')
    const tiles = () => Array.from(dialog.querySelectorAll('test-stamp p.text-2xl'), p => p.textContent!.replace(/\s+/g, ' ').trim())
    await until(() => tiles().length === 3, 'no statistics in the dialog')
    return { answered: tiles()[0], correct: tiles()[1], score: tiles()[2] }
  }
  await until(item, 'no item on screen')
  return { doc, current, click, check, next, finish, answer, results, enabled, item }
}

const choice = (id: string) => `qti-simple-choice[identifier="${id}"]`
const hotspot = (id: string) => `qti-hotspot-choice[identifier="${id}"]`
/** A choice of the item's main question (adaptive items also hold the follow-up questions). */
const mainChoice = (id: string) => `qti-choice-interaction[response-identifier="RESPONSE"] ${choice(id)}`

test('adaptief via de toets: every step right straight away skips all follow-up questions', async () => {
  const player = await openPlayer('adaptief-toets')
  expect(player.current()).toBe('INTRO')

  expect(await player.answer(choice('ZELFSTANDIG'))).toBe('TELLER')
  expect(await player.answer(hotspot('A_T'))).toBe('NOEMER')
  // working zelfstandig: no tussenvraag: straight to the first main question
  expect(await player.answer(hotspot('B_N'))).toBe('S1_MAIN')
  expect(await player.answer(choice('A'))).toBe('S2_MAIN')
  expect(await player.answer(choice('B'))).toBe('S3_MAIN')
  expect(await player.answer(choice('B'))).toBe('S4_MAIN')
  await player.click(choice('A'))
  await player.check()
  await player.finish() // the branch rule ends the test (EXIT_TEST)

  // MAXSCORE counts only the presented scored items (qti-number-presented)
  expect((await player.results()).score).toBe('6 / 6')
})

test('adaptief via de toets: working met begeleiding gives the tussenvragen, a wrong step goes deeper', async () => {
  const player = await openPlayer('adaptief-toets')

  expect(await player.answer(choice('BEGELEID'))).toBe('TELLER')
  // pointing at the teller allows unlimited attempts: a wrong hotspot keeps Volgende locked
  await player.click(hotspot('A_N'))
  await player.check()
  await vi.waitFor(() => expect(player.enabled('test-next')).toBe(false))
  expect(await player.answer(hotspot('A_T'))).toBe('NOEMER')
  expect(await player.answer(hotspot('B_N'))).toBe('S1_TUSSEN')

  expect(await player.answer(choice('B'))).toBe('S1_MAIN')
  expect(await player.answer(choice('A'))).toBe('S2_TUSSEN') // right: the follow-up questions of step 1 are skipped
  expect(await player.answer(choice('A'))).toBe('S2_MAIN')
  expect(await player.answer(choice('A'))).toBe('S2_V1') // wrong: the hulpvragen
  expect(await player.answer(choice('B'))).toBe('S2_V2')
  expect(await player.answer(choice('A'))).toBe('S2_RETRY')
  expect(await player.answer(choice('B'))).toBe('S3_TUSSEN')
  expect(await player.answer(choice('A'))).toBe('S3_MAIN')
  expect(await player.answer(choice('B'))).toBe('S4_TUSSEN')
  expect(await player.answer(choice('B'))).toBe('S4_MAIN')
  await player.click(choice('A'))
  await player.check()
  await player.finish()

  // 13 scored items presented, the wrong main question of step 2 is the only miss
  expect((await player.results()).score).toBe('12 / 13')
})

test('adaptief binnen het item: a wrong answer keeps the item open until it completes itself', async () => {
  const player = await openPlayer('adaptief-item')

  expect(await player.answer(choice('JA'))).toBe('TELLER')
  expect(await player.answer(hotspot('A_T'))).toBe('NOEMER')
  expect(await player.answer(hotspot('B_N'))).toBe('S1_ADAPTIEF')

  // attempt 1, wrong: Volgende stays locked and the follow-up questions appear inside the item
  await player.click(mainChoice('B'))
  await player.check()
  await player.click('qti-choice-interaction[response-identifier="R_V1"]')
  expect(player.enabled('test-next')).toBe(false)
  // attempt 2: the follow-up questions, then the retry is offered
  await player.click(`qti-choice-interaction[response-identifier="R_V1"] ${choice('A')}`)
  await player.click(`qti-choice-interaction[response-identifier="R_V2"] ${choice('A')}`)
  await player.check()
  // attempt 3: the retry decides; the item is completed, so Nakijken locks and Volgende unlocks
  await player.click(`qti-choice-interaction[response-identifier="R_RETRY"] ${choice('A')}`)
  await player.check()
  await vi.waitFor(() => expect(player.enabled('test-end-attempt')).toBe(false))
  expect(await player.next()).toBe('S2_ADAPTIEF')

  expect(await player.answer(mainChoice('B'))).toBe('S3_ADAPTIEF')
  expect(await player.answer(mainChoice('B'))).toBe('S4_ADAPTIEF')
  await player.click(mainChoice('A'))
  await player.check()

  // SCORE only counts steps right straight away: step 1 needed the retry
  expect((await player.results()).score).toBe('5 / 6')
})
