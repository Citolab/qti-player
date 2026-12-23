import { expect, type Locator, type Page, type Request } from 'playwright/test'

/**
 * One way to drive and read a Wikiwijs player, whether the URL is the official one (Angular, qti-components 7) or our example page
 * (qti-components 10). The question is the same QTI in both (same element names, item, response and choice identifiers), so
 * everything inside it is shared. Only where the controls are, and how they look when they are off, differs (`official`).
 */

/** The test's items in the order the candidate gets them: ITEM017 comes tenth. */
export const ITEMS = [
  'ITEM001', 'ITEM002', 'ITEM003', 'ITEM004', 'ITEM005', 'ITEM006', 'ITEM007', 'ITEM008', 'ITEM009', 'ITEM017',
  'ITEM010', 'ITEM011', 'ITEM012', 'ITEM013', 'ITEM014', 'ITEM015', 'ITEM016',
]

export type Answer = Record<string, string | string[]>

/** The right answer per item, per response. ITEM005 is the open question. */
export const RIGHT: Record<string, Answer> = {
  ITEM001: { RESPONSE: 'choice3' },
  ITEM002: { RESPONSE: ['choice1', 'choice2', 'choice4'] },
  ITEM003: { RESPONSE: 'refractie' },
  ITEM004: { RESPONSE: '44' },
  ITEM005: { RESPONSE: 'Zon en wind vullen elkaar aan.' },
  ITEM006: { RESPONSE: 'choice_hoger', RESPONSE2: 'choice2_lager' },
  ITEM007: { RESPONSE: ['left_vermogen right_watt', 'left_druk right_pascal', 'left_frequentie right_hertz'] },
  ITEM008: { RESPONSE: ['left_diamond right_ggs', 'left_harari right_sapiens', 'left_arendt right_thc'] },
  ITEM009: { RESPONSE: ['enzym biologie', 'mitochondrion biologie', 'isotoop scheikunde', 'katalysator scheikunde', 'molmassa scheikunde'] },
  ITEM017: { RESPONSE: ['left_auto right_brandstof', 'left_trein right_elektriciteit', 'left_fiets right_spierkracht'] },
  ITEM010: { RESPONSE: ['evenaar juist', 'helium juist', 'pluto onjuist'] },
  ITEM011: { RESPONSE1: ['ht_door'], RESPONSE2: ['ht_analyse'], RESPONSE3: ['ht_flexibiliteit'] },
  ITEM012: { RESPONSE: ['ht_onderzocht', 'ht_verving'] },
  ITEM013: { RESPONSE: ['step_hypothese', 'step_data', 'step_conclusies'] },
  ITEM014: { RESPONSE: ['num_1', 'num_sqrt2', 'num_pi'] },
  ITEM015: { RESPONSE: ['ht_zuur gap_low', 'ht_basisch gap_high'] },
  ITEM016: { RESPONSE: ['191 393'] },
}

/** A control as the candidate meets it: usable, there but not usable, or not there. */
export type ControlState = 'on' | 'off' | 'absent'

/** The buttons of a player, by the words on them: both players use the same. */
export const BUTTONS = {
  start: 'Starten',
  check: 'Nakijken',
  previous: 'Vorige',
  next: 'Volgende',
  handIn: 'Toets inleveren',
  toResult: 'Naar resultaat',
  gradeRight: 'Helemaal juist',
  gradePartly: 'Deels juist',
  gradeWrong: 'Helemaal onjuist',
} as const
export type Button = keyof typeof BUTTONS

/** Everything the candidate sees and can do at one moment, in words that are the same for both players. */
export interface Observation {
  page: string
  buttons: Record<Button, ControlState>
  /** The question takes no answer any more. */
  locked: boolean
  /** The alert: its kind and its text. */
  alert: string
  /** Feedback of the item itself (feedback blocks, a feedback dialog). */
  feedback: string
  /** The verdict per choice, dragged answer, table cell or field. */
  marks: Record<string, string>
  /** The right answer, shown per response: a filled-in copy of the question, or a word or area at the place itself. */
  answerKey: Record<string, string>
  /** The answer model: the rubric block for the scorer. */
  answerModel: boolean
  /** Wikiwijs's switch "Toon antwoorden"; only its preview for teachers has it. */
  showAnswersSwitch: ControlState
  /** The question list: what each entry says (open, answered, correct, partial, incorrect), whether it opens, and which is current. */
  list: Record<string, string>
  /** The result page: percentage and points. */
  result: string
}

export class Player {
  private loading = 0

  private constructor(
    readonly page: Page,
    readonly official: boolean,
  ) {
    // The official player fetches each question and has every answer scored by its server: what is on screen counts once that is done
    const counts = (request: Request) => /\/responses$|\/serve\//.test(request.url())
    page.on('request', request => counts(request) && this.loading++)
    for (const event of ['requestfinished', 'requestfailed'] as const) page.on(event as 'requestfinished', request => counts(request) && this.loading--)
  }

