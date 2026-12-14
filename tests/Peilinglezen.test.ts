import { afterEach, expect, test } from 'vitest'
import { pause } from './pause'
import { closeFrame, openPage, until } from './frame'

/**
 * The Peiling leesvaardigheid page: a section per text, and the page places the text itself in a column left of the questions
 * (qc-item-stimulus-place, qti-components next.85). The questions keep no place for the text; the flag is a test-bookmark.
 */

afterEach(closeFrame)

const open = async (hash = '') => {
  const { doc } = await openPage(`examples/peilinglezen/index.html${hash}`)
  const container = () => doc.querySelector('test-container')!.shadowRoot
  const items = () => [...(container()?.querySelectorAll('qti-assessment-item') ?? [])]
  const column = doc.querySelector<HTMLElement>('#tekst')!
  const tab = (n: number) => [...doc.querySelectorAll<HTMLButtonElement>('nav[aria-label="Teksten"] button')].find(b => b.textContent?.trim() === `Tekst ${n}`)!
  return { doc, container, items, column, tab }
}

test('peilinglezen: the text stands once in its own column, beside all its questions', async () => {
  const { container, items, column } = await open()
  await until(() => items().length === 3 && column.querySelector('qti-assessment-stimulus'), 'the first text and its three questions are not shown')

  // one text, outside the test container, in the item's language; none of it inside the questions
  expect(column.querySelectorAll('qti-assessment-stimulus')).toHaveLength(1)
  expect(column.textContent).toContain('De kat van niemand')
  expect(column.querySelector('qti-assessment-stimulus')!.getAttribute('xml:lang') ?? column.querySelector('qti-assessment-stimulus')!.getAttribute('lang')).toMatch(/^nl/)
  expect(container()!.textContent).not.toContain('Elke ochtend zat er een grijze kat')

  // the picture of the text (../Image/kat.svg, relative to the text) loads
  const img = column.querySelector('img')!
  await until(() => img.complete && img.naturalWidth > 0, `the picture did not load: ${img.src}`)
  expect(img.src).toMatch(/peilinglezen\/Image\/kat\.svg$/)
})

test('peilinglezen: Tekst 2 replaces the text and the questions', async () => {
  const { items, column, tab } = await open()
  await until(() => column.textContent?.includes('De kat van niemand'), 'the first text is not shown')

  await pause()
  tab(2).click()
  await until(() => column.textContent?.includes('Een nieuw fietsenhok') && items().length === 2, 'Tekst 2 did not open')
  expect(column.querySelectorAll('qti-assessment-stimulus')).toHaveLength(1)
  expect(column.textContent).not.toContain('De kat van niemand')
  expect(tab(2).getAttribute('aria-current')).toBe('step')
})

test('peilinglezen: every question shows its number, counted through the booklet (item.index)', async () => {
  const { container, items, column, tab } = await open()
  const numbers = () => [...(container()?.querySelectorAll('.nr') ?? [])].map(nr => nr.textContent?.replace(/\s+/g, ' ').trim())
  await until(() => items().length === 3 && numbers().length === 3, 'the first text shows no question numbers')
  expect(numbers()).toEqual(['Vraag 1', 'Vraag 2', 'Vraag 3'])

  await pause()
  tab(2).click()
  await until(() => column.textContent?.includes('Een nieuw fietsenhok') && numbers().join() === 'Vraag 4,Vraag 5', `Tekst 2 does not go on with 4 and 5: ${numbers()}`)
})

test('peilinglezen: a link opens that text', async () => {
  const { items, column } = await open('#/SEC-TEKST-BRIEF')
  await until(() => column.textContent?.includes('Brief aan de burgemeester') && items().length === 3, 'the link did not open the third text')
})

test('peilinglezen: a flag on a question shows on the tab of its text', async () => {
  const { doc, container, column } = await open()
  await until(() => column.querySelector('qti-assessment-stimulus') && container()?.querySelector('test-bookmark'), 'no question with a flag')
  const flagged = () => doc.querySelector('nav[aria-label="Teksten"] [aria-label="met vraag om later te bekijken"]')
  expect(flagged()).toBeNull()

  await pause()
  ;(container()!.querySelector('test-bookmark') as HTMLElement).click()
  await until(() => flagged(), 'the tab shows no flag')
})

test('peilinglezen: Afronden counts what is still open, and asks before handing in an unfinished booklet', async () => {
  const { doc, column } = await open()
  await until(() => column.querySelector('qti-assessment-stimulus'), 'the first text is not shown')
  const dialog = doc.querySelector<HTMLDialogElement>('#results')!
  const visible = (el: Element | null) => !!el && (el as HTMLElement).offsetParent !== null

  await pause()
  ;[...doc.querySelectorAll('button')].find(b => b.textContent?.trim() === 'Afronden')!.click()
  await until(() => dialog.textContent?.includes('Let op: nog 8 vragen niet beantwoord.'), 'the overview does not count the open questions')
  expect(dialog.textContent).toContain('Nog 3')
  expect(dialog.textContent).toContain('Nog 2')

  // not finished: first Toch inleveren, then Weet je het zeker? with Ja, inleveren
  const sure = dialog.querySelector('test-submit.sure')!
  expect(visible(sure)).toBe(false)
  await pause()
  ;[...dialog.querySelectorAll('label')].find(l => l.textContent?.trim() === 'Toch inleveren')!.click()
  await until(() => visible(sure), 'Toch inleveren does not ask again')

  await pause()
  ;(sure as HTMLElement).click()
  await until(() => dialog.textContent?.includes('Ingeleverd. Bedankt!'), 'handing in did not finish the booklet')
})
