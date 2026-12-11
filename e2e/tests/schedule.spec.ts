import type { Page } from '@playwright/test'
import { apiCall, TUTOR_STATE } from '../support/auth'
import {
  expectFocusNotLost,
  expectNoHorizontalScroll,
  expectNoMidWordBreak,
  expectSettledAccessible,
  lineCount,
} from '../support/checks'
import { accept, expect, test } from '../support/fixtures'
import { longData } from '../support/longData'
import {
  addDays,
  apiLesson,
  at,
  dayHeading,
  dayHeadingEn,
  lessonStudent,
  monday,
  pickStudent,
  slotDay,
  today,
  weekday,
} from '../support/lessons'
import { failRequests, h1, shot, token, wide } from '../support/students'

// T-M3.3 AC1 (week agenda: by day in the account zone, week navigation, This week, the student filter, the URL and
// Back/Forward, empty, loading and error), AC2 (month counts; a day opens its week) and AC9 (axe, overflow, mid-word
// breaks at every viewport). Each test's lessons sit on its own days (support/lessons.ts `slotDay`) and the views are
// filtered to its own student, so parallel runs never see each other's lessons.

test.use({ storageState: TUTOR_STATE })

const day = (page: Page, date: string) => page.getByRole('region', { name: dayHeading(date) })
const rows = (page: Page, date: string) => day(page, date).getByRole('link')
const periodNav = (page: Page) => page.getByRole('navigation', { name: 'Chọn khoảng thời gian' })

