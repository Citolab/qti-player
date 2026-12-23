import { afterEach, expect, test } from 'vitest'
import { pause } from './pause'
import { closeFrame, holdNavigated, openPage, settle, until, type QtiTest } from './frame'

/**
 * The wikiwijs example: the formative flow of Wikiwijs Toetsen (Kennisnet's oefentoets) on the Kennisnet Demonstratietoets, driven
 * through the real controls: Starten, an answer, Nakijken, Volgende, the candidate's own grade, Resultaat and the review.
 *
 * Nakijken going away and Volgende being held are CSS (`display: none`, `pointer-events: none`) read from markers the page's
 * `<test-stamp>` renders, so the checks below read the computed style, not `disabled`.
 */

afterEach(closeFrame)

type Item = HTMLElement & { disabled?: boolean }

async function openWikiwijs() {
  const { doc } = await openPage('examples/wikiwijs-formative/index.html')
  const win = doc.defaultView!
  const qtiTest = doc.querySelector('qti-test') as QtiTest
  const current = () => qtiTest.state?.session?.navItemRefId
  const item = () => doc.querySelector('test-container')?.shadowRoot?.querySelector<Item>('qti-assessment-item')
  const style = (el: Element) => win.getComputedStyle(el)
  const nakijken = () => doc.querySelector('test-end-attempt') as HTMLElement & { disabled?: boolean }
  const volgende = () => doc.querySelector('test-next') as HTMLElement

  /** Nakijken is on screen (not hidden by the page because the answer is right or graded). */
  const canCheck = () => style(nakijken()).display !== 'none'
  /** Volgende is held by the page until the question is checked. */
  const nextLocked = () => style(volgende()).pointerEvents === 'none'
  /** The alert under the question, as text. */
  const alert = () =>
    Array.from(doc.querySelectorAll<HTMLElement>('#state .alert[role="alert"]')).find(a => style(a).display !== 'none')?.textContent?.trim() ?? ''

  const click = async (el: HTMLElement) => {
    await pause()
    el.click()
  }

  /** Starten: the first question. */
  const start = async () => {
    const button = await until(() => doc.querySelector<HTMLElement>('test-item-link.primary'), 'no Starten')
    await click(button)
    await until(() => doc.documentElement.dataset.view === 'item' && item(), 'Starten opened no question')
  }

  /** Click something inside the question on screen. */
  const choose = async (selector: string) => {
    const el = await until(() => item()?.querySelector<HTMLElement>(selector), `${selector} not found on ${current()}`)
    await click(el)
  }

  /** Nakijken, then wait for the alert or the grading of the checked question. */
  const check = async () => {
    await until(() => canCheck() && !nakijken().hasAttribute('disabled'), `Nakijken not available on ${current()}`)
    const before = attempts()
    await click(nakijken())
    await until(() => attempts() > before, `Nakijken did not end an attempt on ${current()}`)
  }

  /** The numAttempts of the question on screen, from the saved state. */
  const attempts = () => {
    const saved = qtiTest.state as unknown as { test: { items: { identifier: string; variables: { identifier: string; value: unknown }[] }[] } }
    const variables = saved.test.items.find(i => i.identifier === current())?.variables ?? []
    return Number(variables.find(v => v.identifier === 'numAttempts')?.value ?? 0)
  }

  /** Open a question from the list (the dropdown under 1536px). */
  const open = async (id: string) => {
    const link = doc.querySelector<HTMLElement>(`#dropdown test-item-link[item-id="${id}"]`)!
    await click(link)
    await until(() => current() === id && item()?.getAttribute('identifier') === id && doc.documentElement.dataset.view === 'item', `${id} did not open`)
  }

  /** The candidate's marks inside the question: the verdict states the interactions carry. */
  const marked = (selector: string, verdict: 'correct' | 'incorrect' | 'partial') => {
    const el = item()?.querySelector(selector)
    return !!el?.matches(`:state(candidate-${verdict})`)
  }

  await until(item, 'no item on screen')
  // the test's own first navigation has ended (the page puts its id in the address bar)
  await until(() => win.location.hash === '#/ITEM001', 'the first navigation did not end')
  return { doc, win, qtiTest, current, item, nakijken, volgende, canCheck, nextLocked, alert, start, choose, check, open, marked, click, style }
}

