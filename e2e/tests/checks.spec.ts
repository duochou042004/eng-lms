import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Page } from '@playwright/test'
import {
  expectFocusNotLost,
  expectNoAxeViolations,
  expectNoMidWordBreak,
  expectOneLanguage,
  expectSettledAccessible,
  lineCount,
} from '../support/checks'
import { checkEvidencePairs, evidenceShot, partialRunReason, unpairedShots } from '../support/evidence'
import { expect, test } from '../support/fixtures'

// T-M2.19 AC2: each shared check fails on a page that breaks its rule and passes on a clean one. Static fixtures
// (`page.setContent`, no app); a failure is asserted with `rejects.toThrow()` under a short timeout, never `test.fail`.

const SHORT = { timeout: 1_000 }

/** A minimal page: a `lang`, a title and a landmark, so axe only judges what the fixture adds. */
const fixture = (page: Page, body: string, head = '') =>
  page.setContent(
    `<!doctype html><html lang="en"><head><title>Fixture</title><style>body { margin: 0; font: 16px/1.5 sans-serif; } ${head}</style></head><body><main>${body}</main></body></html>`,
  )

test.describe('expectNoMidWordBreak', () => {
  test('fails on a word forced across two lines', async ({ page }) => {
    await fixture(page, '<p id="t" style="inline-size: 4ch; overflow-wrap: anywhere">Nguyễnthịphương</p>')
    await expect(expectNoMidWordBreak(page.locator('#t'), SHORT)).rejects.toThrow(/words broken/)
  })

  test('fails on a word split across inline elements and forced across two lines', async ({ page }) => {
    await fixture(page, '<p id="t" style="inline-size: 4ch; overflow-wrap: anywhere">Ng<b>uyễnthị</b>phương</p>')
    await expect(expectNoMidWordBreak(page.locator('#t'), SHORT)).rejects.toThrow(/words broken/)
  })

  test('fails on a hidden element', async ({ page }) => {
    await fixture(page, '<p id="t" hidden>Nguyễn Văn An</p>')
    await expect(page.locator('#t')).toHaveCount(1)
    await expect(expectNoMidWordBreak(page.locator('#t'), SHORT)).rejects.toThrow(/visible/)
  })

  test('fails on an empty element', async ({ page }) => {
    await fixture(page, '<p id="t" style="block-size: 1em">   </p>')
    await expect(expectNoMidWordBreak(page.locator('#t'), SHORT)).rejects.toThrow(/has text/)
  })

  test('passes on a box where every word fits its line (wrapping between words only)', async ({ page }) => {
    await fixture(page, '<p id="t" style="inline-size: 8ch">Nguyễn Thị Phương Lan Anh</p>')
    expect(await lineCount(page.locator('#t')), 'the text wraps').toBeGreaterThan(1)
    await expectNoMidWordBreak(page.locator('#t'), SHORT)
  })

  // T-M2.20 AC5 (T-M2.19 QA-5): only rendered text is measured, and a <br> is a word boundary.
  test('passes on a box whose visible words fit and that holds a display: none child with text', async ({ page }) => {
    await fixture(
      page,
      '<p id="t" style="inline-size: 16ch">Nguyễn Văn An <span style="display: none">Chữ ẩn</span></p>',
    )
    await expectNoMidWordBreak(page.locator('#t'), SHORT)
  })

  test('still fails on a forced mid-word break beside a display: none child', async ({ page }) => {
    await fixture(
      page,
      '<p id="t" style="inline-size: 4ch; overflow-wrap: anywhere">Nguyễnthịphương <span style="display: none">Chữ ẩn</span></p>',
    )
    await expect(expectNoMidWordBreak(page.locator('#t'), SHORT)).rejects.toThrow(/words broken/)
  })

  test('passes on "one<br>two" laid out on two lines', async ({ page }) => {
    await fixture(page, '<p id="t">one<br>two</p>')
    expect(await lineCount(page.locator('#t')), 'two lines').toBe(2)
    await expectNoMidWordBreak(page.locator('#t'), SHORT)
  })

  test('still fails on "one<br>" followed by a word forced across two lines', async ({ page }) => {
    await fixture(page, '<p id="t" style="inline-size: 4ch; overflow-wrap: anywhere">one<br>Nguyễnthịphương</p>')
    await expect(expectNoMidWordBreak(page.locator('#t'), SHORT)).rejects.toThrow(/words broken/)
  })

  test('measures the text of a display: contents child (it renders: a forced break there fails)', async ({ page }) => {
    await fixture(
      page,
      '<p id="t" style="inline-size: 4ch; overflow-wrap: anywhere"><span style="display: contents">Nguyễnthịphương</span></p>',
    )
    await expect(expectNoMidWordBreak(page.locator('#t'), SHORT)).rejects.toThrow(/words broken/)
  })
})