  /** Open a player by its URL; the page itself tells which of the two it is. */
  static async open(page: Page, url: string, official: boolean) {
    const player = new Player(page, official)
    await page.goto(url)
    await player.button('start').waitFor()
    return player
  }

  /** The part of the page with the question and the buttons, and the question list beside it. */
  private get main() {
    return this.official ? this.page.locator('player-page wt-main') : this.page.locator('.only-start, .only-item, .only-resultaat')
  }

  private get list() {
    return this.official ? this.page.locator('player-item-nav-sidebar') : this.page.locator('aside nav')
  }

  /** The button with these words that is on screen. */
  button(name: Button) {
    const label = BUTTONS[name]
    // the grades are radio buttons in a label on our page, buttons on Wikiwijs
    const tags = 'button, label.grade, test-item-link, test-prev, test-next, test-end-attempt, test-submit'
    // a test button of qti-components is an element around its own button: the outermost is the control
    return this.main.locator(tags).filter({ hasText: new RegExp(`^\\s*${label}\\s*$`) }).locator('visible=true').first()
  }

  /** The question on screen. */
  get item() {
    return this.page.locator('test-container qti-assessment-item')
  }

  async start() {
    await this.button('start').click()
    await this.shows('ITEM001')
  }

  /** Wait until this question is on screen. */
  async shows(id: string) {
    await this.page.locator(`test-container qti-assessment-item-ref[identifier="${id}"] qti-item-body`).locator('visible=true').waitFor()
  }

  async press(name: Button) {
    await this.button(name).click()
  }

  /** Open an entry of the question list: `Start`, `Resultaat` or a question. */
  async openFromList(entry: string) {
    const number = ITEMS.indexOf(entry) + 1
    const entries = this.list.locator('button, test-item-link').filter({ hasText: number ? new RegExp(`^\\s*${number}\\s*Vraag`) : entry })
    await entries.first().click()
    if (number) await this.shows(entry)
  }

  /** Give an answer, every kind with the candidate's own clicks, keys and drags. */
  async answer(id: string, answers: Answer = RIGHT[id]) {
    for (const [response, value] of Object.entries(answers)) {
      const interaction = this.item.locator(`[response-identifier="${response}"]`).first()
      const name = await interaction.evaluate(el => el.localName)
      const values = [value].flat()
      // a click or drag that missed would make every later step compare something else
      const given = (...expected: string[]) =>
        expect
          .poll(async () => {
            const response = await interaction.evaluate(el => [(el as Element & { response: unknown }).response ?? []].flat().join(','))
            return expected.filter(one => !`,${response},`.includes(`,${one},`))
          }, `${id} ${response}: not answered`)
          .toEqual([])
      const part = (identifier: string) => interaction.locator(`[identifier="${identifier}"]`).first()
      switch (name) {
        case 'qti-choice-interaction':
        case 'qti-hottext-interaction':
          for (const choice of values) await part(choice).click()
          break
        case 'qti-text-entry-interaction':
        case 'qti-extended-text-interaction': {
          const field = interaction.locator('input, textarea')
          await field.fill(values[0])
          // the answer counts once the candidate leaves the field
          await field.blur()
          break
        }
        case 'qti-inline-choice-interaction':
          await interaction.locator('button[part~="trigger"]').click()
          await part(values[0]).click()
          break
        case 'qti-select-point-interaction': {
          const [x, y] = values[0].split(' ').map(Number)
          await interaction.locator('img').click({ position: { x, y } })
          break
        }
        case 'qti-order-interaction':
          for (const [place, choice] of values.entries()) {
            await this.drag(part(choice), part(`droplist${place}`))
            await given(choice)
          }
          break
        default:
          // match and gap match: pairs, dragged, or chosen in a table
          for (const pair of values) {
            const [from, to] = pair.split(' ')
            if (await interaction.evaluate(el => el.matches('.qti-match-tabular'))) await interaction.locator(`input[value="${pair}"]`).click()
            else await this.drag(part(from), part(to))
            await given(pair)
          }
      }
      if (name !== 'qti-select-point-interaction') await given(...values)
    }
  }

  private async drag(from: Locator, to: Locator) {
    await to.scrollIntoViewIfNeeded()
    // earlier answers move the next ones, with an animation in between
    const source = await this.still(from)
    const target = await this.still(to)
    const { mouse } = this.page
    // by the handle: on a picture the browser would start a drag of its own
    await mouse.move(source.x + 9, source.y + source.height / 2)
    await mouse.down()
    // a match target has its label on top and the place to drop below it
    const [x, y] = [target.x + target.width / 2, target.y + target.height * 0.75]
    await mouse.move(x, y, { steps: 12 })
    // rest above the target, as a person does: qti-components 7 takes a moment to see which target the answer is over
    for (const step of [1, 2, 3]) {
      await this.page.waitForTimeout(80)
      await mouse.move(x + (step % 2), y)
    }
    await mouse.up()
  }