const choice = (id: string) => `qti-simple-choice[identifier="${id}"]`
const NOT_RIGHT = 'Je antwoord is niet goed. Pas je antwoord aan en probeer nog eens.'

test('wikiwijs: wrong, wrong again, then right; Nakijken goes once the answer is right', async () => {
  const w = await openWikiwijs()
  await w.start()
  expect(w.current()).toBe('ITEM001')

  await w.choose(choice('choice1'))
  await w.check()
  await settle(() => expect(w.alert()).toBe(NOT_RIGHT))
  expect(w.canCheck(), 'a wrong answer may be checked again').toBe(true)

  // The same wrong answer, checked again: the same alert, Nakijken stays
  await w.check()
  await settle(() => expect(w.alert()).toBe(NOT_RIGHT))
  expect(w.canCheck()).toBe(true)

  await w.choose(choice('choice3'))
  await w.check()
  await settle(() => expect(w.alert()).toContain('Goed gedaan!'))
  await settle(() => expect(w.canCheck(), 'Nakijken is gone once SCORE reaches MAXSCORE').toBe(false))
  expect(w.nextLocked()).toBe(false)
})

test('wikiwijs: Volgende is locked until the question is checked, and again after a change', async () => {
  const w = await openWikiwijs()
  // Start shows the test's own instruction (its rubric block)
  await settle(() => expect(w.doc.querySelector('#instructie qti-rubric-block')?.textContent).toContain('Welkom bij de Kennisnet Demonstratietoets'))
  await w.start()
  await settle(() => expect(w.nextLocked(), 'not checked yet').toBe(true))
  // Wikiwijs's list rule: a question opens only once every question before it is checked
  const locked = (id: string) => w.doc.querySelector(`#dropdown test-item-link[item-id="${id}"]`)!.hasAttribute('disabled')
  await settle(() => expect(locked('ITEM002'), 'ITEM001 not checked yet').toBe(true))
  expect(locked('ITEM001')).toBe(false)

  await w.choose(choice('choice1'))
  expect(w.nextLocked()).toBe(true)
  await w.check()
  await settle(() => expect(w.nextLocked(), 'checked').toBe(false))
  await settle(() => expect(locked('ITEM002'), 'ITEM001 checked: the next question opens').toBe(false))
  expect(locked('ITEM003')).toBe(true)
  await settle(() => expect(w.marked(choice('choice1'), 'incorrect'), 'the wrong choice is marked').toBe(true))

  // A changed answer: the marks and the alert go, Volgende waits for the next Nakijken
  await w.choose(choice('choice2'))
  await settle(() => expect(w.nextLocked(), 'changed since the check').toBe(true))
  expect(w.alert()).toBe('')
  expect(w.marked(choice('choice1'), 'incorrect')).toBe(false)
  expect(w.marked(choice('choice2'), 'incorrect')).toBe(false)

  await w.check()
  await settle(() => expect(w.nextLocked()).toBe(false))
  await settle(() => expect(w.marked(choice('choice2'), 'incorrect')).toBe(true))
})