test.describe('expectFocusNotLost', () => {
  test('fails after a button that removes itself', async ({ page }) => {
    await fixture(page, '<h1 tabindex="-1">Title</h1><button onclick="this.remove()">Remove me</button>')
    await page.getByRole('button', { name: 'Remove me' }).click()
    await expect(page.getByRole('button')).toHaveCount(0)
    await expect(expectFocusNotLost(page, SHORT)).rejects.toThrow(/focus lost/)
  })

  test('fails when focus is lost to body after an inert freeze (Chromium blurs it)', async ({ page }) => {
    await fixture(
      page,
      '<h1 tabindex="-1">Title</h1><div id="r"><button onclick="document.getElementById(\'r\').inert = true">Freeze</button></div>',
    )
    await page.getByRole('button', { name: 'Freeze' }).click()
    await expect(expectFocusNotLost(page, SHORT)).rejects.toThrow(/focus lost/)
  })

  test('fails after a button that disables itself', async ({ page }) => {
    await fixture(page, '<h1 tabindex="-1">Title</h1><button onclick="this.disabled = true">Disable me</button>')
    await page.getByRole('button', { name: 'Disable me' }).click()
    await expect(page.getByRole('button', { name: 'Disable me' })).toBeDisabled()
    await expect(expectFocusNotLost(page, SHORT)).rejects.toThrow(/focus lost/)
  })

  test('fails after a button that hides itself (display: none)', async ({ page }) => {
    await fixture(page, '<h1 tabindex="-1">Title</h1><button onclick="this.style.display = \'none\'">Hide me</button>')
    await page.getByRole('button', { name: 'Hide me' }).click()
    await expect(page.locator('button')).toBeHidden()
    await expect(expectFocusNotLost(page, SHORT)).rejects.toThrow(/focus lost/)
  })

  // T-M2.20 AC6 (T-M2.19 QA-8): a control that turned visibility: hidden holds no visible focus. The Chromium of
  // Playwright 1.64 already moves focus to body here (so the old helper failed too); the visibilityProperty test covers
  // an engine that keeps activeElement on the hidden control.
  test('fails after a button that hides itself (visibility: hidden)', async ({ page }) => {
    await fixture(
      page,
      '<h1 tabindex="-1">Title</h1><button onclick="this.style.visibility = \'hidden\'">Hide me</button>',
    )
    await page.getByRole('button', { name: 'Hide me' }).click()
    await expect(page.locator('button')).toBeHidden()
    await expect(expectFocusNotLost(page, SHORT)).rejects.toThrow(/focus lost/)
  })

  test('passes after a button that moves focus to a heading before its removal', async ({ page }) => {
    await fixture(
      page,
      '<h1 tabindex="-1">Title</h1><button onclick="document.querySelector(\'h1\').focus(); this.remove()">Remove me</button>',
    )
    await page.getByRole('button', { name: 'Remove me' }).click()
    await expect(page.getByRole('button')).toHaveCount(0)
    await expectFocusNotLost(page, SHORT)
    await expect(page.getByRole('heading', { name: 'Title' })).toBeFocused()
  })
})

test.describe('expectSettledAccessible', () => {
  // A grey that passes on white at full opacity (#595959, 7:1) and fails at 0.3; another that always fails (#aaa, 2.3:1).
  const settle = (ms: number) =>
    `<script>setTimeout(() => document.getElementById('t').removeAttribute('data-entering'), ${ms})</script>`

  test('(a) waits for data-entering to go, then fails on the low contrast left behind', async ({ page }) => {
    await fixture(page, `<p id="t" data-entering style="color: #aaa">Low contrast once settled</p>${settle(300)}`)
    await expect(expectSettledAccessible(page)).rejects.toThrow(/color-contrast/)
    await expect(page.locator('[data-entering]')).toHaveCount(0)
  })

  // A longer fade, so the immediate axe run below is surely taken mid-fade.
  const fading = `<p id="t" data-entering style="color: #595959">Readable once settled</p>${settle(1_500)}`
  const fadeCss = '[data-entering] { opacity: 0.3; }'

  test('(b) passes on an element that fails contrast only while entering', async ({ page }) => {
    await fixture(page, fading, fadeCss)
    await expectSettledAccessible(page)
  })

  test('(b) the same fixture fails when axe runs at once (mid-fade)', async ({ page }) => {
    await fixture(page, fading, fadeCss)
    await expect(page.locator('[data-entering]')).toHaveCount(1)
    await expect(expectNoAxeViolations(page)).rejects.toThrow(/color-contrast/)
  })

  test('(c) fails on a page wider than the viewport', async ({ page }) => {
    await fixture(page, '<p style="inline-size: calc(100vw + 200px)">Too wide</p>')
    await expect(expectSettledAccessible(page, SHORT)).rejects.toThrow(/horizontal scroll/)
  })
})