  /** Where it is, once it has stopped moving. */
  private async still(control: Locator) {
    let last = ''
    let same = 0
    for (;;) {
      const now = await control.boundingBox()
      same = now && JSON.stringify(now) === last ? same + 1 : 0
      if (now && same === 4) return now
      last = JSON.stringify(now)
      await this.page.waitForTimeout(50)
    }
  }

  /** Toets inleveren: the player asks whether the candidate is sure, and the answer is yes. */
  async handIn() {
    await this.press('handIn')
    const dialog = this.page.getByRole('dialog')
    await expect(dialog).toContainText('Weet je zeker dat je de toets wilt inleveren?')
    await dialog.getByText('Toets inleveren', { exact: true }).last().click()
  }

  /** Missing or hidden, disabled, or taking no click: the two players switch controls off in different ways. */
  async state(control: Locator): Promise<ControlState> {
    if ((await control.count()) === 0) return 'absent'
    return control.evaluate(el =>
      el.matches(':disabled, [disabled], [aria-disabled="true"]') || getComputedStyle(el).pointerEvents === 'none' ? 'off' : 'on',
    )
  }

  /** What is on screen once it has stopped changing: nothing is loading and two looks in a row are the same. */
  async settled(): Promise<Observation> {
    let last = ''
    let same = 0
    const end = Date.now() + 20_000
    while (Date.now() < end) {
      const now = this.loading > 0 ? '' : JSON.stringify(await this.observe().catch(() => null))
      same = now && now !== 'null' && now === last ? same + 1 : 0
      if (same >= 2) return JSON.parse(now)
      last = now
      await this.page.waitForTimeout(150)
    }
    throw new Error(`The page keeps changing: ${last}`)
  }

  async observe(): Promise<Observation> {
    const buttons = {} as Record<Button, ControlState>
    for (const name of Object.keys(BUTTONS) as Button[]) buttons[name] = await this.state(this.button(name))
    const onItem = (await this.item.locator('visible=true').count()) > 0
    const item = onItem ? await this.item.first().evaluate(readItem) : { id: '', locked: false, marks: {}, answerKey: {}, answerModel: false, feedback: '' }
    const list = await this.list.evaluate(readList)
    const result = (await this.main.locator('visible=true').allInnerTexts()).join(' ').replace(/\s+/g, ' ')
    const { id, ...rest } = item
    return {
      page: onItem ? id : (Object.entries(list).find(([, entry]) => entry.endsWith('current'))?.[0] ?? '?'),
      buttons,
      ...rest,
      alert: await this.alert(),
      showAnswersSwitch: await this.state(this.page.getByLabel('Toon antwoorden').locator('visible=true').first()),
      list,
      result: onItem ? '' : (result.match(/(\d+) ?%.*?([\d,.]+) van de ([\d,.]+) punten/)?.slice(1).join(' | ') ?? ''),
    }
  }

  private async alert() {
    const alerts = this.main.locator('[role="alert"].alert').locator('visible=true')
    const found = await alerts.evaluateAll(els => els.map(el => [[...el.classList].find(name => name.startsWith('alert-')) ?? '', (el as HTMLElement).innerText]))
    const kinds: Record<string, string> = { 'alert-success': 'right', 'alert-warning': 'partly', 'alert-danger': 'wrong' }
    return found.map(([kind, text]) => `${kinds[kind] ?? 'info'}: ${text.replace(/\s+/g, ' ').trim()}`).join(' / ')
  }
}

/**
 * The question on screen (runs in the page). A dropped answer can be a copy inside a shadow root. qti-components 7 writes the states
 * with a `--` prefix, and Wikiwijs marks its open question with a class and its map with a part.
 */