test('wikiwijs: the candidate grades the open question, and the marks follow the grade', async () => {
  const w = await openWikiwijs()
  await w.start()
  // The list keeps ITEM005 disabled until ITEM001-004 are checked (the page's rule), so the test goes there through the test itself
  const qti = w.qtiTest as QtiTest & { navigateTo(type: 'item', id: string): void }
  qti.navigateTo('item', 'ITEM005')
  await until(() => w.current() === 'ITEM005' && w.item()?.getAttribute('identifier') === 'ITEM005', 'ITEM005 did not open')

  const essay = 'qti-extended-text-interaction'
  const textarea = await until(() => w.item()?.querySelector(essay)?.shadowRoot?.querySelector('textarea'), 'no textarea')
  textarea.value = 'Zon en wind vullen elkaar aan: als het niet waait, schijnt vaak de zon.'
  textarea.dispatchEvent(new Event('change', { bubbles: true }))
  await w.check()

  // Not graded yet: no verdict, Volgende waits for the grade, Nakijken has made way for the grading
  const grade = (label: string) => until(() => Array.from(w.doc.querySelectorAll<HTMLElement>('test-scoring-buttons label')).find(b => b.textContent?.trim() === label && b.checkVisibility()), `no "${label}"`)
  await grade('Helemaal juist')
  expect(w.alert()).toBe('')
  expect(w.nextLocked()).toBe(true)
  expect(w.canCheck()).toBe(false)
  // Checked: the scorer view shows the answer model (the item's rubric block view="scorer")
  const model = await until(() => w.item()?.querySelector('qti-rubric-block[view~="scorer"]'), 'no answer model')
  await settle(() => expect(w.style(model).display, 'the answer model shows after Nakijken').not.toBe('none'))

  await w.click(await grade('Deels juist'))
  await settle(() => expect(w.alert()).toContain('nog niet helemaal'))
  await settle(() => expect(w.marked(essay, 'partial')).toBe(true))
  expect(w.nextLocked()).toBe(false)

  await w.click(await grade('Helemaal juist'))
  await settle(() => expect(w.alert()).toContain('Goed gedaan!'))
  await settle(() => expect(w.marked(essay, 'correct')).toBe(true))
  expect((await grade('Helemaal juist')).querySelector('input')!.checked).toBe(true)
})

test('wikiwijs: Resultaat ends the practice; a wrong question shows locked, marked, with the answer key', async () => {
  const w = await openWikiwijs()
  await w.start()
  await w.choose(choice('choice1')) // ITEM001, wrong
  await w.check()
  await settle(() => expect(w.alert()).toBe(NOT_RIGHT))
  // Resultaat in the list opens once the practice has ended: on the last question, with Naar resultaat
  const resultaat = w.doc.querySelector<HTMLButtonElement>('#dropdown [data-show="resultaat"]')!
  expect(resultaat.disabled).toBe(true)
  const qti = w.qtiTest as QtiTest & { navigateTo(type: 'item', id: string): void }
  qti.navigateTo('item', 'ITEM016')
  await until(() => w.current() === 'ITEM016', 'ITEM016 did not open')
  await w.click(await until(() => Array.from(w.doc.querySelectorAll<HTMLElement>('button')).find(b => b.textContent === 'Naar resultaat'), 'no Naar resultaat'))
  await until(() => w.doc.documentElement.dataset.view === 'resultaat' && 'review' in w.doc.documentElement.dataset, 'Naar resultaat did not end the practice')
  expect(resultaat.disabled).toBe(false)
  await settle(() => expect(w.doc.querySelector('.only-resultaat h2')!.textContent).toMatch(/^0 van de \d+ punten behaald$/))

  await w.click(w.doc.querySelector<HTMLElement>('#dropdown test-item-link[item-id="ITEM001"]')!)
  await until(() => w.current() === 'ITEM001' && w.item()?.getAttribute('identifier') === 'ITEM001' && w.doc.documentElement.dataset.view === 'item', 'ITEM001 did not open')

  const item = w.item()!
  await settle(() => expect(item.disabled, 'locked in review').toBe(true))
  await settle(() => expect(w.marked(choice('choice1'), 'incorrect')).toBe(true))
  // The full answer key: a filled-in copy of the interaction next to the candidate's
  await settle(() => expect(item.querySelectorAll('qti-choice-interaction').length).toBe(2))
  expect(w.alert(), 'no alert in review: the marks say it').toBe('')
  expect(w.canCheck(), 'no Nakijken in review').toBe(false)
  expect(w.nextLocked()).toBe(false)

  // A reload: the practice is still over (session.submittedParts in the saved state), the question still locked and marked
  const before = w.doc
  w.win.location.reload()
  const frame = w.win.frameElement as HTMLIFrameElement
  const again = await until(() => frame.contentDocument !== before && frame.contentDocument?.querySelector('test-container') && frame.contentDocument, 'did not load again')
  const itemAgain = () => again.querySelector('test-container')?.shadowRoot?.querySelector<Item>('qti-assessment-item[identifier="ITEM001"]')
  await settle(() => expect(itemAgain()?.disabled, 'still locked after a reload').toBe(true))
  await settle(() => expect('review' in again.documentElement.dataset).toBe(true))
  expect(again.querySelector<HTMLButtonElement>('#dropdown [data-show="resultaat"]')!.disabled).toBe(false)
})

