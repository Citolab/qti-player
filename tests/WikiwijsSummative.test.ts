import { afterEach, expect, test } from 'vitest'
import { pause } from './pause'
import { closeFrame, holdNavigated, openPage, settle, until, type QtiTest } from './frame'

/**
 * The wikiwijs-summative example: the toets of Wikiwijs Toetsen on the same Kennisnet Demonstratietoets as the oefentoets, driven
 * through the real controls: Starten, answers without feedback, Toets inleveren, grading the open question, Resultaat and the review.
 * The page makes the part simultaneous with max-attempts="1"; QTI holds the scores until it is handed in.
 */

const PAGE = 'examples/wikiwijs-summative/index.html'
let reloaded: HTMLIFrameElement | undefined

afterEach(() => {
  closeFrame()
  reloaded?.remove()
  reloaded = undefined
})

type Item = HTMLElement & { disabled?: boolean }

function parts(doc: Document) {
  const win = doc.defaultView!
  const qtiTest = doc.querySelector('qti-test') as QtiTest
  const current = () => qtiTest.state?.session?.navItemRefId
  const item = () => doc.querySelector('test-container')?.shadowRoot?.querySelector<Item>('qti-assessment-item')
  const style = (el: Element) => win.getComputedStyle(el)
  const view = () => doc.documentElement.dataset.view
  /** The alert under the question, as text. */
  const alert = () =>
    Array.from(doc.querySelectorAll<HTMLElement>('#state .alert[role="alert"]')).find(a => style(a).display !== 'none')?.textContent?.trim() ?? ''
  /** The icon of a question in the list (the dropdown under 1536px). */
  const icon = (id: string) => doc.querySelector(`#dropdown test-item-link[item-id="${id}"] i`)?.className ?? ''
  const link = (id: string) => doc.querySelector<HTMLElement>(`#dropdown test-item-link[item-id="${id}"]`)!
  const click = async (el: HTMLElement) => {
    await pause()
    el.click()
  }
  const open = async (id: string) => {
    await click(link(id))
    await until(() => current() === id && item()?.getAttribute('identifier') === id && view() === 'item', `${id} did not open`)
  }
  const choose = async (selector: string) => {
    const el = await until(() => item()?.querySelector<HTMLElement>(selector), `${selector} not found on ${current()}`)
    await click(el)
  }
  const marked = (selector: string, verdict: 'correct' | 'incorrect' | 'partial') => !!item()?.querySelector(selector)?.matches(`:state(candidate-${verdict})`)
  const grade = (label: string) =>
    until(() => Array.from(doc.querySelectorAll<HTMLElement>('test-scoring-buttons label')).find(b => b.textContent?.trim() === label && b.checkVisibility()), `no "${label}"`)
  /** A button of the page on the question, by its words. */
  const button = (label: string) => Array.from(doc.querySelectorAll<HTMLButtonElement>('nav.only-item button')).find(b => b.textContent === label)
  return { button, doc, win, qtiTest, current, item, style, view, alert, icon, link, click, open, choose, marked, grade }
}

async function openToets() {
  const { doc } = await openPage(PAGE)
  const p = parts(doc)
  await until(p.item, 'no item on screen')
  await until(() => p.win.location.hash === '#/ITEM001', 'the first navigation did not end')
  return p
}

/** Load the page again in a new frame, keeping sessionStorage (openPage clears it), so the page restores its saved session. */
async function reload() {
  closeFrame()
  reloaded = document.createElement('iframe')
  reloaded.style.cssText = 'width: 1200px; height: 900px'
  reloaded.src = new URL(PAGE, document.baseURI).href
  document.body.append(reloaded)
  return parts(await until(() => reloaded!.contentDocument?.querySelector('qti-test') && reloaded!.contentDocument, `${PAGE} did not load again`))
}

const choice = (id: string) => `qti-simple-choice[identifier="${id}"]`

