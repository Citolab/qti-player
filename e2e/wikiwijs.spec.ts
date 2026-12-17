import { expect, test, type Page, type TestInfo } from 'playwright/test'
import { explains, KNOWN } from './differences'
import { Player } from './player'
import { SCRIPT, type Mode } from './script'
import { compare, OFFICIAL, OURS, readRecording, report, writeRecording, type Compared, type Recording } from './wikiwijs'

/**
 * Our two Wikiwijs pages do what the official Wikiwijs Toetsen players do. The same script (script.ts) is played in both, and after
 * every step everything on screen is compared: the buttons, the question list, the alert, the marks, the answer key, the lock, the
 * result. What differs on purpose is in differences.ts. The report of a run: `pnpm exec playwright show-report`.
 */
for (const mode of Object.keys(SCRIPT) as Mode[]) {
  test(`${mode}: our page plays like the official one`, async ({ page, browser, viewport }, info) => {
    const live = info.project.name === 'live'
    const recording = readRecording(mode)
    const ours = await Player.open(page, OURS(mode), false)
    const theirs = live ? await Player.open(await browser.newPage({ viewport }), OFFICIAL(mode), true) : undefined

    const today: Recording = {}
    const compared: Compared[] = []
    for (const step of SCRIPT[mode]) {
      await test.step(step.name, async () => {
        await Promise.all([step.do(ours), theirs && step.do(theirs)])
        const [mine, official] = await Promise.all([ours.settled(), theirs?.settled() ?? recording[step.name]])
        expect(official, `"${step.name}" is not recorded: pnpm test:e2e:record`).toBeDefined()
        today[step.name] = official
        compared.push({ step: step.name, differences: compare(step.name, official, mine) })
        if (theirs) await sideBySide(info, step.name, theirs.page, page)
      })
    }

    const differences = compared.flatMap(({ differences }) => differences)
    const unexplained = differences.filter(difference => !KNOWN.some(known => explains(known, mode, difference)))
    await info.attach(`differences ${mode}`, { body: report(mode, compared), contentType: 'text/markdown' })

    if (live && process.env.RECORD) writeRecording(mode, today)
    // the official player of today against the recording: a change there is news, not a mistake of ours
    else if (live) expect.soft(today, 'the official player changed since the recording (pnpm test:e2e:record)').toEqual(recording)

    expect.soft(unexplained, 'differs from the official player').toEqual([])
    const gone = KNOWN.filter(known => (known.mode ?? mode) === mode && !differences.some(difference => explains(known, mode, difference)))
    expect.soft(gone.map(({ why }) => why), 'in differences.ts, but no longer different').toEqual([])
  })
}

/** Both screens of a step, as two attachments under the same name. */
async function sideBySide(info: TestInfo, step: string, official: Page, ours: Page) {
  await info.attach(`${step} (official)`, { body: await official.screenshot(), contentType: 'image/png' })
  await info.attach(`${step} (ours)`, { body: await ours.screenshot(), contentType: 'image/png' })
}
