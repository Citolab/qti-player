import { afterEach, expect, test } from 'vitest'
import { pause } from './pause'
import { closeFrame, openPage, until } from './frame'

/**
 * The vraagtypen example shows an item's feedback block in a dialog, but only for a check the candidate just made (Nakijken);
 * feedback that comes back with a restored session stays in the card.
 */

const PAGE = 'examples/vraagtypen/index.html'
const ITEM = 'ITEM001-TEST'
let reloaded: HTMLIFrameElement | undefined

afterEach(() => {
  closeFrame()
  reloaded?.remove()
  reloaded = undefined
})

/** The page's parts the test reads, in the document `doc`. */
function parts(doc: Document) {
  const ref = () => doc.querySelector('test-container')?.shadowRoot?.querySelector<HTMLElement>(`qti-assessment-item-ref[identifier="${ITEM}"]`)
  const item = () => ref()?.querySelector<HTMLElement>('qti-assessment-item')
  return { ref, item, dialog: doc.querySelector('#feedback') as HTMLDialogElement }
}

/** Load the page again in a new frame, keeping sessionStorage (openPage clears it), so the page restores its saved session. */
async function reload() {
  closeFrame()
  reloaded = document.createElement('iframe')
  reloaded.style.cssText = 'width: 1200px; height: 900px'
  reloaded.src = new URL(PAGE, document.baseURI).href
  document.body.append(reloaded)
  return until(() => reloaded!.contentDocument?.querySelector('qti-test') && reloaded!.contentDocument, `${PAGE} did not load again`)
}

test('vraagtypen: Nakijken shows the feedback in a dialog; a restored session does not', async () => {
  const { doc } = await openPage(PAGE)
  const page = parts(doc)
  await until(() => page.item()?.querySelector('qti-simple-choice'), `${ITEM} shows no choices`)

  // The candidate picks the right answer (koolstofdioxide) and checks it: the feedback opens in the dialog
  await pause()
  page.item()!.querySelector<HTMLElement>('qti-simple-choice[identifier="B"]')!.click()
  const nakijken = await until(() => page.ref()?.querySelector<HTMLElement>('test-end-attempt:not([disabled])'), 'Nakijken not available')
  await pause()
  nakijken.click()
  await until(() => page.dialog.open, 'Nakijken did not open the feedback dialog')
  expect(page.dialog.dataset.result).toBe('goed')
  page.dialog.close()

  // The page reloads from the saved session: the checked item shows its feedback in the card, and no dialog opens
  const again = parts(await reload())
  await until(() => again.item()?.querySelector('qti-feedback-block.qti-feedback-correct')?.checkVisibility(), 'the restored feedback is not in the card')
  await new Promise(resolve => setTimeout(resolve, 1500))
  expect(again.dialog.open, 'a restored session opened the dialog').toBe(false)
})