/** Starten, a wrong answer on ITEM001, an answer on the open question ITEM005, then the last question and Toets inleveren. */
async function takeAndHandIn(t: ReturnType<typeof parts>, beforeHandIn?: () => void) {
  await t.click(await until(() => t.doc.querySelector<HTMLElement>('test-item-link.primary'), 'no Starten'))
  await until(() => t.view() === 'item' && t.current() === 'ITEM001', 'Starten opened no question')
  // Wikiwijs's list rule: a question opens only once it was reached (QTI's completionStatus leaves not_attempted when it is shown)
  await settle(() => expect(t.link('ITEM002').hasAttribute('disabled'), 'not reached yet').toBe(true))
  expect(t.link('ITEM001').hasAttribute('disabled')).toBe(false)

  await t.choose(choice('choice1')) // wrong
  // No feedback before hand-in: no alert, no mark
  expect(t.alert()).toBe('')
  expect(t.marked(choice('choice1'), 'incorrect')).toBe(false)
  expect(t.doc.querySelector('test-end-attempt'), 'no Nakijken in a toets').toBeNull()

  // A click on a question not reached yet goes nowhere: Volgende below still reaches ITEM002 first
  await t.click(t.link('ITEM003'))

  // Volgende reaches the next question, which then opens from the list too; the test steps on to ITEM005 the same way
  for (const id of ['ITEM002', 'ITEM003', 'ITEM004', 'ITEM005']) {
    await t.click(t.doc.querySelector<HTMLElement>('test-next')!)
    await until(() => t.current() === id && t.item()?.getAttribute('identifier') === id, `Volgende did not reach ${id}`)
  }
  await settle(() => expect(t.link('ITEM002').hasAttribute('disabled'), 'reached: it opens from the list').toBe(false))
  // The list says passed (●) or not, never right or wrong
  expect(t.icon('ITEM001')).toContain('bi-circle-fill')
  expect(t.icon('ITEM005')).not.toContain('fill')
  expect(t.link('ITEM006').hasAttribute('disabled')).toBe(true)
  const textarea = await until(() => t.item()?.querySelector('qti-extended-text-interaction')?.shadowRoot?.querySelector('textarea'), 'no textarea')
  textarea.value = 'Zon en wind vullen elkaar aan: als het niet waait, schijnt vaak de zon.'
  textarea.dispatchEvent(new Event('change', { bubbles: true }))

  for (const id of ['ITEM006', 'ITEM007', 'ITEM008', 'ITEM009', 'ITEM017', 'ITEM010', 'ITEM011', 'ITEM012', 'ITEM013', 'ITEM014', 'ITEM015', 'ITEM016']) {
    await t.click(t.doc.querySelector<HTMLElement>('test-next')!)
    await until(() => t.current() === id && t.item()?.getAttribute('identifier') === id, `Volgende did not reach ${id}`)
  } // ITEM016 is the last question (ITEM017 comes tenth in the test)
  const handIn = await until(() => t.button('Toets inleveren'), 'no Toets inleveren on the last question')
  await settle(() => expect(t.style(t.doc.querySelector('test-next')!).display, 'Toets inleveren takes the place of Volgende').toBe('none'))
  // It asks first
  await t.click(handIn)
  const dialog = t.doc.querySelector<HTMLDialogElement>('#hand-in')!
  expect(dialog.open).toBe(true)
  beforeHandIn?.()
  await t.click(dialog.querySelector<HTMLElement>('test-submit')!)
  await until(() => !dialog.open, 'the dialog stayed open')
}

