import type { Locator, Page } from '@playwright/test'
import { TUTOR_STATE } from '../support/auth'
import { expectNoMidWordBreak, expectSettledAccessible, lineCount } from '../support/checks'
import { acceptStatus, expect, test } from '../support/fixtures'
import { longData } from '../support/longData'
import { addDays, apiLesson, at, dayHeading, lessonStudent, tabTo, today } from '../support/lessons'
import { box, failRequests, h1, shot, token, wide } from '../support/students'

// T-M3.4 AC3 (the page's order and sections), AC4 (Join's window on the client clock, Open), AC5 (the quick actions),
// AC6 (loading, empty, error; axe, overflow and mid-word breaks; keyboard-only reach) at every viewport. Today is the
// real day: every run adds lessons to it, so a test reads only its own student's rows (a unique long name).

test.use({ storageState: TUTOR_STATE })

const TODAY_PATH = '/api/v1/tutor/dashboard/today'
const todayRegion = (page: Page) => page.getByRole('region', { name: 'Buổi học hôm nay' })
const upcomingRegion = (page: Page) => page.getByRole('region', { name: 'Sắp tới' })
const rowsOf = (region: Locator, name: string) => region.getByRole('listitem').filter({ hasText: name })
/** The UI rules' greeting: "Hôm nay, Thứ Hai 15/12". */
const greeting = (date: string) => `Hôm nay, ${dayHeading(date).replace(', ', ' ')}`

test('AC3–AC5: the greeting, the summary, Today and Upcoming; Join in its window; Open; the quick actions', async ({
  page,
  context,
}, testInfo) => {
  const t = token()
  const long = longData(t)
  const student = await lessonStudent(page, 'Hôm nay', long.fullName)
  const d = today()
  const meetingUrl = `https://meet.example.com/e2e-${t}`
  const title = 'Luyện nói chủ đề du lịch và văn hoá ẩm thực các vùng miền, kèm phần đọc hiểu đoạn văn dài về lễ hội truyền thống'
  const noon = await apiLesson(page, { studentId: student.id, startsAt: at(d, '12:00'), title, meetingUrl })
  await apiLesson(page, { studentId: student.id, startsAt: at(d, '20:00'), mode: 'OFFLINE', location: 'Phòng 3' })
  await apiLesson(page, { studentId: student.id, startsAt: at(addDays(d, 1), '10:00'), meetingUrl })
  // The client clock 16 minutes before the noon lesson (the server's day stays the real one).
  await page.clock.install({ time: new Date(at(d, '11:44')) })
  await context.route('https://meet.example.com/**', (route) => route.fulfill({ contentType: 'text/html', body: 'meeting' }))

  await page.goto('/tutor/today')
  await expect(h1(page, greeting(d))).toBeVisible()
  await expect(page).toHaveTitle('Hôm nay · Eng-LMS')
  const summary = page.locator('main header p').first()
  await expect(summary).toHaveText(/^\d+\u00a0học viên đang học · \d+\u00a0buổi học hôm nay$/)
  // AC3: the order; no M5/M7 section.
  await expect(page.getByRole('heading', { level: 2 })).toHaveText(['Buổi học hôm nay', 'Sắp tới'])
  const rows = rowsOf(todayRegion(page), long.fullName)
  await expect(rows).toHaveCount(2)
  await expect(rows.nth(0)).toContainText('12:00–13:00')
  await expect(rows.nth(1)).toContainText('20:00–21:00')
  await expect(rows.nth(1)).toContainText('Trực tiếp')
  const tomorrow = upcomingRegion(page).getByRole('region', { name: dayHeading(addDays(d, 1)) })
  await expect(rowsOf(tomorrow, long.fullName)).toHaveCount(1)
  await expect(rowsOf(tomorrow, long.fullName)).toContainText('10:00–11:00')

  // UI rules: the time never wraps; the name and the topic break at spaces only.
  const cells = rows.nth(0).locator(':scope > div > *')
  expect(await lineCount(cells.nth(0))).toBe(1)
  await expectNoMidWordBreak(cells.nth(1))
  await expectNoMidWordBreak(cells.nth(2))
  // Quick actions: in the header row at ≥ 768 px, below the summary line under 768 px.
  const actions = page.getByRole('link', { name: 'Lên lịch', exact: true })
  const [heading, summaryBox, actionBox] = [await box(h1(page, greeting(d))), await box(summary), await box(actions)]
  if (wide(page)) expect(actionBox.y, 'beside the greeting').toBeLessThan(summaryBox.y + summaryBox.height)
  else expect(actionBox.y, 'under the summary line').toBeGreaterThanOrEqual(summaryBox.y + summaryBox.height - 1)
  expect(heading.height).toBeGreaterThan(0)
  for (const link of await page.getByRole('main').getByRole('link').all())
    expect((await box(link)).height, 'a 44 px target').toBeGreaterThanOrEqual(44)

  // AC4: no Join before the window; it appears at 11:45 without a reload, and opens the link in a new tab.
  const join = rows.nth(0).getByRole('link', { name: `Vào lớp với ${long.fullName} (mở trong tab mới)` })
  await expect(rows.nth(0).getByRole('link', { name: /^Vào lớp/ })).toHaveCount(0)
  await page.clock.fastForward('01:00')
  await expect(join).toBeVisible()
  await expect(join).toHaveAttribute('target', '_blank')
  await expect(join).toHaveAttribute('rel', 'noopener noreferrer')
  await expect(rows.nth(1).getByRole('link', { name: /^Vào lớp/ })).toHaveCount(0)
  // No cell's content spills into the next one (the badge under Join at 768 px, seen in development).
  for (const row of [rows.nth(0), rows.nth(1)])
    await expect
      .poll(() => row.locator(':scope > div > *').evaluateAll((els) => els.map((el) => el.scrollWidth - el.clientWidth)))
      .toEqual([0, 0, 0, 0, 0])
  // QA UX-1: at ≥ 768 px the actions column is as wide as its widest button (Join wraps above Open), so it does not
  // reserve Join beside Open on every row and squeeze the student and the topic.
  if (wide(page)) {
    const open = rows.nth(0).getByRole('link', { name: /^Mở/ })
    const [actionsBox, joinBox, openBox] = [await box(cells.nth(4)), await box(join), await box(open)]
    expect(actionsBox.width, 'Join and Open not side by side').toBeLessThan(joinBox.width + openBox.width)
  }
  await expectSettledAccessible(page)
  await shot(page, testInfo, 'today-populated-vi')

  // AC6: keyboard only: every action is reached by Tab.
  await page.locator('main h1').focus()
  await tabTo(page, page.getByRole('link', { name: 'Thêm học viên' }))
  await tabTo(page, actions)
  await tabTo(page, join, 400)
  const popup = page.waitForEvent('popup')
  await page.keyboard.press('Enter')
  await expect.poll(async () => (await popup).url()).toBe(meetingUrl)
  await (await popup).close()

  // Open: the lesson's detail.
  const open = rows.nth(0).getByRole('link', { name: `Mở buổi học 12:00–13:00 với ${long.fullName}` })
  await tabTo(page, open, 10)
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(`/tutor/lessons/${noon.id}`)
  await expect(h1(page, title)).toBeVisible()
  await page.goBack()

  // The window closes at the end (13:00).
  await page.clock.fastForward('01:15:00')
  await expect(join).toHaveCount(0)

  // AC5: the quick actions open F2 and F3.
  await page.getByRole('link', { name: 'Thêm học viên' }).click()
  await expect(page).toHaveURL('/tutor/students/new')
  await page.goBack()
  await actions.click()
  await expect(page).toHaveURL('/tutor/lessons/new')
})

