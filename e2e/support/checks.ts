import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import AxeBuilder from '@axe-core/playwright'
import { expect, type Locator, type Page } from '@playwright/test'

/**
 * WCAG 2.2 AA (accessibility.md): no axe violations on the current page. `disableRules` only for a recorded exception
 * (a decision naming the rule and the state, e.g. DEC-191); every other rule still runs.
 */
export async function expectNoAxeViolations(page: Page, { disableRules = [] }: { disableRules?: string[] } = {}) {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .disableRules(disableRules)
    .analyze()
  expect(
    results.violations.map((v) => `${v.id} (${v.impact}): ${v.help} [${v.nodes.map((n) => n.target.join(' ')).join(', ')}]`),
    'axe violations',
  ).toEqual([])
}

/**
 * responsive-standards §3.1: the page never scrolls horizontally. Compared against `documentElement.clientWidth` (the
 * layout viewport), not `window.innerWidth`: with mobile emulation (`isMobile`) Chromium widens `innerWidth` to the
 * content, which would hide an overflow (T-M1.6 QA F1).
 */
export async function expectNoHorizontalScroll(page: Page) {
  const { scrollWidth, viewportWidth } = await page.evaluate(() => ({
    scrollWidth: document.scrollingElement?.scrollWidth ?? 0,
    viewportWidth: document.documentElement.clientWidth,
  }))
  expect(scrollWidth, `horizontal scroll: scrollWidth ${scrollWidth} > viewport width ${viewportWidth}`).toBeLessThanOrEqual(
    viewportWidth,
  )
}

/** How many line boxes a cell's or element's text takes. */
export const lineCount = (target: Locator) =>
  target.evaluate((el) => {
    const range = document.createRange()
    range.selectNodeContents(el)
    return new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size
  })

/** No word of the element's text (split at white space) lies on more than one line box; callers exclude usernames, emails, URLs and phones. */
export async function expectNoMidWordBreak(target: Locator, { timeout }: { timeout?: number } = {}) {
  await expect(target, 'the element to measure is visible').toBeVisible({ timeout })
  const { text, broken } = await target.evaluate(async (el) => {
    await document.fonts.ready
    // The element's rendered text nodes with their offsets in the joined text, so a word split across inline elements
    // is one word. A node with no box (a Range over it has no client rects: `display: none` on it or an ancestor) is
    // skipped, white space of it staying a boundary; text in a `display: contents` element renders and is measured
    // (T-M2.20 AC5, so no checkVisibility() on the parent). A <br> is a word boundary.
    const nodes: Array<{ node: Text; start: number }> = []
    let joined = ''
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT)
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (node instanceof HTMLBRElement) joined += '\n'
      if (!(node instanceof Text)) continue
      const range = document.createRange()
      range.selectNodeContents(node)
      if (range.getClientRects().length === 0) {
        if (/^\s*$/.test(node.data)) joined += ' '
        continue
      }
      nodes.push({ node, start: joined.length })
      joined += node.data
    }
    const at = (offset: number, end: boolean) => {
      const hit = nodes.findLast((n) => (end ? n.start < offset : n.start <= offset))!
      return [hit.node, offset - hit.start] as const
    }
    const broken: string[] = []
    for (const match of joined.matchAll(/\S+/g)) {
      const range = document.createRange()
      range.setStart(...at(match.index, false))
      range.setEnd(...at(match.index + match[0].length, true))
      const lines = new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size
      if (lines !== 1) broken.push(`"${match[0]}" on ${lines} line boxes`)
    }
    return { text: joined.trim(), broken }
  })
  expect(text, 'the element has text').not.toBe('')
  expect(broken, `words broken across lines in "${text}"`).toEqual([])
}

/** Focus did not end on `body`, `html`, nothing, a disabled, unrendered or `visibility: hidden` control, or inside an `inert` region after an action (a transient `body` while a dialog closes is fine). */
export async function expectFocusNotLost(page: Page, { timeout = 5_000 }: { timeout?: number } = {}) {
  await expect
    .poll(
      () =>
        page.evaluate(() => {
          const active = document.activeElement
          if (!active || active === document.body || active === document.documentElement) return 'lost'
          // Chromium keeps activeElement on a control that became disabled or display: none (G3 QA-2); visibility:
          // hidden counts as unrendered too (T-M2.19 QA-8).
          if (active.matches(':disabled') || !active.checkVisibility({ visibilityProperty: true })) return 'lost'
          return active.closest('[inert]') ? 'lost' : 'kept'
        }),
      { message: 'focus lost to body (or on a disabled or hidden control, or inside an inert region)', timeout },
    )
    .toBe('kept')
}

