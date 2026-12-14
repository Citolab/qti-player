import { afterEach, expect, test } from 'vitest'
import { pause } from './pause'
import { closeFrame, openPage, until, type QtiTest } from './frame'

/**
 * The cookbook: the shell with its toolbar, and every example as a page of its own.
 */

afterEach(closeFrame)

const examples = ['formatief', 'facet', 'vraagtypen', 'adaptief-toets', 'adaptief-item', 'rekenen', 'examen', 'examenkompas', 'wikiwijs-formative', 'wikiwijs-summative', 'peilinglezen', 'classroomready', 'minimal', 'tijd']

test('the shell shows an example per tab', async () => {
  const { doc } = await openPage('index.html#/rekenen', '#examples a')
  const frame = () => doc.querySelector('iframe')!
  const tabs = () => [...doc.querySelectorAll('#examples a')] as HTMLAnchorElement[]

  expect(tabs().map(a => a.dataset.id)).toEqual(examples)
  expect(tabs().find(a => a.getAttribute('aria-current') === 'page')?.dataset.id).toBe('rekenen')
  await until(() => frame().src.endsWith('examples/rekenen/index.html'), 'rekenen did not load')

  await pause()
  tabs().find(a => a.dataset.id === 'examen')!.click()
  await until(() => frame().src.endsWith('examples/examen/index.html'), 'the examen tab did not load its example')
  expect(tabs().find(a => a.getAttribute('aria-current') === 'page')?.dataset.id).toBe('examen')
})

test.each(examples)('%s: opens with the first item or section on screen, in its own theme', async id => {
  const { doc } = await openPage(`examples/${id}/index.html`)
  const container = () => doc.querySelector('test-container')!.shadowRoot
  await until(() => container()?.querySelector('qti-assessment-item'), `${id} shows no item`)

  // every example brings its own theme: the tokens its theme.css sets on <html data-qti-theme>
  const html = doc.documentElement
  expect(html.dataset.qtiTheme).toBeTruthy()
  // minimal loads no theme at all (no item.css); the others bring item.css, which arrives with the module imports and may land after the first item
  if (id !== 'minimal') await until(() => getComputedStyle(html).getPropertyValue('--qti-color-primary') !== '', `${id} has no theme`)

  // every example checks the browser first; the test's Chromium has it all, so no banner
  const check = doc.querySelector<HTMLElement & { status: string }>('test-feature-support-check')
  expect(check, `${id} has no feature check`).toBeTruthy()
  expect(check!.status).toBe('supported')
  expect(check!.getBoundingClientRect().height).toBe(0)
})

// The attempt counter reads the attempts allowed from the stamp's activeItem.sessionControl.maxAttempts (0 is unlimited); adaptief-item
// shows no maximum, because QTI ignores max-attempts for its adaptive steps
test.each([
  ['formatief', 'Poging 0 van 2'],
  ['rekenen', 'Poging 0 van 3'],
  ['adaptief-toets', 'Poging 0 van 1'],
  ['adaptief-item', 'Poging 0'],
])('%s: the attempt counter shows the attempts allowed', async (id, counter) => {
  const { doc } = await openPage(`examples/${id}/index.html`)
  await until(() => doc.querySelector('test-container')!.shadowRoot?.querySelector('qti-assessment-item'), `${id} shows no item`)
  const text = await until(
    () => Array.from(doc.querySelectorAll('test-stamp span'), s => s.textContent!.replace(/\s+/g, ' ').trim()).find(t => t.startsWith('Poging')),
    `${id} has no attempt counter`
  )
  expect(text).toBe(counter)
})