test('AC6: loading shows a skeleton; a failed load shows the error with Try again, which recovers; an empty day', async ({
  page,
  consoleGuard,
}, testInfo) => {
  let release: () => void = () => undefined
  const held = new Promise<void>((resolve) => (release = resolve))
  const stop = await failRequests(page, `**${TODAY_PATH}`)
  await page.route(`**${TODAY_PATH}`, async (route) => {
    await held
    await route.fallback()
  })
  await page.goto('/tutor/today')
  await expect(h1(page, greeting(today()))).toBeVisible()
  const loading = page.getByRole('status', { name: 'Đang tải trang Hôm nay' })
  await expect(loading).toHaveAttribute('aria-busy', 'true')
  await expect(loading.locator('[class*="skeleton"]').first()).toBeVisible()
  await expectSettledAccessible(page)
  await shot(page, testInfo, 'today-loading-vi')
  release()

  const alert = page.getByRole('alert')
  await expect(alert).toContainText('Không tải được trang Hôm nay', { timeout: 15_000 })
  await expectSettledAccessible(page)
  await shot(page, testInfo, 'today-error-vi')
  stop()
  await alert.getByRole('button', { name: 'Thử lại' }).click()
  await expect(page.locator('main h1')).toBeFocused()
  await expect(todayRegion(page)).toBeVisible()
  acceptStatus(consoleGuard, 503, TODAY_PATH)

  // An empty day and week (the real day is shared by every run, so this answer is stubbed).
  await page.unroute(`**${TODAY_PATH}`)
  await page.route(`**${TODAY_PATH}`, (route) =>
    route.fulfill({
      json: {
        date: today(),
        timeZone: 'Asia/Ho_Chi_Minh',
        summary: { activeStudents: 0, lessonsToday: 0 },
        todayLessons: [],
        upcoming: [],
      },
    }),
  )
  await page.reload()
  await expect(page.getByRole('heading', { level: 3, name: 'Hôm nay không có buổi học' })).toBeVisible()
  await expect(upcomingRegion(page)).toContainText('Không có buổi học nào trong 7 ngày tới.')
  await expect(page.locator('main header p').first()).toHaveText('0\u00a0học viên đang học · 0\u00a0buổi học hôm nay')
  await expectSettledAccessible(page)
  await shot(page, testInfo, 'today-empty-vi')
})