// T-M2.6 AC11 (e): `disableRules` turns off only the rules named; the default runs every rule.
test.describe('expectNoAxeViolations disableRules', () => {
  // A focusable control inside aria-hidden content (the `aria-hidden-focus` rule).
  const hiddenFocus = '<div aria-hidden="true"><button type="button">Ẩn</button></div>'

  test('fails on aria-hidden-focus by default', async ({ page }) => {
    await fixture(page, hiddenFocus)
    await expect(expectNoAxeViolations(page)).rejects.toThrow(/aria-hidden-focus/)
  })

  test('passes on aria-hidden-focus alone with that rule disabled', async ({ page }) => {
    await fixture(page, hiddenFocus)
    await expectNoAxeViolations(page, { disableRules: ['aria-hidden-focus'] })
  })

  test('still fails on another violation with aria-hidden-focus disabled', async ({ page }) => {
    await fixture(page, `${hiddenFocus}<p style="color: #aaa; background: #fff">Low contrast</p>`)
    await expect(expectNoAxeViolations(page, { disableRules: ['aria-hidden-focus'] })).rejects.toThrow(/color-contrast/)
  })

  test('expectSettledAccessible passes the option on', async ({ page }) => {
    await fixture(page, hiddenFocus)
    await expect(expectSettledAccessible(page, SHORT)).rejects.toThrow(/aria-hidden-focus/)
    await expectSettledAccessible(page, { ...SHORT, disableRules: ['aria-hidden-focus'] })
  })
})

// T-M3.11 AC1 (DEC-218, DEC-220): an evidence shot is named `<screen>-<state>-vi` or `-en`, in every run, ENGLMS_TASK set or not.
test.describe('evidenceShot name guard', () => {
  for (const task of [undefined, 'T-M3.11']) {
    test(`rejects a name without -vi or -en (ENGLMS_TASK ${task ?? 'unset'})`, async ({ page }, testInfo) => {
      const saved = process.env.ENGLMS_TASK
      if (task) process.env.ENGLMS_TASK = task
      else delete process.env.ENGLMS_TASK
      try {
        await fixture(page, '<p>Fixture</p>')
        for (const name of ['schedule-week', 'schedule-week-fr', 'schedule-week-vi.png', 'schedule-week-VI'])
          await expect(evidenceShot(page, testInfo, name), name).rejects.toThrow(/must end in -vi or -en/)
      } finally {
        if (saved === undefined) delete process.env.ENGLMS_TASK
        else process.env.ENGLMS_TASK = saved
      }
    })
  }
})