test('wikiwijs: an answer, Nakijken and a grade before qc-test-navigated count for the question on screen', async () => {
  const w = await openWikiwijs()
  await w.start()
  holdNavigated(w.win, 'ITEM005')
  const qti = w.qtiTest as QtiTest & { navigateTo(type: 'item', id: string): void }
  qti.navigateTo('item', 'ITEM005')
  await until(() => w.current() === 'ITEM005' && w.item()?.getAttribute('identifier') === 'ITEM005', 'ITEM005 did not open')

  const essay = 'qti-extended-text-interaction'
  const textarea = await until(() => w.item()?.querySelector(essay)?.shadowRoot?.querySelector('textarea'), 'no textarea')
  const answer = (text: string) => {
    textarea.value = text
    textarea.dispatchEvent(new Event('change', { bubbles: true }))
  }
  const grade = (label: string) => until(() => Array.from(w.doc.querySelectorAll<HTMLElement>('test-scoring-buttons label')).find(b => b.textContent?.trim() === label && b.checkVisibility()), `no "${label}"`)
  answer('Zon en wind vullen elkaar aan.')
  await w.check()
  await w.click(await grade('Helemaal juist'))
  await settle(() => expect(w.marked(essay, 'correct')).toBe(true))
  expect(w.nextLocked()).toBe(false)

  // Changed after the check: Volgende waits again, and the grade is gone after the next Nakijken
  answer('Als het niet waait, schijnt vaak de zon.')
  await settle(() => expect(w.nextLocked(), 'changed since the check').toBe(true))
  await w.check()
  expect((await grade('Helemaal juist')).querySelector('input')!.checked).toBe(false)
})

test('wikiwijs: after a reload a changed answer still waits for Nakijken and an ungraded open question for its grade', async () => {
  const w = await openWikiwijs()
  await w.start()
  await w.choose(choice('choice1'))
  await w.check()
  await w.choose(choice('choice2')) // changed since the check
  await settle(() => expect(w.nextLocked()).toBe(true))
  const qti = w.qtiTest as QtiTest & { navigateTo(type: 'item', id: string): void }
  qti.navigateTo('item', 'ITEM005')
  await until(() => w.current() === 'ITEM005' && w.item()?.getAttribute('identifier') === 'ITEM005', 'ITEM005 did not open')
  const textarea = await until(() => w.item()?.querySelector('qti-extended-text-interaction')?.shadowRoot?.querySelector('textarea'), 'no textarea')
  textarea.value = 'Zon en wind vullen elkaar aan.'
  textarea.dispatchEvent(new Event('change', { bubbles: true }))
  await w.check()
  qti.navigateTo('item', 'ITEM001')
  await until(() => w.current() === 'ITEM001' && w.item()?.getAttribute('identifier') === 'ITEM001', 'ITEM001 did not open')
  // The page keeps nothing of its own: all of it is in the test's state
  await settle(() => expect(Object.keys(w.win.sessionStorage).filter(key => key.startsWith('wikiwijs-formative'))).toEqual(['wikiwijs-formative']))

  w.win.location.reload()
  const frame = w.win.frameElement as HTMLIFrameElement
  const doc = await until(() => {
    const next = frame.contentDocument
    return next && next !== w.doc && next.querySelector('test-container')?.shadowRoot?.querySelector('qti-assessment-item') ? next : null
  }, 'the page did not load again')
  const icon = (id: string) => doc.querySelector(`#dropdown test-item-link[item-id="${id}"] i`)?.className ?? ''
  await settle(() => expect(icon('ITEM001'), 'changed: open again').toContain('bi-circle '))
  // ITEM005 is not on screen, so its external-scored is not known; that it is still to grade is
  await settle(() => expect(icon('ITEM005'), 'still to grade').toContain('bi-circle-fill'))
  expect(doc.defaultView!.getComputedStyle(doc.querySelector('test-next')!).pointerEvents).toBe('none')
})
