import { describe, expect, it } from 'vitest'
import { isChunkLoadError, loadShell, shellChunkFailed } from './chunkError'

describe('a shell chunk failure (T-M2.39 (d))', () => {
  it('is remembered, and the error still reaches the route boundary', async () => {
    await expect(loadShell(async () => ({ ok: true }))).resolves.toEqual({ ok: true })
    expect(shellChunkFailed()).toBe(false)
    const failure = new TypeError('Failed to fetch dynamically imported module: /assets/TutorShell-x.js')
    await expect(loadShell(() => Promise.reject(failure))).rejects.toBe(failure)
    expect(isChunkLoadError(failure)).toBe(true)
    expect(shellChunkFailed()).toBe(true)
  })
})
