import { afterEach, expect, test } from 'vitest'
import { closeFrame, openPage, until } from './frame'

/**
 * A simultaneous part is handed in as a whole: `activeTestpart.submitted` says so in a template, so the page
 * can show it after Inleveren (qti-components #558).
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
