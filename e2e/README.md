# Our Wikiwijs pages against the official players

The same script is played in the official Wikiwijs Toetsen player and in our page; after every step everything on screen is compared.

| Command | What it does |
| --- | --- |
| `pnpm test:e2e` | our pages against the recording of the official players (offline, about 2 minutes) |
| `pnpm test:e2e:live` | both players in their own window, compared live; also checks that the recording still holds |
| `pnpm test:e2e:record` | record the official players again |
| `pnpm exec playwright show-report` | the last run: per mode a table of the differences, and after a live run both screens of every step |

Live runs send every answer to Kennisnet's server: use them now and then, not on every change.

The screenshots in both pages' `AFWIJKINGEN.md` (`examples/wikiwijs-*/verschillen/`) are the attachments of one live formative run, cropped to the question and saved as WebP. Replace them when a difference in `differences.ts` changes.

## What was code at Wikiwijs, and what it is here

"QTI" is a setting the page adds to the package as it loads; "stamp" is an expression in a `<test-stamp>` template.

| What the player does | Here | Compared as |
| --- | --- | --- |
| Check as often as you like, never an empty answer | QTI: `max-attempts="0"`, `allow-skipping="false"`, `validate-responses="true"`; `<test-end-attempt>` | `buttons.check` |
| Toets: one attempt, no scores before hand-in | QTI: `submission-mode="simultaneous"`, `max-attempts="1"`; `<test-submit>` | `marks`, `alert`, `list` |
| Right, partly, wrong: alert and icon | stamp: `score` against `maxScore` | `alert`, `list` |
| A changed answer must be checked again | page script: `item.data.dirty` | `alert`, `marks`, `buttons.next`, `list` |
| Volgende waits for Nakijken (oefentoets) | stamp marker and CSS `:has()` | `buttons.next` |
| Nakijken goes once the answer is right | stamp marker and CSS `:has()` | `buttons.check` |
| The list opens question by question | stamp: `?disabled` on `<test-item-link>`; toets: page script `item.data.seen` | `list` |
| Toets: a dot for every question passed | stamp over `item.data.seen` | `list` |
| Vorige on question 1 goes to Start; Start then has Volgende | stamp and page CSS (`data-started`) | `buttons`, `page` |
| Toets inleveren asks first | `<dialog>` around `<test-submit>` | the step itself |
| The candidate grades the open question | QTI: `external-scored="human"`; page script: `setOutcomes` | `buttons.grade…`, `marks` |
| Toets: nothing else opens until it is graded and handed in again | stamp marker and CSS; page script `item.data.finished` | `buttons`, `list` |
| Answer model | `view="scorer"` on `<qti-test>` | `answerModel` |
| Marks and the right answer | corrections package: `showCandidateCorrection`, scorer view, `correctResponseMode: 'full'` | `marks`, `answerKey` |
| Review is locked | toets: QTI, handing in the simultaneous part closes its items; oefentoets: page script, `disabled` on the item (qti-components cannot close an individual part yet, Q-60) | `locked` |
| Result: percentage and points | stamp: `reduce` over `score` and `maxScore` | `result` |

## Not compared

- More than one open question: this package has one. Wikiwijs then has "Volgende open vraag nakijken"; our page does not.
- A reload halfway: `tests/Wikiwijs*.test.ts` checks our page only.
- The narrow layout with the dropdown (under 1536px).
- Colours and spacing: what is said and what can be clicked is compared, not how it is painted.
- Item feedback (`qti-feedback-*`): compared, but this package has none.
- The switch "Toon antwoorden": only in Wikiwijs's preview for teachers; the spec checks that neither player shows it here.
- Scoring by a server: Wikiwijs sends answers to its backend, our page scores with the item's own response processing.
