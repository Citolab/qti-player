import { afterEach, expect, test } from 'vitest'
import { pause } from './pause'
import { closeFrame, openPage, until } from './frame'

/**
 * The examen page places the reading texts in a column of its own (qc-item-stimulus-place, qti-components next.85): a tab per text,
 * the text of the question the candidate works in to the front. The items keep their own column for the text empty and hidden.
 */

afterEach(closeFrame)

const OPGAVE_19_B2 = 'RES-e416d1f9-83b9-49b7-b92b-8021b531c037' // two texts: Nutella (B1-007) and the water bottles (C1-007)

test('examen: the texts of an opgave stand in their own column, a tab each, and not in the questions', async () => {
  const { doc } = await openPage(`examples/examen/index.html#/${OPGAVE_19_B2}`)
  const container = () => doc.querySelector('test-container')!.shadowRoot!
  await until(() => doc.querySelectorAll('#texts qti-assessment-stimulus').length === 2, 'the two texts of 19-B2 are not in the column', 20000)

  const tabs = [...doc.querySelectorAll<HTMLButtonElement>('#text-tabs [role="tab"]')]
  expect(tabs.map(t => t.textContent)).toEqual(['Tekst 1', 'Tekst 2'])
  expect(tabs.map(t => t.getAttribute('aria-selected'))).toEqual(['true', 'false'])
  const panels = [...doc.querySelectorAll<HTMLElement>('#texts [role="tabpanel"]')]
  expect(panels.map(p => p.hidden)).toEqual([false, true])
  expect(panels[0].textContent).toContain('All About Nutella')

  // the questions keep no text; their empty text column takes no room
  const slots = [...container().querySelectorAll<HTMLElement>('.qti-shared-stimulus[data-stimulus-idref]')]
  expect(slots.length).toBeGreaterThan(0)
  for (const slot of slots) {
    expect(slot.childElementCount).toBe(0)
    expect(slot.parentElement!.getBoundingClientRect().width).toBe(0)
  }

  await pause()
  tabs[1].click()
  expect(panels.map(p => p.hidden)).toEqual([true, false])
  expect(panels[1].textContent).toContain('A look under the cap')
})

test('examen: working in a question brings its text to the front', async () => {
  const { doc } = await openPage(`examples/examen/index.html#/${OPGAVE_19_B2}`)
  const container = () => doc.querySelector('test-container')!.shadowRoot!
  await until(() => doc.querySelectorAll('#texts qti-assessment-stimulus').length === 2, 'the two texts of 19-B2 are not in the column', 20000)
  const selected = () => [...doc.querySelectorAll('#text-tabs [role="tab"]')].map(t => t.getAttribute('aria-selected'))
  expect(selected()).toEqual(['true', 'false'])

  // a question on the second text (the water bottles)
  const item = [...container().querySelectorAll<HTMLElement>('qti-assessment-item')].find(i => i.querySelector('[data-stimulus-idref*="C1-007"]'))!
  const choice = await until(() => item.querySelector<HTMLElement>('qti-simple-choice'), 'the question has no choice')
  await pause()
  choice.click()
  await until(() => selected()[1] === 'true', 'the text of the question did not come to the front')
})

test('examen: an opgave without texts shows no text column', async () => {
  const { doc } = await openPage('examples/examen/index.html')
  await until(() => doc.querySelector('test-container')!.shadowRoot?.querySelector('qti-assessment-item'), 'examen shows no item')
  expect(doc.querySelector('#texts')!.childElementCount).toBe(0)
  expect(doc.querySelector<HTMLElement>('aside[aria-label="Teksten"]')!.getBoundingClientRect().height).toBe(0)
})