test('AC1: the week agenda by day, week navigation, This week, the filter in the URL, Back and Forward', async ({
  page,
}, testInfo) => {
  const long = longData(token())
  const student = await lessonStudent(page, 'Lịch tuần', long.fullName)
  const d = slotDay(testInfo, 0)
  const title = 'Luyện nói chủ đề du lịch và văn hoá ẩm thực các vùng miền, kèm phần đọc hiểu đoạn văn dài về lễ hội truyền thống'
  await apiLesson(page, { studentId: student.id, startsAt: at(d, '14:00'), title: 'Buổi chiều' })
  await apiLesson(page, { studentId: student.id, startsAt: at(d, '09:00'), title, durationMinutes: 90 })
  // 23:30 in the account zone is the next day in UTC: it belongs to `d` (the account's day, not UTC's).
  await apiLesson(page, { studentId: student.id, startsAt: at(d, '23:30'), mode: 'OFFLINE', location: 'Phòng 3' })
  // The next day of the same week (the day before when `d` is a Sunday).
  const next = weekday(d) === 7 ? addDays(d, -1) : addDays(d, 1)
  await apiLesson(page, { studentId: student.id, startsAt: at(next, '00:15') })

  await page.goto(`/tutor/schedule?date=${d}&student=${student.id}`)
  await expect(h1(page, 'Lịch dạy')).toBeVisible()
  const week = monday(d)
  for (let i = 0; i < 7; i++)
    await expect(page.getByRole('heading', { level: 2, name: dayHeading(addDays(week, i)) })).toBeVisible()
  await expect(rows(page, d)).toHaveCount(3)
  await expect(rows(page, d).nth(0)).toContainText('09:00–10:30')
  await expect(rows(page, d).nth(1)).toContainText('14:00–15:00')
  await expect(rows(page, d).nth(2)).toContainText('23:30–00:30')
  await expect(rows(page, d).nth(2)).toContainText('Trực tiếp')
  await expect(rows(page, next)).toHaveCount(1)
  for (const empty of [0, 1, 2, 3, 4, 5, 6].map((i) => addDays(week, i)).filter((x) => x !== d && x !== next))
    await expect(day(page, empty)).toContainText('Không có buổi học')
  await expect(page.getByRole('combobox', { name: 'Học viên' })).toHaveValue(long.fullName)
  await expect(periodNav(page)).toContainText(`${dayHeading(week)} – ${dayHeading(addDays(week, 6))}`)

  // UI rules: the time never wraps; names and topics break at spaces only; ≥ 768 px one line with 18/32/35/15 shares.
  const first = rows(page, d).nth(0)
  const cells = first.locator(':scope > *')
  expect(await lineCount(cells.nth(0))).toBe(1)
  await expectNoMidWordBreak(cells.nth(1))
  await expectNoMidWordBreak(cells.nth(2))
  // Clamped lines keep their line boxes: the rendered height says how many lines show.
  const shown = await cells.nth(2).evaluate((el) => el.getBoundingClientRect().height / parseFloat(getComputedStyle(el).lineHeight))
  expect(Math.round(shown), 'the topic is clamped to two lines').toBe(2)
  const columns = await first.evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(' ').map(parseFloat))
  if (wide(page)) {
    const total = columns.reduce((a, b) => a + b, 0)
    expect(columns.map((c) => Math.round((c / total) * 100))).toEqual([18, 32, 35, 15])
    const tops = await Promise.all([0, 1, 2, 3].map(async (i) => (await cells.nth(i).boundingBox())!))
    for (const box of tops) expect(box.y + box.height / 2).toBeCloseTo(tops[0]!.y + tops[0]!.height / 2, -1)
  } else {
    expect(columns, 'one column below 768 px').toHaveLength(1)
    const [time, name] = [await cells.nth(0).boundingBox(), await cells.nth(1).boundingBox()]
    expect(name!.y, 'the time on its own line').toBeGreaterThanOrEqual(time!.y + time!.height - 1)
  }
  expect((await first.boundingBox())!.height).toBeGreaterThanOrEqual(44)
  await expectSettledAccessible(page)
  await shot(page, testInfo, 'schedule-week-vi')

  // Next week: the URL changes and the filtered week is empty; Back and Forward restore.
  await periodNav(page).getByRole('button', { name: 'Tuần sau' }).click()
  await expect(page).toHaveURL(new RegExp(`date=${addDays(d, 7)}`))
  await expect(page.getByRole('heading', { level: 2, name: /^Không có buổi học với/ })).toBeVisible()
  await expect(periodNav(page).getByRole('button', { name: 'Tuần sau' })).toBeFocused()
  await expectSettledAccessible(page)
  await shot(page, testInfo, 'schedule-week-empty-filtered-vi')
  await page.goBack()
  await expect(rows(page, d)).toHaveCount(3)
  await page.goForward()
  await expect(page.getByRole('heading', { level: 2, name: /^Không có buổi học với/ })).toBeVisible()
  await page.goBack()
  await expect(rows(page, d)).toHaveCount(3)

  // This week: today's week, the filter kept.
  await periodNav(page).getByRole('button', { name: 'Tuần này' }).click()
  await expect(page).toHaveURL(new RegExp(`date=${today()}`))
  await expect(page).toHaveURL(new RegExp(`student=${student.id}`))
  await expect(periodNav(page)).toContainText(dayHeading(monday(today())))

  // Clear the filter from the empty state (or the combobox): focus stays on the filter, the URL drops `student`.
  await page.goto(`/tutor/schedule?date=${addDays(d, 7)}&student=${student.id}`)
  await page.getByRole('button', { name: 'Bỏ bộ lọc' }).click()
  await expect(page).not.toHaveURL(/student=/)
  await expect(page.getByRole('combobox', { name: 'Học viên' })).toBeFocused()
  await expect(page.getByRole('combobox', { name: 'Học viên' })).toHaveValue('Tất cả học viên')
  // Filter again by picking the student.
  await page.goto(`/tutor/schedule?date=${d}`)
  await pickStudent(page, page.getByRole('combobox', { name: 'Học viên' }), long.fullName)
  await expect(page).toHaveURL(new RegExp(`student=${student.id}`))
  await expect(rows(page, d)).toHaveCount(3)
  await expectNoHorizontalScroll(page)
})

test('AC1: loading shows a skeleton; a failed load shows the error with Try again, which recovers', async ({
  page,
  consoleGuard,
}, testInfo) => {
  const student = await lessonStudent(page, 'Lịch lỗi')
  const d = slotDay(testInfo, 1)
  await apiLesson(page, { studentId: student.id, startsAt: at(d, '10:00') })
  let release: () => void = () => undefined
  const held = new Promise<void>((resolve) => (release = resolve))
  await page.route('**/api/v1/tutor/lessons?*', async (route) => {
    await held
    await route.fallback()
  })
  await page.goto(`/tutor/schedule?date=${d}&student=${student.id}`)
  const loading = page.getByRole('status', { name: 'Đang tải lịch dạy' })
  await expect(loading).toHaveAttribute('aria-busy', 'true')
  await expect(loading.getByTestId('skeleton').first()).toBeVisible()
  await shot(page, testInfo, 'schedule-loading-vi')
  release()
  await expect(rows(page, d)).toHaveCount(1)
  await page.unrouteAll({ behavior: 'wait' })

  const stop = await failRequests(page, '**/api/v1/tutor/lessons?*')
  await page.reload()
  const alert = page.getByRole('alert').filter({ hasText: 'Không tải được lịch dạy' })
  await expect(alert).toBeVisible({ timeout: 15_000 })
  await expectSettledAccessible(page)
  await shot(page, testInfo, 'schedule-error-vi')
  stop()
  await alert.getByRole('button', { name: 'Thử lại' }).click()
  await expect(rows(page, d)).toHaveCount(1)
  await expectFocusNotLost(page)
  accept(consoleGuard, (e) => e.includes('status of 503') && e.includes('/api/v1/tutor/lessons'))
})