function readItem(item: Element) {
  const has = (el: Element, state: string) => [`:state(${state})`, `:state(--${state})`].some(selector => el.matches(selector))
  const token = (el: Element, name: string) => el.part.contains(name) || (el.localName === 'qti-extended-text-interaction' && el.classList.contains(name))
  const verdicts: [string, string[]][] = [
    ['partial', ['candidate-partially-correct', 'candidate-partial', 'partiallyCorrect']],
    ['incorrect', ['candidate-incorrect', 'incorrect']],
    ['correct', ['candidate-correct', 'correct']],
  ]
  const COPY = '.full-correct-response'
  const onScreen = (el: Element) => (el as HTMLElement).checkVisibility({ visibilityProperty: true }) && (el as HTMLElement).innerText?.trim()

  const read = (root: Element | ShadowRoot): [string, string][] =>
    [...root.children].flatMap((el): [string, string][] => {
      if (el.matches(COPY)) return []
      const inside = [...(el.shadowRoot ? read(el.shadowRoot) : []), ...read(el)]
      if (inside.length) return inside
      // the badge beside an answer repeats its verdict
      if (el.part.contains('correction') || el.part.contains('control-mark')) return []
      const cell = el.part.contains('control') && el.getAttribute('role')?.match(/radio|checkbox/)
      const name = el.part.contains('point')
        ? 'point'
        : cell
          ? `cell ${[...(el.getRootNode() as ShadowRoot).querySelectorAll('[part~="control"][role]')].indexOf(el) + 1}`
          : (el.getAttribute('identifier') ?? el.getAttribute('response-identifier'))
      const verdict = verdicts.find(([, names]) => names.some(state => has(el, state) || token(el, state)))?.[0]
      return name && verdict ? [[name, verdict]] : []
    })

  const words = (value: unknown) => [value ?? []].flat().join(',').split(',').filter(Boolean)
  const key: [string, string][] = []
  const interactions = [...item.querySelectorAll<HTMLElement & { response: unknown; disabled: boolean }>('[response-identifier]')].filter(el => !el.closest(COPY))
  for (const el of interactions) {
    const id = el.getAttribute('response-identifier')!
    const copy = el.nextElementSibling?.matches(COPY) ? (el.nextElementSibling.querySelector('[response-identifier]') as typeof el) : null
    if (copy) {
      const values = words(copy.response)
      key.push([id, `copy: ${(el.localName.includes('order') ? values : values.sort()).join(', ')}`])
    }
    const options = [...el.querySelectorAll('.correct-option')].map(option => {
      const text = option.textContent!.trim()
      const word = [...el.querySelectorAll('qti-gap-text')].find(gapText => gapText.textContent!.trim() === text)
      return `${word?.getAttribute('identifier') ?? text} ${option.previousElementSibling?.getAttribute('identifier')}`
    })
    if (options.length) key.push([id, `in place: ${options.sort().join(', ')}`])
    const areas = [...(el.shadowRoot?.querySelectorAll('[data-coord]') ?? [])].map(area => area.getAttribute('data-coord'))
    if (areas.length) key.push([id, `in place: area ${areas.join(', ')}`])
  }
  return {
    id: item.closest('qti-assessment-item-ref')?.getAttribute('identifier') ?? '',
    locked: interactions.length > 0 && interactions.every(el => el.disabled),
    marks: Object.fromEntries(read(item).sort(([a], [b]) => a.localeCompare(b))),
    answerKey: Object.fromEntries(key),
    answerModel: [...item.querySelectorAll('qti-rubric-block[view~="scorer"]')].some(onScreen),
    feedback: [...item.querySelectorAll('qti-feedback-block, qti-feedback-inline, qti-modal-feedback')].filter(onScreen).map(el => (el as HTMLElement).innerText.replace(/\s+/g, ' ').trim()).join(' / '),
  }
}

/** The question list (runs in the page): `Start`, the numbers and `Resultaat`, each with its status, whether it opens, and which is current. */
function readList(list: Element) {
  const official: [string, string][] = [['text-success', 'correct'], ['text-warning', 'partial'], ['text-danger', 'incorrect'], ['text-error', 'incorrect'], ['text-muted', 'open']]
  const ours: [string, string][] = [['bi-check-circle-fill', 'correct'], ['bi-dash-circle-fill', 'partial'], ['bi-x-circle-fill', 'incorrect'], ['bi-circle-fill', 'answered'], ['bi-circle', 'open']]
  return Object.fromEntries(
    [...list.querySelectorAll('button, test-item-link')]
      .filter(el => (el as HTMLElement).checkVisibility())
      .map(el => {
        const text = el.textContent!.replace(/\s+/g, '')
        const icon = el.querySelector('ng-palet-icon, i')
        const known = icon && [...(icon.localName === 'i' ? ours : official)].find(([name]) => icon.classList.contains(name))?.[1]
        // Wikiwijs gives an answered question a dot without a colour class
        const status = !icon ? '' : (known ?? (icon.localName === 'i' ? 'unknown' : 'answered'))
        const off = el.matches(':disabled, [disabled], [aria-disabled="true"]') || getComputedStyle(el).pointerEvents === 'none'
        const view = document.documentElement.dataset.view
        const current = el.matches('.item-active') || (view === 'item' ? el.matches('.is-active') : !!view && el.matches(`.nav-${view}`))
        return [text.replace('Vraag', ''), [status, off ? 'off' : 'on', current ? 'current' : ''].filter(Boolean).join(' ')]
      }),
  )
}
