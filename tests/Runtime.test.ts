import { afterEach, expect, test } from 'vitest'
import { closeFrame, openPage, until } from './frame'

/** "Wat staat er nu aan?" in every About dialog: the settings of the test in the DOM, not those of the package file. */

afterEach(closeFrame)

const examples = ['formatief', 'facet', 'vraagtypen', 'adaptief-toets', 'adaptief-item', 'rekenen', 'examen', 'examenkompas', 'peilinglezen', 'classroomready', 'minimal', 'tijd', 'wikiwijs-formative', 'wikiwijs-summative']

/** What the list says, per element: `{ '<qti-test>': { navigate: 'item' }, … }`. */
const settings = (doc: Document) =>
  Object.fromEntries(
    [...doc.querySelectorAll('#runtime > li')].map(block => [
      block.querySelector('code')?.textContent,
      Object.fromEntries([...block.querySelectorAll('ul > li')].map(row => [...row.children].map(cell => cell.textContent!))),
    ]),
  ) as Record<string, Record<string, string>>

const part = (doc: Document) => Object.entries(settings(doc)).find(([element]) => /^<qti-test-part[^:]*>$/.test(element))?.[1]

test.each(examples)('%s: lists what the test in the DOM is set to', async id => {
  const { doc } = await openPage(`examples/${id}/index.html`)
  await until(() => part(doc), 'no settings')

  const testPart = doc.querySelector('test-container')!.shadowRoot!.querySelector('qti-test-part')!
  const control = testPart.querySelector(':scope > qti-item-session-control')
  const shown = part(doc)!
  expect(settings(doc)['<qti-test>'].navigate).toBe(doc.querySelector('qti-test')!.getAttribute('navigate'))
  expect(shown['navigation-mode']).toBe(testPart.getAttribute('navigation-mode'))
  expect(shown['submission-mode']).toBe(testPart.getAttribute('submission-mode'))
  for (const name of ['max-attempts', 'show-feedback', 'allow-review', 'show-solution', 'allow-skipping', 'validate-responses']) {
    if (control?.hasAttribute(name)) expect(shown[name], name).toBe(control.getAttribute(name))
    else expect(shown[name], name).toMatch(/ \((standaard|default)\)$/)
  }
})

test('formatief: the values, set and not set', async () => {
  const { doc } = await openPage('examples/formatief/index.html')
  await until(() => part(doc), 'no settings')
  expect(part(doc)).toEqual({
    'navigation-mode': 'linear',
    'submission-mode': 'individual',
    'max-attempts': '2',
    'show-feedback': 'true',
    'allow-review': 'true (standaard)',
    'show-solution': 'false (standaard)',
    'allow-skipping': 'false',
    'validate-responses': 'true',
  })
})

test('tijd: shows the time limit the page adds, which is not in the package', async () => {
  const { doc } = await openPage('examples/tijd/index.html')
  await until(() => part(doc), 'no settings')
  const limits = Object.entries(settings(doc)).find(([element]) => element.endsWith('qti-time-limits'))
  expect(limits?.[1]['max-time']).toBe('120')
})

test('wikiwijs: shows what the page makes of the package, which is linear and sets nothing', async () => {
  const formative = await openPage('examples/wikiwijs-formative/index.html')
  await until(() => part(formative.doc), 'no settings')
  expect(part(formative.doc)).toMatchObject({ 'navigation-mode': 'nonlinear', 'submission-mode': 'individual', 'max-attempts': '0', 'allow-skipping': 'false', 'validate-responses': 'true' })
  closeFrame()
  const summative = await openPage('examples/wikiwijs-summative/index.html')
  await until(() => part(summative.doc), 'no settings')
  expect(part(summative.doc)).toMatchObject({ 'navigation-mode': 'nonlinear', 'submission-mode': 'simultaneous', 'max-attempts': '1' })
})

test('minimal: another package brings its own settings', async () => {
  const { doc } = await openPage('examples/minimal/index.html')
  await until(() => part(doc)?.['submission-mode'] === 'individual', 'no settings')
  const select = doc.querySelector('select') as HTMLSelectElement
  select.value = '../../sessie/summative.xml'
  select.dispatchEvent(new Event('change'))
  await until(() => part(doc)?.['submission-mode'] === 'simultaneous', 'the settings are still those of the first test')
  expect(part(doc)!['max-attempts']).toBe('1')
})

test('the script is the same in every page, apart from the language', async () => {
  const scripts = await Promise.all(
    examples.map(async id => {
      const html = await (await fetch(new URL(`examples/${id}/index.html`, document.baseURI))).text()
      const script = new DOMParser().parseFromString(html, 'text/html').querySelector('#about script')
      return script!.textContent!.replace(/\s+/g, ' ').replace('(default)', '(standaard)')
    }),
  )
  expect(new Set(scripts).size).toBe(1)
})