test('AC2: the month shows counts per day (not cancelled); a day opens the week view at that day', async ({
  page,
}, testInfo) => {
  const student = await lessonStudent(page, 'Lịch tháng')
  const d = slotDay(testInfo, 2)
  await apiLesson(page, { studentId: student.id, startsAt: at(d, '08:00') })
  await apiLesson(page, { studentId: student.id, startsAt: at(d, '10:00') })
  const cancelled = await apiLesson(page, { studentId: student.id, startsAt: at(d, '12:00') })
  // A day of the same month without lessons.
  const quiet = d.endsWith('-01') ? addDays(d, 1) : addDays(d, -1)
  expect((await apiCall(page, 'POST', `/api/v1/tutor/lessons/${cancelled.id}/cancel`, { version: 0 })).status).toBe(200)

  await page.goto(`/tutor/schedule?view=month&date=${d}&student=${student.id}`)
  await expect(h1(page, 'Lịch dạy')).toBeVisible()
  await expect(page.getByRole('radio', { name: 'Tháng' })).toBeChecked()
  const dayLink = page.getByRole('link', { name: `${dayHeading(d)}: 2 buổi` })
  await expect(dayLink).toBeVisible()
  if (wide(page)) {
    await expect(page.getByRole('link', { name: `${dayHeading(quiet)}: Không có buổi học` })).toBeVisible()
    const grid = page.getByRole('list', { name: 'Số buổi học mỗi ngày' })
    const columns = await grid.evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(' ').map(parseFloat))
    expect(columns).toHaveLength(7)
    for (const c of columns) expect(c).toBeCloseTo(columns[0]!, 0)
    expect((await dayLink.boundingBox())!.height).toBeGreaterThanOrEqual(44)
  } else {
    await expect(page.getByRole('list', { name: 'Các ngày có buổi học' }).getByRole('link')).toHaveCount(1)
  }
  await expectSettledAccessible(page)
  await shot(page, testInfo, 'schedule-month-vi')

  await dayLink.click()
  await expect(page).toHaveURL(new RegExp(`date=${d}`))
  await expect(page).not.toHaveURL(/view=month/)
  await expect(page.getByRole('heading', { level: 2, name: dayHeading(d) })).toBeFocused()
  // The week lists the cancelled lesson too (the month does not count it).
  await expect(rows(page, d)).toHaveCount(3)
  await expect(rows(page, d).nth(2)).toContainText('Đã hủy')
  await page.goBack()
  await expect(page.getByRole('radio', { name: 'Tháng' })).toBeChecked()

  // Month navigation: Next month, This month.
  await periodNav(page).getByRole('button', { name: 'Tháng sau' }).click()
  await expect(page).toHaveURL(/view=month/)
  await expect(page.getByRole('heading', { level: 2, name: /^Không có buổi học với/ })).toBeVisible()
  await periodNav(page).getByRole('button', { name: 'Tháng này' }).click()
  await expect(page).toHaveURL(new RegExp(`date=${today()}`))
  await expectNoHorizontalScroll(page)
})

test('AC1: the Schedule nav item (IA §1) links to the schedule and is current there', async ({ page }) => {
  await page.goto('/tutor/schedule')
  if (page.viewportSize()!.width < 1024)
    await page.getByRole('banner').getByRole('button', { name: 'Mở điều hướng' }).click()
  const item = page.getByRole('navigation', { name: 'Điều hướng gia sư' }).getByRole('link', { name: 'Lịch dạy' })
  await expect(item).toHaveAttribute('aria-current', 'page')
  await expect(item).toHaveAttribute('href', '/tutor/schedule')
})

