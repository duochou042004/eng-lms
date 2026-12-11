import { describe, expect, it } from 'vitest'

// T-M3.5 AC5 (security.md §6): no source file under `src` injects raw HTML. The name is built so this file never matches.
const FORBIDDEN = ['dangerously', 'SetInnerHTML'].join('')
const SOURCES = import.meta.glob<string>('/src/**/*.{ts,tsx,js,jsx}', { query: '?raw', import: 'default', eager: true })

/** The files that contain `name`. */
export function filesWith(sources: Readonly<Record<string, string>>, name: string) {
  return Object.entries(sources)
    .filter(([, text]) => text.includes(name))
    .map(([file]) => file)
}

describe('raw HTML', () => {
  it(`no file under src uses ${FORBIDDEN}`, () => {
    expect(Object.keys(SOURCES).length).toBeGreaterThan(100)
    expect(filesWith(SOURCES, FORBIDDEN)).toEqual([])
  })

  it('the check finds a use (seen failing on a violating input)', () => {
    const violating = { '/src/x.tsx': `<div ${FORBIDDEN}={{ __html: note }} />`, '/src/y.tsx': 'ok' }
    expect(filesWith(violating, FORBIDDEN)).toEqual(['/src/x.tsx'])
  })
})
