import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import type { Observation } from './player'
import type { Mode } from './script'

/** The official Wikiwijs players on Kennisnet's demonstration test, and our two pages on the same test. */
export const OFFICIAL = (mode: Mode) => `https://toetsen.wikiwijs.nl/player/4f19076e-9bb1-5886-b549-50e7da41163d/${mode}`
export const OURS = (mode: Mode) => `/examples/wikiwijs-${mode}/index.html`

/** What the official player showed after every step, by step name. */
export type Recording = Record<string, Observation>

const file = (mode: Mode) => fileURLToPath(new URL(`recorded/${mode}.json`, import.meta.url))
export const readRecording = (mode: Mode): Recording => (existsSync(file(mode)) ? JSON.parse(readFileSync(file(mode), 'utf8')) : {})
export const writeRecording = (mode: Mode, recording: Recording) => writeFileSync(file(mode), `${JSON.stringify(recording, null, 1)}\n`)

/** An observation as a flat list of facts, `buttons.next: on`, so that two can be compared fact by fact. */
export function facts(value: unknown, path = ''): Record<string, string> {
  if (value && typeof value === 'object')
    return Object.assign({}, ...Object.entries(value).map(([key, inner]) => facts(inner, path ? `${path}.${key}` : key)))
  return { [path]: String(value) }
}

export interface Difference {
  step: string
  fact: string
  official: string
  ours: string
}

export function compare(step: string, official: Observation, ours: Observation): Difference[] {
  const [a, b] = [facts(official), facts(ours)]
  return [...new Set([...Object.keys(a), ...Object.keys(b)])]
    .filter(fact => (a[fact] ?? '') !== (b[fact] ?? ''))
    .map(fact => ({ step, fact, official: a[fact] ?? '', ours: b[fact] ?? '' }))
}

export interface Compared {
  step: string
  differences: Difference[]
}

/** A run as a table: every step, and what differed. */
export function report(mode: Mode, compared: Compared[]) {
  const rows = compared.flatMap(({ step, differences }) =>
    differences.length
      ? differences.map(({ fact, official, ours }) => `| ${step} | ${fact} | ${official || '–'} | ${ours || '–'} |`)
      : [`| ${step} | the same | | |`],
  )
  return [`# ${mode}`, '', '| step | fact | official | ours |', '| --- | --- | --- | --- |', ...rows, ''].join('\n')
}
