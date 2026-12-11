import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { Locator, Page, TestInfo } from '@playwright/test'
import { expectOneLanguage } from './checks'

const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..')

/**
 * Evidence screenshot (evidence-protocol): with ENGLMS_TASK=T-Mx.y set, writes
 * evidence/<task>/<dir>/<project>/<name>.png (`dir` defaults to `screenshots`; the implementer's screen-and-state set
 * uses `impl`); without it, does nothing. `mask` hides one-time secrets (a temporary password, T-M2.5) behind a box.
 * T-M3.11 (DEC-218, DEC-220), in every run: guard (A) rejects a name that does not end in `-vi` or `-en`; the name is
 * recorded in ENGLMS_SHOT_LOG (set by playwright.config.ts) for guard (B), the pair check in support/global-teardown.ts, and the
 * screen is checked to be in that language (expectOneLanguage).
 */
export async function evidenceShot(
  page: Page,
  testInfo: TestInfo,
  name: string,
  dir = 'screenshots',
  mask: Locator[] = [],
) {
  if (!/-(vi|en)$/.test(name)) throw new Error(`evidence shot names must end in -vi or -en (got: ${name})`)
  const log = process.env.ENGLMS_SHOT_LOG
  if (log) appendFileSync(log, `${relative(REPO_ROOT, testInfo.file)}\t${testInfo.project.name}\t${name}\n`)
  // AC5: the screen is in the shot's language (no string of the other language's catalogues).
  await expectOneLanguage(page, name.endsWith('-vi') ? 'vi' : 'en')
  const task = process.env.ENGLMS_TASK
  if (!task) return
  if (!/^T-[A-Za-z0-9.]+$/.test(task)) throw new Error(`ENGLMS_TASK must look like T-M1.6 (got: ${task})`)
  const file = join(REPO_ROOT, 'evidence', task, dir, testInfo.project.name, `${name}.png`)
  mkdirSync(dirname(file), { recursive: true })
  await page.screenshot({ path: file, fullPage: true, mask })
}

/**
 * Evidence record (measurements, step counts): with ENGLMS_TASK set, writes
 * evidence/<task>/records/<project>/<name>.json; always attaches the data to the Playwright report.
 */
export async function evidenceRecord(testInfo: TestInfo, name: string, data: unknown) {
  const body = JSON.stringify(data, null, 2)
  await testInfo.attach(name, { body, contentType: 'application/json' })
  const task = process.env.ENGLMS_TASK
  if (!task) return
  if (!/^T-[A-Za-z0-9.]+$/.test(task)) throw new Error(`ENGLMS_TASK must look like T-M1.6 (got: ${task})`)
  const file = join(REPO_ROOT, 'evidence', task, 'records', testInfo.project.name, `${name}.json`)
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, `${body}\n`)
}

/**
 * Guard (B) exemptions: shot names (without `-vi`/`-en`) that need no partner in the other language (their language cannot
 * matter, or a development-only screen). One line each with its reason; the QA+UX reviewer reviews this list (T-M3.11).
 */
export const PAIR_EXEMPTIONS: Readonly<Record<string, string>> = {
  // The /dev/ui component gallery is development-only (not in the packaged build): its test is skipped in the gate and CI,
  // so these names are recorded only in a run against the dev server (E2E_BASE_URL :5173). The components it shows are
  // checked in English where the product uses them (tutor-drawer-open, student-more-open, *-account-open -en shots).
  'devui-entries': 'dev-only /dev/ui gallery, not shipped; its components are checked in en on the shell screens',
  'devui-sheet-start-open': 'dev-only /dev/ui gallery, not shipped; the start sheet is checked in en as tutor-drawer-open',
  'devui-sheet-bottom-open': 'dev-only /dev/ui gallery, not shipped; the bottom sheet is checked in en as student-more-open',
  'devui-popover-open': 'dev-only /dev/ui gallery, not shipped; the popover is checked in en as *-account-open',
}

