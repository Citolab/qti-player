import { afterEach, expect, test } from 'vitest'
import { pause } from './pause'
import { closeFrame, openPage, until } from './frame'

/**
 * The classroomready example: ClassroomReady's "Understanding Place Value" review, from our fixed copy in public/classroomready (adaptive
 * items that end on completionStatus, MathML in the choices, valid identifiers; the page's About dialog lists what changed), driven
 * through the real controls: an answer, Check, Next, See results, and the end-of-test feedback that matches TEST_RESULT with the score.
 *
 * With two questions TEST_MISSED <= 1 is HIGH, so 2/2 and 1/2 both give HIGH and 0/2 gives LOW; MID cannot happen in this package.
 */

afterEach(closeFrame)

const Q1 = { right: 'choice-1cfd6ccf-5486-4cdd-90da-898ced72e436', wrong: ['choice-2dd0e1b7-eabe-4e44-9493-7c7a3efb4a97', 'choice-8bcdb6fb-5b2d-4b82-88cc-eb1be8fd9bd3'] }
const Q2 = { right: 'choice-123e47f1-5ceb-4b96-b2ba-a7a1faf29cbf', wrong: ['choice-275b58e0-48c4-4564-a73a-9bfaff39317e', 'choice-46ce3486-849b-4b78-a09f-426908256735'] }

/** The text as the candidate reads it: a qti-printed-variable renders its value in its shadow root, which textContent leaves out. */
const text = (node: Node): string =>
  node.nodeType === Node.ELEMENT_NODE && (node as Element).localName === 'qti-printed-variable' // nodeType, not instanceof: the page is in an iframe, another realm
    ? (node as Element).shadowRoot?.textContent ?? ''
    : node.nodeType === Node.TEXT_NODE
      ? node.textContent ?? ''
      : Array.from(node.childNodes, text).join('')

async function openReview() {
  const { doc } = await openPage('examples/classroomready/index.html')
  const root = () => doc.querySelector('test-container')?.shadowRoot
  const item = () => root()?.querySelector('qti-assessment-item') as (HTMLElement & { variables?: { identifier: string; value: unknown }[] }) | null | undefined
  const attempts = () => Number(item()?.variables?.find(v => v.identifier === 'numAttempts')?.value ?? 0)
  const click = async (el: HTMLElement) => {
    await pause()
    el.click()
  }

  /** Choose a choice of the question on screen and press Check; wait until the attempt is processed. */
  const answer = async (choice: string) => {
    const el = await until(() => item()?.querySelector<HTMLElement>(`qti-simple-choice[identifier="${choice}"]`), `choice ${choice} not on screen`)
    await click(el)
    const check = await until(() => doc.querySelector<HTMLElement>('test-end-attempt:not([disabled])'), 'Check is not available')
    const before = attempts()
    await click(check)
    await until(() => attempts() > before && shownFeedback(), 'Check ended no attempt')
  }

  /** The identifier of the item feedback block on screen. */
  const shownFeedback = () =>
    Array.from(root()?.querySelectorAll('qti-feedback-block') ?? []).find(fb => {
      const part = fb.shadowRoot?.querySelector('[part="feedback"]')
      return part && getComputedStyle(part).display !== 'none'
    })?.getAttribute('identifier')

  const next = async () => {
    const before = item()
    await click(await until(() => doc.querySelector<HTMLElement>('test-next'), 'no Next question'))
    await until(() => item() && item() !== before, 'Next opened no question')
  }

  const submit = async () => {
    await click(await until(() => doc.querySelector<HTMLElement>('test-submit'), 'no See results'))
    await until(() => doc.documentElement.dataset.view === 'results', 'the results did not open')
    return until(() => {
      const feedback = doc.querySelector('test-feedback') as HTMLElement
      const shown = feedback.matches(':state(shown)') && text(feedback).replace(/\s+/g, ' ').trim()
      // the printed variables render a moment after the feedback is copied in
      return shown && /\d+\/\d+/.test(shown) && shown
    }, 'no end-of-test feedback with the score printed')
  }

  return { doc, item, answer, shownFeedback, next, submit }
}

test('the numbers in the choices are MathML', async () => {
  const { item } = await openReview()
  const mn = await until(() => item()?.querySelector(`qti-simple-choice[identifier="${Q1.right}"] math mn`), 'the first question has no MathML')
  // "582\ 394": the spaced numeral, with a narrow no-break space, told apart from 582,394
  expect(mn.textContent).toBe('582\u202f394')
})

test('one right, one wrong twice: the HIGH feedback prints 1/2', async () => {
  const { answer, shownFeedback, next, submit } = await openReview()

  await answer(Q1.wrong[0])
  expect(shownFeedback()).toBe('incorrect')
  await answer(Q1.right)
  expect(shownFeedback()).toBe('correct')
  await next()

  await answer(Q2.wrong[0])
  await answer(Q2.wrong[1])
  expect(shownFeedback()).toBe('incorrectFinal')

  const feedback = await submit()
  expect(feedback).toContain('You got 1/2 questions right.')
  expect(feedback).toContain('Awesome work!')
})

test('right straight away ends the question (adaptive item, completionStatus): 2/2', async () => {
  const { item, answer, shownFeedback, next, submit } = await openReview()

  await answer(Q1.right)
  expect(shownFeedback()).toBe('correct')
  // the item set completionStatus to completed: its session is over, so a later click changes nothing
  const q1 = item()!
  const value = (id: string) => q1.variables?.find(v => v.identifier === id)?.value
  q1.querySelector<HTMLElement>(`qti-simple-choice[identifier="${Q1.wrong[0]}"]`)!.click()
  expect(value('RESPONSE')).toBe(Q1.right)
  await next()
  expect([value('SCORE'), value('numAttempts')]).toEqual(['1', '1'])

  await answer(Q2.right)
  const feedback = await submit()
  expect(feedback).toContain('You got 2/2 questions right.')
  expect(feedback).toContain('Awesome work!')
})

test('all wrong: the LOW feedback prints 0/2', async () => {
  const { answer, next, submit } = await openReview()

  await answer(Q1.wrong[0])
  await answer(Q1.wrong[1])
  await next()
  await answer(Q2.wrong[0])
  await answer(Q2.wrong[1])

  const feedback = await submit()
  expect(feedback).toContain('You got 0/2 questions right.')
  expect(feedback).toContain("Don't worry, you've got this!")
})
