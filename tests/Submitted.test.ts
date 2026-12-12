import { afterEach, expect, test } from 'vitest'
import { closeFrame, openPage, until } from './frame'

/**
 * The examenkompas page on what the library now does for it. A simultaneous part is handed in as a whole:
 * `activeTestpart.submitted` says so in a template, so the page can show it after Inleveren (qti-components #558).
 * The scorer view hides declarations and empty rubric blocks itself (qti-components #541, #542), so the page adds no rules for them.
 */

afterEach(closeFrame)

test('examenkompas: handing in the simultaneous part makes the stamp say it is submitted', async () => {
  const { doc } = await openPage('examples/examenkompas/index.html')
  const container = () => doc.querySelector('test-container')!.shadowRoot
  await until(() => container()?.querySelector('qti-assessment-item'), 'examenkompas shows no item')

  const says = (text: string) => [...doc.querySelectorAll('span')].some(span => span.textContent?.trim() === text)
  expect(says('Nog niet ingeleverd')).toBe(true)

  ;(doc.querySelector('test-submit') as HTMLElement).click()
  await until(() => says('Ingeleverd'), 'handing in did not make the stamp say the part is submitted')
  expect(says('Nog niet ingeleverd')).toBe(false)
})

test('examenkompas: the scorer view shows no declarations and no space for an empty rubric block', async () => {
  // ITM-32gbg9 is an open question: an outcome declaration with view="scorer", an empty scoring rubric block and one with content
  const { doc } = await openPage('examples/examenkompas/index.html#/ITM-32gbg9')
  const item = () => doc.querySelector('test-container')!.shadowRoot?.querySelector('qti-assessment-item')
  await until(() => item()?.querySelector('#qtiAspectInhoudRubricBlock'), 'ITM-32gbg9 is not shown')
  ;(doc.querySelector('test-view-toggle') as HTMLElement).click()
  const filled = item()!.querySelector<HTMLElement>('#qtiAspectInhoudRubricBlock')!
  await until(() => filled.offsetHeight > 0, 'the scorer view does not show the correctievoorschrift')

  const win = doc.defaultView!
  const declarations = [...item()!.querySelectorAll('qti-outcome-declaration')]
  expect(declarations.length).toBeGreaterThan(0)
  expect(declarations.filter(d => win.getComputedStyle(d).display !== 'none'), 'a declaration is shown').toEqual([])
  expect(item()!.querySelector<HTMLElement>('#qtiScoringRubricBlock')!.offsetHeight, 'the empty rubric block takes space').toBe(0)
})