/** Options that run a subset of the suite (or a repeat of one): the pair check is skipped for them. */
const PARTIAL_FLAGS = /^(-g|--grep|--grep-invert|--shard|--last-failed|--only-changed|--repeat-each|-x|--max-failures|--list|--test-list|--test-list-invert)$/
/** Options whose value may follow as the next argument (`--workers 4`). */
const VALUE_FLAGS = /^(-g|--grep|--grep-invert|--shard|--repeat-each|--max-failures|--project|-j|--workers|--reporter|--retries|--timeout|--global-timeout|-c|--config|--output|--trace|--test-list|--test-list-invert|--only-changed|--tsconfig|--update-source-method|--ui-host|--ui-port)$/
// -u / --update-snapshots take an optional value: only one of these words is read as its value (QA-2)
const SNAPSHOT_MODES = /^(all|changed|missing|none)$/

/**
 * Why `playwright test <args>` is a filtered or partial run (a spec path, `--grep`, `--repeat-each`…), or null for a full
 * run (projects, workers, reporters and other options keep it full; an unknown option counts as full, so the check runs).
 */
export function partialRunReason(args: readonly string[]): string | null {
  for (let i = 0; i < args.length; i++) {
    const arg = args[i]!
    const flag = arg.split('=')[0]!
    if (PARTIAL_FLAGS.test(flag)) return `filtered or partial run (${arg})`
    if (!arg.startsWith('-')) return `filtered or partial run (spec filter ${arg})`
    if (!arg.includes('=') && VALUE_FLAGS.test(flag)) i++
    else if (/^(-u|--update-snapshots)$/.test(arg) && SNAPSHOT_MODES.test(args[i + 1] ?? '')) i++
  }
  return null
}

/**
 * Guard (B): the unpaired shots among the names requested in one run (ENGLMS_SHOT_LOG lines `<spec>\t<project>\t<name>`):
 * each project that requests `X-vi` also requests `X-en` and the reverse, unless `X` is exempt. Paired per project, not per
 * spec: a shot file is per project, whatever the spec (students-account.spec.ts holds en states of students-profile.spec.ts).
 */
export function unpairedShots(lines: readonly string[], exemptions: Readonly<Record<string, string>> = PAIR_EXEMPTIONS) {
  const seen = new Map<string, { langs: Set<string>; specs: Set<string> }>()
  for (const line of lines) {
    if (!line) continue
    const match = /^([^\t]+)\t([^\t]+)\t(.+)-(vi|en)$/.exec(line)
    if (!match) throw new Error(`evidence pair check: unreadable shot record "${line}"`)
    const [, spec, project, base, lang] = match as unknown as [string, string, string, string, string]
    if (Object.hasOwn(exemptions, base)) continue
    const key = `[${project}] ${base}`
    const entry = seen.get(key) ?? { langs: new Set(), specs: new Set() }
    seen.set(key, entry)
    entry.langs.add(lang)
    entry.specs.add(spec)
  }
  return [...seen]
    .filter(([, { langs }]) => langs.size < 2)
    .map(([key, { langs, specs }]) => {
      const lang = [...langs][0]
      return `${key}-${lang} has no -${lang === 'vi' ? 'en' : 'vi'} partner (${[...specs].join(', ')})`
    })
}

/**
 * Guard (B) for one run: skips a filtered or partial run with a logged reason; otherwise throws on an unpaired shot, and
 * fails closed when the run recorded no shot names (the log is missing or empty).
 */
export function checkEvidencePairs(args: readonly string[], log: string | undefined, print = console.log) {
  const partial = partialRunReason(args)
  if (partial) {
    print(`evidence pair check: skipped, ${partial}`)
    return
  }
  if (!log || !existsSync(log)) throw new Error('evidence pair check: no shot names were recorded in this full run (ENGLMS_SHOT_LOG)')
  const lines = readFileSync(log, 'utf8').split('\n').filter(Boolean)
  if (lines.length === 0) throw new Error('evidence pair check: no shot names were recorded in this full run')
  const unpaired = unpairedShots(lines)
  if (unpaired.length) throw new Error(`evidence pair check: ${unpaired.length} unpaired shot(s) (DEC-218, DEC-220):\n${unpaired.join('\n')}`)
  print(`evidence pair check: ${lines.length} shots requested, every one paired in vi and en`)
}