// T-M3.11 AC2: the -vi/-en pair check over the names one run requested (support/global-teardown.ts runs it after every run).
test.describe('evidence pair check', () => {
  const rec = (spec: string, project: string, name: string) => `e2e/tests/${spec}\t${project}\t${name}`

  test('fails a full run on a vi-only shot, and on an en-only one', () => {
    const viOnly = [
      rec('a.spec.ts', 'laptop', 'list-default-vi'),
      rec('a.spec.ts', 'laptop', 'list-empty-vi'),
      rec('a.spec.ts', 'laptop', 'list-empty-en'),
    ]
    expect(unpairedShots(viOnly, {})).toEqual(['[laptop] list-default-vi has no -en partner (e2e/tests/a.spec.ts)'])
    expect(unpairedShots([rec('a.spec.ts', 'tablet', 'x-en')], {})).toEqual(['[tablet] x-en has no -vi partner (e2e/tests/a.spec.ts)'])
    const dir = mkdtempSync(join(tmpdir(), 'pairs-'))
    const log = join(dir, 'shots.tsv')
    writeFileSync(log, `${viOnly.join('\n')}\n`)
    expect(() => checkEvidencePairs(['--project=phone-small', '--project=tablet', '--project=laptop'], log, () => {})).toThrow(
      /1 unpaired shot.*\n.*list-default-vi has no -en partner/,
    )
    rmSync(dir, { recursive: true })
  })

  test('pairs per project (the evidence folder): a partner in another project does not count, in another spec it does', () => {
    expect(unpairedShots([rec('a.spec.ts', 'laptop', 'x-vi'), rec('a.spec.ts', 'tablet', 'x-en')], {})).toHaveLength(2)
    expect(unpairedShots([rec('a.spec.ts', 'laptop', 'x-vi'), rec('b.spec.ts', 'laptop', 'x-en')], {})).toEqual([])
  })

  test('passes paired shots (repeats included) and an exempt vi-only shot', () => {
    const lines = [rec('a.spec.ts', 'laptop', 'x-vi'), rec('a.spec.ts', 'laptop', 'x-en'), rec('a.spec.ts', 'laptop', 'x-vi')]
    expect(unpairedShots(lines, {})).toEqual([])
    expect(unpairedShots([...lines, rec('a.spec.ts', 'laptop', 'y-vi')], { y: 'reason' })).toEqual([])
  })

  test('fails closed: a full run with no recorded names, or an unreadable record', () => {
    const full = ['--project=laptop']
    expect(() => checkEvidencePairs(full, undefined, () => {})).toThrow(/no shot names were recorded/)
    expect(() => checkEvidencePairs(full, join(tmpdir(), 'no-such-englms-log.tsv'), () => {})).toThrow(/no shot names/)
    expect(() => unpairedShots(['garbage'], {})).toThrow(/unreadable shot record/)
  })

  test('skips a filtered or partial run with a logged reason; the gate and CI full runs are full', () => {
    expect(partialRunReason(['--project=phone-small', '--project=tablet', '--project=laptop'])).toBeNull()
    expect(partialRunReason(['--project', 'laptop', '--workers', '4', '--retries=0'])).toBeNull()
    // The gate's x3 repeat of changed specs (scripts/gate.sh e2e_repeat).
    const repeat = ['--project=laptop', '--repeat-each=3', '--retries=0', 'tests/a.spec.ts']
    expect(partialRunReason(repeat)).toMatch(/partial run \(--repeat-each=3\)/)
    expect(partialRunReason(['--project=laptop', 'tests/a.spec.ts'])).toMatch(/spec filter tests\/a\.spec\.ts/)
    expect(partialRunReason(['-g', 'English UI'])).toMatch(/partial run \(-g\)/)
    expect(partialRunReason(['--grep=English'])).toMatch(/partial run/)
    expect(partialRunReason(['--tsconfig', 'tsconfig.json', '-u', 'none', '--update-snapshots', 'all'])).toBeNull()
    expect(partialRunReason(['-u', 'tests/a.spec.ts'])).toMatch(/spec filter tests\/a\.spec\.ts/)
    const printed: string[] = []
    checkEvidencePairs(repeat, undefined, (line) => printed.push(line))
    expect(printed).toEqual(['evidence pair check: skipped, filtered or partial run (--repeat-each=3)'])
  })
})

// T-M3.11 AC5: a screen in one language shows no whole string of the other language's catalogues; user data is not one.
test.describe('expectOneLanguage', () => {
  test('fails on a vi catalogue string in an en screen (text, label or interpolated), passes on vi user data', async ({ page }) => {
    await fixture(page, '<h1>Schedule</h1><p>Học viên chăm chỉ, làm bài tập về nhà</p><p>Nguyễn Thị Phương Thanh</p>')
    await expectOneLanguage(page, 'en')
    await fixture(page, '<h1>Schedule</h1><p>Lịch dạy</p>')
    await expect(expectOneLanguage(page, 'en')).rejects.toThrow(/Lịch dạy.{0,4} \(lessons:schedule\.title\)/)
    await fixture(page, '<button aria-label="Tuần sau">›</button>')
    await expect(expectOneLanguage(page, 'en')).rejects.toThrow(/Tuần sau/)
    await fixture(page, '<h2>Không có buổi học với Nguyễn An trong tuần này</h2>')
    await expect(expectOneLanguage(page, 'en')).rejects.toThrow(/filteredWeekTitle/)
  })

  test('fails on an en catalogue string in a vi screen; a string both languages share passes', async ({ page }) => {
    await page.setContent('<!doctype html><html lang="vi"><head><title>Lịch dạy</title></head><body><main><p>Tiếng Việt</p><p>English</p></main></body></html>')
    await expectOneLanguage(page, 'vi')
    await page.setContent('<!doctype html><html lang="vi"><head><title>Lịch dạy</title></head><body><main><p>Next week</p></main></body></html>')
    await expect(expectOneLanguage(page, 'vi')).rejects.toThrow(/Next week.{0,4} \(lessons:schedule\.nextWeek\)/)
  })

  test('fails when the document language is the other one', async ({ page }) => {
    await fixture(page, '<h1>Schedule</h1>')
    await expect(expectOneLanguage(page, 'vi')).rejects.toThrow(/document language/)
  })
})

test('expectOneLanguage: a number placeholder matches digits only (user data that starts like "Mục {{number}}" passes)', async ({
  page,
}) => {
  await fixture(page, '<p>Mục tiêu điểm số cho kỳ kiểm tra</p>')
  await expectOneLanguage(page, 'en')
  await fixture(page, '<p>Mục 2</p>')
  await expect(expectOneLanguage(page, 'en')).rejects.toThrow(/fieldLegend/)
})
