import { rmSync } from 'node:fs'
import { checkEvidencePairs } from './evidence'

/**
 * Guard (B) (T-M3.11): after the run, the pair check over the shot names this run requested (ENGLMS_SHOT_LOG); the runner's
 * own arguments tell a full run from a filtered or partial one.
 */
export default function globalTeardown() {
  const log = process.env.ENGLMS_SHOT_LOG
  try {
    const at = process.argv.indexOf('test')
    // Fails closed: without the runner's `test` command line, a full run cannot be told from a partial one.
    if (at < 0) throw new Error(`evidence pair check: no "test" command in the runner's arguments (${process.argv.join(' ')})`)
    checkEvidencePairs(process.argv.slice(at + 1), log)
  } finally {
    if (log) rmSync(log, { force: true })
  }
}