// PO 2026-12-11 (DEC-218): each changed screen is checked and captured in en as well as vi.
test.describe('English UI', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('englms.locale', 'en'))
  })

  test('populated, loading, error and empty in English: axe, overflow, mid-word breaks, no cell spill', async ({
    page,
    consoleGuard,
  }, testInfo) => {
    const t = token()
    const long = longData(t)
    const student = await lessonStudent(page, 'Today en', long.fullName)
    const d = today()
    const title = 'Speaking practice on travel and regional food culture, with a long reading passage about a festival'
    const meetingUrl = `https://meet.example.com/en-${t}`
    await apiLesson(page, { studentId: student.id, startsAt: at(d, '12:00'), title, meetingUrl })
    await apiLesson(page, { studentId: student.id, startsAt: at(addDays(d, 1), '10:00'), title })
    await page.clock.install({ time: new Date(at(d, '11:50')) }) // Join's window is open

    await page.goto('/tutor/today')
    await expect(page.locator('main h1')).toHaveText(/^Today, \w+day \d{1,2} \w{3}$/)
    await expect(page.locator('main header p').first()).toHaveText(/^\d+\u00a0active students? · \d+\u00a0lessons? today$/)
    await expect(page.getByRole('heading', { level: 2 })).toHaveText(["Today's lessons", 'Upcoming'])
    const region = page.getByRole('region', { name: "Today's lessons" })
    const row = region.getByRole('listitem').filter({ hasText: long.fullName })
    await expect(row.getByRole('link', { name: `Join with ${long.fullName} (opens in a new tab)` })).toBeVisible()
    await expect(row.getByRole('link', { name: `Open the 12:00–13:00 lesson with ${long.fullName}` })).toBeVisible()
    const cells = row.locator(':scope > div > *')
    expect(await lineCount(cells.nth(0))).toBe(1)
    await expectNoMidWordBreak(cells.nth(1))
    await expectNoMidWordBreak(cells.nth(2))
    await expect
      .poll(() => cells.evaluateAll((els) => els.map((el) => el.scrollWidth - el.clientWidth)))
      .toEqual([0, 0, 0, 0, 0])
    for (const name of ['Add student', 'Schedule lesson'])
      expect((await box(page.getByRole('link', { name, exact: true }))).height, 'a 44 px target').toBeGreaterThanOrEqual(44)
    await expectSettledAccessible(page)
    await shot(page, testInfo, 'today-populated-en')

    let release: () => void = () => undefined
    const held = new Promise<void>((resolve) => (release = resolve))
    await page.route(`**${TODAY_PATH}`, async (route) => {
      await held
      await route.fallback()
    })
    await page.reload()
    const loading = page.getByRole('status', { name: 'Loading Today' })
    await expect(loading).toHaveAttribute('aria-busy', 'true')
    await expect(loading.locator('[class*="skeleton"]').first()).toBeVisible()
    await expectSettledAccessible(page)
    await shot(page, testInfo, 'today-loading-en')
    release()
    await expect(row).toBeVisible()
    await page.unroute(`**${TODAY_PATH}`)

    const stop = await failRequests(page, `**${TODAY_PATH}`)
    await page.reload()
    await expect(page.getByRole('alert')).toContainText("Couldn't load Today", { timeout: 15_000 })
    await expectSettledAccessible(page)
    await shot(page, testInfo, 'today-error-en')
    stop()
    acceptStatus(consoleGuard, 503, TODAY_PATH)

    const empty = { activeStudents: 0, lessonsToday: 0 }
    await page.route(`**${TODAY_PATH}`, (route) =>
      route.fulfill({ json: { date: d, timeZone: 'Asia/Ho_Chi_Minh', summary: empty, todayLessons: [], upcoming: [] } }),
    )
    await page.reload()
    await expect(page.getByRole('heading', { level: 3, name: 'No lessons today' })).toBeVisible()
    await expect(page.getByRole('region', { name: 'Upcoming' })).toContainText('No lessons in the next 7 days.')
    await expectSettledAccessible(page)
    await shot(page, testInfo, 'today-empty-en')
  })
})