test('rekenen: a wrong sum gets a tip, the right one is scored', async () => {
  const { doc } = await openPage('examples/rekenen/index.html')
  const item = () => doc.querySelector('test-container')!.shadowRoot!.querySelector('qti-assessment-item') as
    | (HTMLElement & { variables: { identifier: string; value: unknown }[] })
    | null
  const variable = (id: string) => item()?.variables?.find(v => v.identifier === id)?.value
  const check = async () => {
    await until(() => !doc.querySelector('test-end-attempt')!.hasAttribute('disabled'), 'Nakijken stays disabled')
    await pause()
    ;(doc.querySelector('test-end-attempt') as HTMLElement).click()
  }
  /** Type into the text entry, as a candidate does. */
  const type = async (value: string) => {
    const input = await until(() => item()?.querySelector('qti-text-entry-interaction')?.shadowRoot?.querySelector('input'), 'no text entry')
    await pause()
    input.value = value
    for (const type of ['input', 'change']) input.dispatchEvent(new Event(type, { bubbles: true, composed: true }))
  }

  await type('80')
  await check()
  await until(() => variable('FEEDBACK') === 'HINT', 'no tip after a wrong answer')
  expect(Number(variable('SCORE'))).toBe(0)

  await type('85')
  await check()
  await until(() => variable('FEEDBACK') === 'GOED', 'the right answer is not recognised')
  expect(Number(variable('SCORE'))).toBe(1)
})

test('examen: three opgaven, handing in shows the overview', async () => {
  const { doc } = await openPage('examples/examen/index.html')
  await until(() => doc.querySelectorAll('test-section-link').length === 3, 'the opgaven are not listed')
  // hand-in gives an attempt only to the items the candidate opened (qti-components submitTestPart): wait until the first opgave is on screen
  await until(() => doc.querySelector('test-container')!.shadowRoot?.querySelector('qti-assessment-item'), 'the first opgave is not on screen')

  const dialog = doc.querySelector('#results') as HTMLDialogElement
  ;(Array.from(doc.querySelectorAll('button')).find(b => b.textContent?.includes('Inleveren')) as HTMLElement).click()
  await until(() => dialog.open, 'the results did not open')
  // nothing is answered yet: the overview lists the questions of the opened opgave, all "niet ingevuld"
  await until(() => dialog.querySelectorAll('tbody tr').length > 0, 'no overview in the dialog')
  expect(dialog.querySelector('tbody')!.textContent).toContain('niet ingevuld')

  // a simultaneous part holds its scores until it is submitted: no scores yet, the dialog offers to hand in
  expect(dialog.querySelector('h2')!.textContent).toBe('Inleveren')
  expect(dialog.textContent).not.toContain('helemaal goed')
  ;(dialog.querySelector('test-submit') as HTMLElement).click()
  await until(() => dialog.querySelector('h2')!.textContent === 'Ingeleverd', 'handing in did not show the scores')
  expect(dialog.textContent).toContain('helemaal goed')
  expect(dialog.querySelector('test-submit')).toBeNull()
})

test('facet: a link in the address bar opens that item directly (start-at)', async () => {
  const { frame } = await openPage('examples/facet/index.html#/ITEM004-TEST')
  const win = frame.contentWindow!
  await until(() => win.location.hash === '#/ITEM004-TEST' && (frame.contentDocument!.querySelector('qti-test') as unknown as QtiTest).state?.session.navItemRefId === 'ITEM004-TEST', 'the linked item did not open')
})

test('minimal: the package list loads another test through src on qti-test', async () => {
  const { doc } = await openPage('examples/minimal/index.html')
  const firstItem = () =>
    doc.querySelector('test-container')?.shadowRoot?.querySelector('qti-assessment-item')?.getAttribute('identifier')
  const before = await until(firstItem, 'minimal shows no item')

  const select = doc.querySelector('select') as HTMLSelectElement
  select.value = '../../adaptief-toets/AssessmentTest.xml'
  select.dispatchEvent(new Event('change'))

  await until(() => firstItem() === 'INTRO', `still on ${before}, not the adaptief-toets test`)
  expect(doc.querySelector('qti-test')!.getAttribute('src')).toBe('../../adaptief-toets/AssessmentTest.xml')
})
