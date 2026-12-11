import { describe, expect, it } from 'vitest'
import { devResources } from '../../dev/i18n'
import { accountResources } from '../../app/routes/account/i18n'
import { settingsResources } from '../../app/routes/settings/i18n'
import { lessonsResources } from '../../features/lessons/i18n'
import { notesResources } from '../../features/notes/i18n'
import { studentsResources } from '../../features/students/i18n'
import { LOCALES, resources } from '.'

/**
 * Every catalogue, including the lazily registered ones: `students` (with the Students pages, T-M2.5), `settings`
 * (T-M2.6), `account` (T-M2.7), `lessons` (T-M3.3), `notes` (T-M3.5) and the development-only `dev` namespace (not shipped in production).
 */
const catalogues = {
  vi: {
    ...resources.vi,
    ...studentsResources.vi,
    ...lessonsResources.vi,
    ...notesResources.vi,
    ...settingsResources.vi,
    ...accountResources.vi,
    ...devResources.vi,
  },
  en: {
    ...resources.en,
    ...studentsResources.en,
    ...lessonsResources.en,
    ...notesResources.en,
    ...settingsResources.en,
    ...accountResources.en,
    ...devResources.en,
  },
}

/** Flattens a nested catalogue into dotted keys. */
export function keysOf(node: unknown, prefix = ''): string[] {
  if (node === null || typeof node !== 'object') return [prefix]
  return Object.entries(node as Record<string, unknown>).flatMap(([k, v]) => keysOf(v, prefix ? `${prefix}.${k}` : k))
}

/** Keys present in one catalogue but not the other, as `ns:key`. */
export function missingKeys(a: Record<string, unknown>, b: Record<string, unknown>): string[] {
  const set = (cat: Record<string, unknown>) =>
    new Set(Object.entries(cat).flatMap(([ns, tree]) => keysOf(tree).map((k) => `${ns}:${k}`)))
  const [ka, kb] = [set(a), set(b)]
  return [...[...ka].filter((k) => !kb.has(k)), ...[...kb].filter((k) => !ka.has(k))].sort()
}

describe('i18n completeness (NFR-I18N-01)', () => {
  it('vi and en have exactly the same keys', () => {
    expect(missingKeys(catalogues.vi, catalogues.en)).toEqual([])
  })

  it('no string is empty', () => {
    for (const locale of LOCALES) {
      const empties = Object.entries(catalogues[locale]).flatMap(([ns, tree]) =>
        keysOf(tree)
          .filter((k) => k.split('.').reduce<unknown>((n, p) => (n as Record<string, unknown>)[p], tree) === '')
          .map((k) => `${locale}/${ns}:${k}`),
      )
      expect(empties).toEqual([])
    }
  })

  it('covers the dev namespace', () => {
    expect(Object.keys(catalogues.vi)).toEqual(
      expect.arrayContaining(['common', 'shell', 'auth', 'students', 'lessons', 'notes', 'settings', 'account', 'dev']),
    )
    expect(Object.keys(resources.vi)).not.toContain('dev')
  })

  it('detects a key missing from en in the dev namespace (fixture)', () => {
    const en = structuredClone(catalogues.en) as Record<string, Record<string, unknown>>
    delete (en.dev!.sections as Record<string, unknown>).buttons
    expect(missingKeys(catalogues.vi, en)).toEqual(['dev:sections.buttons'])
  })

  it('detects a key missing from en (fixture)', () => {
    const en = structuredClone(resources.en) as Record<string, Record<string, unknown>>
    delete (en.common!.notFound as Record<string, unknown>).home
    expect(missingKeys(resources.vi, en)).toEqual(['common:notFound.home'])
  })
})