// T-M3.11 (DEC-218, DEC-220): each captured state again in English, with the same checks (today.spec.ts "English UI").
test.describe('English UI', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('englms.locale', 'en'))
  })
  const periodNavEn = (page: Page) => page.getByRole('navigation', { name: 'Choose the period' })

  test('the week, the filtered empty week and the month in English: axe, overflow, mid-word breaks, 44 px', async ({
    page,
  }, testInfo) => {
    const long = longData(token())
    const student = await lessonStudent(page, 'Schedule en', long.fullName)
    const d = slotDay(testInfo, 8)
    const title = 'Speaking practice on travel and regional food culture, with a long reading passage about a traditional festival'
    await apiLesson(page, { studentId: student.id, startsAt: at(d, '09:00'), title, durationMinutes: 90 })
    await apiLesson(page, { studentId: student.id, startsAt: at(d, '23:30'), mode: 'OFFLINE', location: 'Room 3' })

    await page.goto(`/tutor/schedule?date=${d}&student=${student.id}`)
    await expect(h1(page, 'Schedule')).toBeVisible()
    const dayEn = page.getByRole('region', { name: dayHeadingEn(d) })
    await expect(dayEn.getByRole('link')).toHaveCount(2)
    await expect(dayEn.getByRole('link').nth(1)).toContainText('In person')
    await expect(page.getByRole('combobox', { name: 'Student' })).toHaveValue(long.fullName)
    const cells = dayEn.getByRole('link').nth(0).locator(':scope > *')
    expect(await lineCount(cells.nth(0))).toBe(1)
    await expectNoMidWordBreak(cells.nth(1))
    await expectNoMidWordBreak(cells.nth(2))
    expect((await dayEn.getByRole('link').nth(0).boundingBox())!.height).toBeGreaterThanOrEqual(44)
    for (const name of ['Previous week', 'Next week', 'This week'])
      expect((await periodNavEn(page).getByRole('button', { name }).boundingBox())!.height, name).toBeGreaterThanOrEqual(44)
    await expectSettledAccessible(page)
    await shot(page, testInfo, 'schedule-week-en')

    await periodNavEn(page).getByRole('button', { name: 'Next week' }).click()
    await expect(page.getByRole('heading', { level: 2, name: `No lessons with ${long.fullName} this week` })).toBeVisible()
    await expectNoMidWordBreak(page.getByRole('heading', { level: 2, name: /^No lessons with/ }))
    await expect(page.getByRole('button', { name: 'Clear filter' })).toBeVisible()
    await expectSettledAccessible(page)
    await shot(page, testInfo, 'schedule-week-empty-filtered-en')

    await page.goto(`/tutor/schedule?view=month&date=${d}&student=${student.id}`)
    await expect(page.getByRole('radio', { name: 'Month' })).toBeChecked()
    const dayLink = page.getByRole('link', { name: `${dayHeadingEn(d)}: 2 lessons` })
    await expect(dayLink).toBeVisible()
    if (wide(page)) expect((await dayLink.boundingBox())!.height).toBeGreaterThanOrEqual(44)
    else await expect(page.getByRole('list', { name: 'Days with lessons' }).getByRole('link')).toHaveCount(1)
    await expectSettledAccessible(page)
    await shot(page, testInfo, 'schedule-month-en')
  })

  test('loading and error in English', async ({ page, consoleGuard }, testInfo) => {
    const student = await lessonStudent(page, 'Schedule error en')
    const d = slotDay(testInfo, 9)
    await apiLesson(page, { studentId: student.id, startsAt: at(d, '10:00') })
    let release: () => void = () => undefined
    const held = new Promise<void>((resolve) => (release = resolve))
    await page.route('**/api/v1/tutor/lessons?*', async (route) => {
      await held
      await route.fallback()
    })
    await page.goto(`/tutor/schedule?date=${d}&student=${student.id}`)
    const loading = page.getByRole('status', { name: 'Loading the schedule' })
    await expect(loading).toHaveAttribute('aria-busy', 'true')
    await expect(loading.getByTestId('skeleton').first()).toBeVisible()
    await expectNoHorizontalScroll(page)
    await shot(page, testInfo, 'schedule-loading-en')
    release()
    await expect(page.getByRole('region', { name: dayHeadingEn(d) }).getByRole('link')).toHaveCount(1)
    await page.unrouteAll({ behavior: 'wait' })

    const stop = await failRequests(page, '**/api/v1/tutor/lessons?*')
    await page.reload()
    const alert = page.getByRole('alert').filter({ hasText: "Couldn't load the schedule" })
    await expect(alert).toBeVisible({ timeout: 15_000 })
    expect((await alert.getByRole('button', { name: 'Try again' }).boundingBox())!.height).toBeGreaterThanOrEqual(44)
    await expectNoMidWordBreak(alert.getByText("Couldn't load the schedule"))
    await expectNoMidWordBreak(alert.getByText('Check your connection and try again.'))
    await expectSettledAccessible(page)
    await shot(page, testInfo, 'schedule-error-en')
    stop()
    accept(consoleGuard, (e) => e.includes('status of 503') && e.includes('/api/v1/tutor/lessons'))
  })
})