test('wikiwijs toets: no feedback before hand-in; after it the candidate grades the open question first', async () => {
  const t = await openToets()
  await takeAndHandIn(t)

  // Handed in: the scorer view, and straight to the open question, the only one that can be opened until it is graded
  await until(() => t.current() === 'ITEM005' && t.item()?.getAttribute('identifier') === 'ITEM005', 'hand-in did not open the open question')
  expect(t.qtiTest.getAttribute('view') ?? (t.qtiTest as unknown as { view: string }).view).toBe('scorer')
  await settle(() => expect(t.style(t.link('ITEM001')).pointerEvents, 'the other questions wait for the grading').toBe('none'))
  expect(t.style(t.link('ITEM005')).pointerEvents).not.toBe('none')
  expect(t.marked('qti-extended-text-interaction', 'incorrect'), 'no verdict before the grade').toBe(false)
  expect(t.button('Toets inleveren')!.disabled, 'waits for the grade').toBe(true)

  await t.click(await t.grade('Helemaal juist'))
  await settle(() => expect(t.marked('qti-extended-text-interaction', 'correct')).toBe(true))
  await settle(() => expect(t.button('Toets inleveren')!.disabled).toBe(false))
  // Toets inleveren again: the result, and only now the list says right or wrong and every question opens
  expect(t.icon('ITEM001')).toContain('bi-circle-fill')
  await t.click(t.button('Toets inleveren')!)
  await until(() => t.view() === 'resultaat', 'no result')
  await settle(() => expect(t.style(t.link('ITEM001')).pointerEvents).not.toBe('none'))
  expect(t.icon('ITEM005')).toContain('bi-check-circle-fill')
  expect(t.icon('ITEM001')).toContain('bi-x-circle-fill')
})

test('wikiwijs toets: Resultaat counts the held scores; a wrong question shows locked, marked, with the answer key; a reload stays handed in', async () => {
  const t = await openToets()
  await takeAndHandIn(t)
  await until(() => t.current() === 'ITEM005' && t.item()?.getAttribute('identifier') === 'ITEM005' && t.win.location.hash === '#/ITEM005', 'hand-in did not open the open question')
  await t.click(await t.grade('Helemaal juist'))

  await settle(() => expect(t.button('Toets inleveren')!.disabled).toBe(false))
  await t.click(t.button('Toets inleveren')!)
  await until(() => t.view() === 'resultaat', 'Resultaat did not open')
  await settle(() => expect(t.doc.querySelector('.only-resultaat h2')!.textContent).toBe('1 van de 36 punten behaald'))

  await t.click(t.link('ITEM001'))
  await until(() => t.current() === 'ITEM001' && t.item()?.getAttribute('identifier') === 'ITEM001' && t.view() === 'item', 'ITEM001 did not open')
  const item = t.item()!
  await settle(() => expect(item.disabled, 'locked after hand-in').toBe(true))
  await settle(() => expect(t.marked(choice('choice1'), 'incorrect')).toBe(true))
  await settle(() => expect(item.querySelectorAll('qti-choice-interaction').length, 'the answer key next to the wrong answer').toBe(2))
  expect(t.alert(), 'no alert in review: the marks say it').toBe('')

  // A reload: the part is still handed in (session.submittedParts in the saved state), the question still locked and marked
  const again = await reload()
  await until(() => again.item()?.getAttribute('identifier') === 'ITEM001', 'the reload did not open ITEM001')
  await settle(() => expect(again.item()!.disabled, 'still locked after a reload').toBe(true))
  await settle(() => expect(again.marked(choice('choice1'), 'incorrect')).toBe(true))
  expect(again.button('Toets inleveren'), 'no Toets inleveren once finished').toBeUndefined()
})

test('wikiwijs toets: a grade given before qc-test-navigated goes to the open question, not to the one before it', async () => {
  const t = await openToets()
  await takeAndHandIn(t, () => holdNavigated(t.win, 'ITEM005'))
  await until(() => t.current() === 'ITEM005' && t.item()?.getAttribute('identifier') === 'ITEM005', 'hand-in did not open the open question')
  await t.click(await t.grade('Helemaal juist'))
  await settle(() => expect(t.marked('qti-extended-text-interaction', 'correct')).toBe(true))
  await settle(() => expect(t.button('Toets inleveren')!.disabled).toBe(false))
})