/** Once no element is entering or exiting (a fade measured mid-way fails contrast): no axe violation and no horizontal scroll. */
export async function expectSettledAccessible(
  page: Page,
  { timeout, disableRules }: { timeout?: number; disableRules?: string[] } = {},
) {
  await expect(page.locator('[data-entering], [data-exiting]'), 'transitions settled').toHaveCount(0, { timeout })
  await expectNoAxeViolations(page, { disableRules })
  await expectNoHorizontalScroll(page)
}

type Lang = 'vi' | 'en'
const LOCALES_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'web', 'src', 'lib', 'i18n', 'locales')

/** Every string of one language's catalogues (web/src/lib/i18n/locales/<lang>/*.json) as `<namespace>:<key>` → value. */
function catalogue(lang: Lang) {
  const out = new Map<string, string>()
  const walk = (node: unknown, key: string) => {
    if (typeof node === 'string') out.set(key, node)
    else if (node && typeof node === 'object')
      for (const [k, v] of Object.entries(node)) walk(v, key.endsWith(':') ? `${key}${k}` : `${key}.${k}`)
  }
  for (const file of readdirSync(join(LOCALES_DIR, lang)).filter((f) => f.endsWith('.json')))
    walk(JSON.parse(readFileSync(join(LOCALES_DIR, lang, file), 'utf8')), `${file.replace(/\.json$/, '')}:`)
  return out
}

const foreignCache = new Map<Lang, Array<{ key: string; pattern: RegExp }>>()
/**
 * The other language's strings that cannot appear in a `lang` screen: not also a `lang` string (`Email`, `Tiếng Việt`), with
 * a literal word of 3+ letters; `{{x}}` and `<1>` markup match any text (a count or number placeholder: digits only).
 */
function foreignStrings(lang: Lang) {
  let list = foreignCache.get(lang)
  if (list) return list
  const own = new Set(catalogue(lang).values())
  list = []
  for (const [key, value] of catalogue(lang === 'vi' ? 'en' : 'vi')) {
    if (own.has(value) || !/\p{L}{3}/u.test(value.replace(/{{[^}]*}}|<[^>]*>/g, ' '))) continue
    // A number placeholder matches digits only, so "Mục {{number}}" is not any user text that starts with "Mục".
    const source = value
      .split(/({{[^}]*}}|<\/?\d+>)/)
      .map((part, i) =>
        i % 2
          ? /^{{\s*(count|number|max|pages)\b/.test(part) ? '[\\d.,\\s]+' : '.+'
          : part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+'),
      )
      .join('')
    list.push({ key, pattern: new RegExp(`^${source}$`, 's') })
  }
  foreignCache.set(lang, list)
  return list
}

/**
 * T-M3.11 AC5: a `lang` screen shows no string of the other language's catalogues: each visible or screen-reader text node,
 * accessible-name attribute and the title is compared whole against them (user data never equals a whole catalogue string).
 */
export async function expectOneLanguage(page: Page, lang: Lang) {
  await expect(page.locator('html'), 'the document language').toHaveAttribute('lang', lang)
  const texts = await page.evaluate(() => {
    const out = new Set<string>([document.title])
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
    for (let node = walker.nextNode(); node; node = walker.nextNode())
      if (!node.parentElement?.closest('script, style, template')) out.add(node.textContent ?? '')
    for (const el of document.body.querySelectorAll('[aria-label], [placeholder], [title], [alt]'))
      for (const name of ['aria-label', 'placeholder', 'title', 'alt']) out.add(el.getAttribute(name) ?? '')
    return [...out].map((t) => t.replace(/\s+/g, ' ').trim()).filter(Boolean)
  })
  const foreign = foreignStrings(lang)
  const hits = texts.flatMap((text) => foreign.filter((f) => f.pattern.test(text)).map((f) => `"${text}" (${f.key})`))
  expect(hits, `strings of the other language in a ${lang} screen`).toEqual([])
}
