import { afterEach, expect, test } from 'vitest'
import { pause } from './pause'
import { closeFrame, openPage, settle, until, type QtiTest } from './frame'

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

test('Opslag wissen clears local and session storage and starts the example afresh', async () => {
  const { doc } = await openPage('index.html#/formatief', '#examples a')
  const page = () => doc.querySelector('iframe')!.contentDocument
  const started = () => until(() => page()?.querySelector('test-container')?.shadowRoot?.querySelector('qti-assessment-item'), 'formatief shows no item')
  await started()
  const before = page()
  await until(() => sessionStorage.getItem('formatief'), 'formatief saved no state')
  localStorage.setItem('left-over', 'x')
  sessionStorage.setItem('left-over', 'x')

  await pause()
  doc.querySelector<HTMLButtonElement>('#clear')!.click()
  await until(() => page() !== before && page()?.querySelector('qti-test'), 'the example did not load again')
  await started()
  expect(localStorage.getItem('left-over')).toBeNull()
  expect(sessionStorage.getItem('left-over')).toBeNull()
  expect(doc.defaultView!.location.hash).toBe('#/formatief')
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
  await until(() => doc.querySelector('.optimal-badge'), 'nothing says the maximum is reached')
  expect(doc.querySelector('test-end-attempt')).toBeNull()
  await until(() => (item() as HTMLElement & { disabled?: boolean }).disabled, 'the question is not locked')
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

test.each(['formative', 'summative'])('minimal: sessie/%s opens all nine questions, the PCI included', async name => {
  const { doc } = await openPage('examples/minimal/index.html')
  const player = doc.querySelector('qti-test') as unknown as QtiTest & HTMLElement
  const root = () => doc.querySelector('test-container')?.shadowRoot
  const item = () => root()?.querySelector('qti-assessment-item')?.getAttribute('identifier')

  const select = doc.querySelector('select') as HTMLSelectElement
  select.value = `../../sessie/${name}.xml`
  select.dispatchEvent(new Event('change'))

  for (const id of ['keuze', 'dropdown', 'tekst', 'matrix', 'gatentekst', 'volgorde', 'punt', 'open', 'teller']) {
    if (id !== 'keuze') (doc.querySelector('test-next') as HTMLElement).click()
    await until(() => item() === id, `${id} did not open, still on ${item()}`)
  }

  const pci = () => root()?.querySelector('qti-portable-custom-interaction iframe') as HTMLIFrameElement | null
  const plus = await until(() => pci()?.contentDocument?.querySelector<HTMLButtonElement>('[aria-label="Eén meer"]'), 'the PCI did not load')
  plus!.click()
  expect(pci()!.contentDocument!.querySelector('output')!.textContent).toBe('1')
  expect(player.getAttribute('src')).toBe(`../../sessie/${name}.xml`)
})

test.each([
  ['no answer', {}, { dropdown: 'Niet goed', punt: 'Niet goed', open: 'geen antwoord' }],
  ['the right answers', {
    keuze: { RESPONSE: 'choice2' },
    dropdown: { RESPONSE: 'choice_hoger', RESPONSE2: 'choice2_lager' },
    tekst: { RESPONSE: 'Breking' },
    matrix: { RESPONSE: ['evenaar juist', 'helium juist', 'pluto onjuist'] },
    gatentekst: { RESPONSE: ['ht_zuur gap_low', 'ht_basisch gap_high'] },
    volgorde: { RESPONSE: ['step_hypothese', 'step_data', 'step_conclusies'] },
    punt: { RESPONSE: '191 393' },
    open: { RESPONSE: 'Zon en wind vullen elkaar aan.' },
    teller: { RESPONSE: '6' },
  }, { keuze: 'Goed!', dropdown: 'Goed!', tekst: 'Goed!', matrix: 'Goed!', gatentekst: 'Goed!', volgorde: 'Goed!', punt: 'Goed!', open: 'Een docent beoordeelt het', teller: 'Goed!' }],
  ['partly right answers', {
    dropdown: { RESPONSE: 'choice_hoger', RESPONSE2: 'choice2_hoger' },
    matrix: { RESPONSE: ['evenaar juist', 'helium onjuist', 'pluto onjuist'] },
    gatentekst: { RESPONSE: ['ht_zuur gap_low'] },
  }, { dropdown: 'Deels goed', matrix: 'Deels goed', gatentekst: 'Deels goed' }],
] as [string, Record<string, Record<string, string | string[]>>, Record<string, string>][])('minimal: sessie/formative, %s: Nakijken shows the feedback of the question and closes it', async (_, answers, feedback) => {
  const { doc } = await openPage('examples/minimal/index.html')
  type Item = HTMLElement & { disabled: boolean }
  type Interaction = HTMLElement & { response: string | string[]; updateComplete: Promise<unknown>; saveResponse(value: string | string[]): void }
  const player = doc.querySelector('qti-test') as unknown as HTMLElement & { navigateTo(type: 'item', id: string): void }
  const item = () => doc.querySelector('test-container')?.shadowRoot?.querySelector<Item>('qti-assessment-item')
  /** Nakijken stands under the question itself, from the page's <template item-ref>. */
  const check = () => item()?.parentNode?.querySelector<HTMLElement>('test-end-attempt') ?? null
  const select = doc.querySelector('select') as HTMLSelectElement
  select.value = '../../sessie/formative.xml'
  select.dispatchEvent(new Event('change'))
  await until(() => item()?.getAttribute('identifier') === 'keuze', 'the sessie test did not open')

  /** The feedback the candidate sees: a block in the question, or the open dialog. */
  const shown = () => [...item()!.querySelectorAll<HTMLElement>('qti-feedback-block, qti-modal-feedback')]
    .filter(f => (f.localName === 'qti-modal-feedback' ? f.shadowRoot?.querySelector('dialog')?.open : f.checkVisibility() && f.offsetHeight > 0))
    .map(f => f.textContent!.trim())

  for (const [id, text] of Object.entries(feedback)) {
    if (item()?.getAttribute('identifier') !== id) player.navigateTo('item', id)
    await until(() => item()?.getAttribute('identifier') === id && check(), `${id} did not open`)
    expect(shown(), `${id}: nothing before Nakijken`).toEqual([])
    // through the interaction, as the candidate's own input goes: the item then checks whether the answer is valid
    for (const [response, value] of Object.entries(answers[id] ?? {})) {
      const interaction = item()!.querySelector<Interaction>(`[response-identifier="${response}"]`)!
      interaction.response = value
      await interaction.updateComplete
      interaction.saveResponse(value)
    }
    await until(() => check()?.hasAttribute('disabled') === false, `${id}: Nakijken stays disabled`)
    check()!.click()
    await settle(() => expect(shown(), id).toEqual([expect.stringContaining(text)]))
    await settle(() => expect(item()!.disabled, `${id}: its one attempt is used`).toBe(true))
    expect(check()!.hasAttribute('disabled')).toBe(true)
  }
})

test('minimal: sessie/formative: Nakijken waits for a valid answer, and an invalid one uses no attempt', async () => {
  const { doc } = await openPage('examples/minimal/index.html')
  type Item = HTMLElement & { disabled: boolean; variables: { identifier: string; value: unknown }[] }
  const item = () => doc.querySelector('test-container')?.shadowRoot?.querySelector<Item>('qti-assessment-item')
  const check = () => item()?.parentNode?.querySelector<HTMLElement>('test-end-attempt') ?? null
  const attempts = () => Number(item()!.variables.find(v => v.identifier === 'numAttempts')!.value)
  const select = doc.querySelector('select') as HTMLSelectElement
  select.value = '../../sessie/formative.xml'
  select.dispatchEvent(new Event('change'))

  // keuze asks for at least one choice (min-choices="1")
  await until(() => item()?.getAttribute('identifier') === 'keuze' && item()!.variables && check()?.hasAttribute('disabled'), 'Nakijken is not held on an empty keuze')
  check()!.click()
  expect(attempts()).toBe(0)
  expect(item()!.disabled).not.toBe(true)

  item()!.querySelector<HTMLElement>('qti-simple-choice')!.click()
  await until(() => check()?.hasAttribute('disabled') === false, 'Nakijken stays held on a valid answer')
  check()!.click()
  await settle(() => expect(attempts()).toBe(1))
  await settle(() => expect(item()!.disabled).toBe(true))
})

test.each(['formatief', 'minimal'])('%s: the werkwoordspelling test holds Nakijken and Volgende until there is an answer', async id => {
  const { doc } = await openPage(`examples/${id}/index.html`)
  type Item = HTMLElement & { disabled: boolean; variables: { identifier: string; value: unknown }[] }
  const root = () => doc.querySelector('test-container')?.shadowRoot
  const item = () => root()?.querySelector<Item>('qti-assessment-item')
  /** Nakijken stands under the question in minimal, and in a stamp in formatief. */
  const check = () => root()?.querySelector<HTMLElement>('test-end-attempt') ?? doc.querySelector('test-stamp')?.shadowRoot?.querySelector<HTMLElement>('test-end-attempt') ?? doc.querySelector<HTMLElement>('test-end-attempt')
  const held = (control: Element | null | undefined) => control?.hasAttribute('disabled')
  const attempts = () => Number(item()!.variables.find(v => v.identifier === 'numAttempts')!.value)

  await until(() => item()?.variables && held(check()), 'Nakijken is not held on an empty answer')
  expect(held(doc.querySelector('test-next'))).toBe(true)
  check()!.click()
  expect(attempts()).toBe(0)

  item()!.querySelector<HTMLElement>('qti-simple-choice')!.click()
  await until(() => held(check()) === false, 'Nakijken stays held on an answer')
  expect(held(doc.querySelector('test-next'))).toBe(false)
  check()!.click()
  await settle(() => expect(attempts()).toBe(1))
  expect(item()!.disabled, 'one attempt is left').not.toBe(true)
})

/** The maximum reached: a badge instead of Nakijken and a locked question, so a later choice cannot lower the score. */
test('formatief: the right answer shows that the maximum is reached and locks the question', async () => {
  const { doc } = await openPage('examples/formatief/index.html')
  type Item = HTMLElement & { disabled: boolean; identifier: string; variables: { identifier: string; value: unknown }[] }
  const item = () => doc.querySelector('test-container')?.shadowRoot?.querySelector<Item>('qti-assessment-item')
  const value = (id: string) => Number(item()!.variables.find(v => v.identifier === id)?.value)
  const choice = (id: string) => item()!.querySelector<HTMLElement>(`qti-simple-choice[identifier="${id}"]`)!
  const button = () => doc.querySelector<HTMLElement>('test-end-attempt')
  const badge = () => doc.querySelector('.optimal-badge')
  const check = async () => {
    await until(() => button()?.hasAttribute('disabled') === false, 'Nakijken stays held')
    await pause()
    button()!.click()
  }

  // wrong first: Nakijken stays, for the second attempt
  await until(() => item()?.variables, 'no item')
  choice('A').click()
  await check()
  await settle(() => expect(value('numAttempts')).toBe(1))
  expect(button()).not.toBeNull()
  expect(badge()).toBeNull()
  expect(item()!.disabled).not.toBe(true)

  // a fresh start, right straight away: one attempt is left, but there is nothing to improve
  closeFrame()
  const again = await openPage('examples/formatief/index.html')
  const doc2 = again.doc
  const item2 = () => doc2.querySelector('test-container')?.shadowRoot?.querySelector<Item>('qti-assessment-item')
  await until(() => item2()?.variables, 'no item')
  item2()!.querySelector<HTMLElement>('qti-simple-choice[identifier="C"]')!.click()
  await until(() => doc2.querySelector('test-end-attempt')?.hasAttribute('disabled') === false, 'Nakijken stays held')
  await pause()
  doc2.querySelector<HTMLElement>('test-end-attempt')!.click()
  await until(() => doc2.querySelector('.optimal-badge'), 'nothing says the maximum is reached')
  expect(doc2.querySelector('.optimal-badge')!.textContent).toContain('het maximum is behaald')
  expect(doc2.querySelector('test-end-attempt')).toBeNull()
  await until(() => item2()!.disabled, 'the question is not locked')

  // another choice is refused, and Volgende keeps the score; the next question is open
  item2()!.querySelector<HTMLElement>('qti-simple-choice[identifier="A"]')!.click()
  await pause()
  doc2.querySelector<HTMLElement>('test-next')!.click()
  await until(() => item2()?.identifier === 'ITEM002' && item2()!.variables, 'Volgende did not go on')
  const state = (doc2.querySelector('qti-test') as unknown as { state: { test: { items: { identifier: string; variables: { identifier: string; value: unknown }[] }[] } } }).state
  const saved = state.test.items.find(i => i.identifier === 'PERSOONSVORM')!.variables
  expect(Number(saved.find(v => v.identifier === 'SCORE')!.value)).toBe(1)
  expect(saved.find(v => v.identifier === 'RESPONSE')!.value).toBe('C')
  expect(item2()!.disabled).not.toBe(true)
  await until(() => doc2.querySelector('test-end-attempt'), 'no Nakijken on the next question')
})

test('minimal: sessie/formative: an empty answer to a question without a minimum is valid, so Nakijken is open', async () => {
  const { doc } = await openPage('examples/minimal/index.html')
  type Item = HTMLElement & { variables: { identifier: string; value: unknown }[] }
  const item = () => doc.querySelector('test-container')?.shadowRoot?.querySelector<Item>('qti-assessment-item')
  const check = () => item()?.parentNode?.querySelector<HTMLElement>('test-end-attempt') ?? null
  const select = doc.querySelector('select') as HTMLSelectElement
  select.value = '../../sessie/formative.xml'
  select.dispatchEvent(new Event('change'))
  await until(() => item()?.getAttribute('identifier') === 'keuze' && item()!.variables, 'keuze is not on screen')

  const qtiTest = doc.querySelector('qti-test') as HTMLElement & { navigateTo(type: string, id: string): void }
  for (const id of ['tekst', 'matrix', 'gatentekst', 'teller']) {
    qtiTest.navigateTo('item', id)
    await until(() => item()?.getAttribute('identifier') === id && item()!.variables, `${id} is not on screen`)
    await until(() => check()?.hasAttribute('disabled') === false, `${id}: Nakijken is held on an empty answer`)
  }
})

test('minimal: sessie/formative: Inleveren closes every question of the individual part, the ones not opened too', async () => {
  const { doc } = await openPage('examples/minimal/index.html')
  const item = () => doc.querySelector('test-container')!.shadowRoot?.querySelector<HTMLElement & { disabled?: boolean }>('qti-assessment-item')
  await until(item, 'minimal shows no item')
  const select = doc.querySelector('select')!
  select.value = '../../sessie/formative.xml'
  select.dispatchEvent(new Event('change'))
  await until(() => item()?.getAttribute('identifier') === 'keuze', 'keuze did not open')
  expect(item()!.disabled, 'open before Inleveren').toBeFalsy()

  await pause()
  ;(doc.querySelector('test-submit') as HTMLElement).click()
  await until(() => item()!.disabled, 'the question on screen did not close')
  const qti = doc.querySelector('qti-test') as QtiTest & { navigateTo(type: 'item', id: string): void }
  for (const id of ['tekst', 'teller']) {
    qti.navigateTo('item', id)
    await until(() => item()?.getAttribute('identifier') === id && item()!.disabled, `${id} is not closed`)
  }
})
