import type { Browser, Locator, Page, TestInfo } from '@playwright/test'
import { apiCall, TUTOR_STATE } from '../support/auth'
import { expectFocusNotLost, expectNoMidWordBreak, expectSettledAccessible } from '../support/checks'
import { acceptStatus, expect, test } from '../support/fixtures'
import { addDays, apiLesson, at, dayHeading, dayHeadingEn, tabTo, today, type Lesson } from '../support/lessons'
import { quietToday } from '../support/shell'
import { apiStudent, h1, shot, studentSession, token } from '../support/students'

// T-M3.7: the student's Lessons page (AC1: Upcoming, History, Load more), the lesson page (AC1: Join only in its window,
// the summary only when completed, another student's lesson not found), Home's Next lesson card and its 40rem column
// (AC3, T-M2.39 (b)), the privacy check (AC2: no note body, cancel reason or attendance note on any student page) and
// AC5 (axe, overflow, mid-word breaks, keyboard reach), every screen and state in vi and en (DEC-218, DEC-220).

test.use({ storageState: TUTOR_STATE })

const MINUTE = 60_000
type Lang = 'vi' | 'en'
const region = (page: Page, name: RegExp) => page.getByRole('region', { name })
const UPCOMING = /^(Sắp tới|Upcoming)$/
const HISTORY = /^(Đã học|History)$/
const NEXT = /^(Buổi học tới|Next lesson)$/
const JOIN = /^(Vào lớp|Join)/
const LONG_TITLE =
  'Luyện nói chủ đề du lịch và văn hóa ẩm thực các vùng miền, kể lại chuyến đi gần nhất bằng thì quá khứ đơn và quá khứ tiếp diễn'
const lessonsApi = (url: URL) => url.pathname === '/api/v1/student/lessons'
const minute = (ms: number) => new Date(Math.ceil(ms / MINUTE) * MINUTE).toISOString()

/** The page in `lang` (the stored choice, then a reload), as the Home spec does. */
async function inLanguage(page: Page, lang: Lang) {
  await page.evaluate((l) => localStorage.setItem('englms.locale', l), lang)
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('lang', lang)
}

/** The state's checks (AC5): settled axe and no horizontal scroll, no mid-word break in `texts`, then the shot. */
async function check(page: Page, testInfo: TestInfo, name: string, lang: Lang, texts: Locator[] = []) {
  for (const text of texts) await expectNoMidWordBreak(text)
  await expectSettledAccessible(page)
  await shot(page, testInfo, `${name}-${lang}`)
}

/** At ≥ 768 px every block of the page's column stays within 40rem (UI rules, T-M2.39 (b)). */
async function expectColumn(page: Page) {
  if (page.viewportSize()!.width < 768) return
  const max = await page.evaluate(() => 40 * parseFloat(getComputedStyle(document.documentElement).fontSize))
  for (const block of await page.locator('main header, main section').all())
    expect((await block.boundingBox())!.width, 'within 40rem').toBeLessThanOrEqual(max + 0.5)
}

/**
 * A fresh student with: a lesson in progress (Join open), one in 2 days (online, a long topic), a cancelled one tomorrow
 * (a cancel reason), a completed one 2 days ago (summary, attendance note, a private note), an absent one 5 days ago
 * (attendance note); and another student's lesson. Returns the student's own signed-in page (guarded).
 */
async function world(page: Page, browser: Browser, guard: string[]) {
  await quietToday(page)
  await page.goto('/tutor/today')
  const t = token()
  const secrets = {
    note: `SECRET-NOTE-${t} ôn lại bài 3`,
    cancel: `SECRET-CANCEL-${t} gia sư bận`,
    attendance: `SECRET-ATTEND-${t} đến muộn`,
    absent: `SECRET-ABSENT-${t} ốm`,
  }
  const created = await apiStudent(page, { fullName: `Học Viên Lịch ${t}`, username: `e2e-sl-${t}-${token()}` })
  const sid = created.student.id
  const now = Date.now()
  const live = await apiLesson(page, {
    studentId: sid,
    startsAt: minute(now - 10 * MINUTE),
    title: 'Đang diễn ra',
    meetingUrl: `https://meet.example.com/live-${t}`,
  })
  const soonDay = addDays(today(), 2)
  const soon = await apiLesson(page, {
    studentId: sid,
    startsAt: at(soonDay, '19:00'),
    title: LONG_TITLE,
    meetingUrl: `https://meet.example.com/soon-${t}`,
  })
  const cancelled = await apiLesson(page, {
    studentId: sid,
    startsAt: at(addDays(today(), 1), '08:00'),
    mode: 'OFFLINE',
    location: 'Phòng 2, nhà văn hóa',
  })
  expect(
    (await apiCall(page, 'POST', `/api/v1/tutor/lessons/${cancelled.id}/cancel`, { version: cancelled.version, cancelReason: secrets.cancel }))
      .status,
  ).toBe(200)
  const pastDay = addDays(today(), -2)
  const past = await apiLesson(page, {
    studentId: sid,
    startsAt: at(pastDay, '09:00'),
    title: 'Thì hiện tại hoàn thành',
    meetingUrl: `https://meet.example.com/past-${t}`,
    note: secrets.note,
  })
  const patched = await apiCall<Lesson>(page, 'PATCH', `/api/v1/tutor/lessons/${past.id}`, {
    version: past.version,
    summaryForStudent: 'Ôn thì hiện tại hoàn thành với already, yet, just. Làm bài 3 và bài 4 trong sách.',
    attendanceNote: secrets.attendance,
  })
  expect(patched.status).toBe(200)
  expect(
    (await apiCall(page, 'POST', `/api/v1/tutor/lessons/${past.id}/complete`, { version: patched.body.version })).status,
  ).toBe(200)
  const absent = await apiLesson(page, { studentId: sid, startsAt: at(addDays(today(), -5), '09:00'), title: 'Vắng' })
  const absentPatched = await apiCall<Lesson>(page, 'PATCH', `/api/v1/tutor/lessons/${absent.id}`, {
    version: absent.version,
    attendanceNote: secrets.absent,
  })
  expect(
    (await apiCall(page, 'POST', `/api/v1/tutor/lessons/${absent.id}/absent`, { version: absentPatched.body.version })).status,
  ).toBe(200)
  const other = await apiStudent(page, { fullName: `Học Viên Khác ${t}`, username: `e2e-sl-o-${t}-${token()}` })
  const foreign = await apiLesson(page, { studentId: other.student.id, startsAt: minute(now + 60 * MINUTE), title: 'Của người khác' })
  const session = await studentSession(browser, created, guard)
  return { ...session, live, soon, soonDay, cancelled, past, pastDay, absent, foreign, secrets }
}

test.describe('the student lessons', () => {
  test('AC1, AC2, AC5: Lessons (Upcoming with Join, History), the lesson pages and Home; no private text anywhere; vi and en', async ({
    page,
    browser,
    consoleGuard,
  }, testInfo) => {
    const w = await world(page, browser, consoleGuard)
    const student = w.page
    // AC2: every student answer is recorded; none may carry a planted text.
    const bodies: string[] = []
    student.on('response', async (response) => {
      if (new URL(response.url()).pathname.startsWith('/api/v1/student/')) bodies.push(await response.text().catch(() => ''))
    })
    const noSecrets = async () => {
      for (const secret of Object.values(w.secrets)) {
        await expect(student.locator('body')).not.toContainText(secret)
        expect(await student.content(), 'not in the DOM').not.toContain(secret)
      }
    }

    // Lessons, from the nav item.
    await student.goto('/student/home')
    await expect(h1(student, 'Trang chủ')).toBeVisible()
    const nav = student.getByRole('navigation', { name: 'Điều hướng học viên' })
    await nav.getByRole('link', { name: 'Buổi học' }).click()
    await expect(h1(student, 'Buổi học')).toBeFocused()
    await expect(student).toHaveTitle('Buổi học · Eng-LMS')
    await expect(nav.getByRole('link', { name: 'Buổi học' })).toHaveAttribute('aria-current', 'page')
    const upcoming = region(student, UPCOMING)
    const history = region(student, HISTORY)
    await expect(upcoming.getByRole('listitem')).toHaveCount(2)
    await expect(upcoming.getByRole('listitem').first()).toContainText('Đang diễn ra')
    await expect(upcoming.getByRole('listitem').nth(1)).toContainText(LONG_TITLE)
    // Join only for the lesson in its window; the next one's opens 15 minutes before it.
    const join = upcoming.getByRole('listitem').first().getByRole('link', { name: JOIN })
    await expect(join).toHaveAttribute('href', w.live.meetingUrl!)
    await expect(join).toHaveAttribute('target', '_blank')
    await expect(join).toHaveAttribute('rel', 'noopener noreferrer')
    await expect(upcoming.getByRole('listitem').nth(1).getByRole('link', { name: JOIN })).toHaveCount(0)
    // History newest first: the cancelled lesson (tomorrow), the completed one, the absent one.
    await expect(history.getByRole('listitem')).toHaveCount(3)
    await expect(history.getByRole('listitem').nth(0)).toContainText('Đã hủy')
    await expect(history.getByRole('listitem').nth(1)).toContainText('Hoàn thành')
    await expect(history.getByRole('listitem').nth(2)).toContainText('Vắng mặt')
    await expect(history.getByRole('button', { name: 'Xem thêm' })).toHaveCount(0)
    for (const box of await student.locator('main li').all())
      expect((await box.getByRole('link').first().boundingBox())!.height, 'a 44 px target').toBeGreaterThanOrEqual(44)
    await expectColumn(student)
    await noSecrets()
    // Keyboard only: the soon lesson's link and Join are reached by Tab.
    await tabTo(student, join)
    await tabTo(student, upcoming.getByRole('listitem').nth(1).getByRole('link').first())
    const texts = () => [upcoming.getByRole('listitem').nth(1).locator('bdi'), upcoming.getByRole('listitem').nth(1).getByRole('link').first()]
    await check(student, testInfo, 'student-lessons-populated', 'vi', texts())
    await inLanguage(student, 'en')
    await expect(h1(student, 'Lessons')).toBeVisible()
    await expect(upcoming.getByRole('listitem')).toHaveCount(2)
    await expect(history.getByRole('listitem').nth(1)).toContainText('Completed')
    await expect(upcoming.getByRole('listitem').nth(1)).toContainText(dayHeadingEn(w.soonDay, true))
    await check(student, testInfo, 'student-lessons-populated', 'en', texts())
    await inLanguage(student, 'vi')

    // The lesson in its window: Join, the time, the format.
    await upcoming.getByRole('listitem').first().getByRole('link').first().click()
    await expect(student).toHaveURL(`/student/lessons/${w.live.id}`)
    await expect(h1(student, 'Đang diễn ra')).toBeFocused()
    const detailJoin = student.getByRole('main').getByRole('link', { name: JOIN })
    await expect(detailJoin).toHaveAttribute('href', w.live.meetingUrl!)
    await expect(student.getByRole('main')).toContainText('Trực tuyến')
    await expectColumn(student)
    await check(student, testInfo, 'student-lesson-join', 'vi')
    await inLanguage(student, 'en')
    await expect(student.getByRole('main').getByRole('link', { name: JOIN })).toBeVisible()
    await check(student, testInfo, 'student-lesson-join', 'en')
    await inLanguage(student, 'vi')

    // Upcoming, before its window: no Join, a line saying when; the long topic as the h1.
    await student.goto(`/student/lessons/${w.soon.id}`)
    await expect(h1(student, LONG_TITLE)).toBeVisible()
    await expect(student.getByRole('main').getByRole('link', { name: JOIN })).toHaveCount(0)
    await expect(student.getByText('Nút Vào lớp hiện từ 15 phút trước giờ học.')).toBeVisible()
    await expect(student.getByRole('main')).toContainText(`19:00–20:00, ${dayHeading(w.soonDay, true)}`)
    await expect(student.getByRole('main')).not.toContainText('meet.example.com')
    await check(student, testInfo, 'student-lesson-upcoming', 'vi', [h1(student, LONG_TITLE)])
    await inLanguage(student, 'en')
    await expect(student.getByText('Join appears 15 minutes before the start.')).toBeVisible()
    await check(student, testInfo, 'student-lesson-upcoming', 'en', [h1(student, LONG_TITLE)])
    await inLanguage(student, 'vi')

    // Completed: the summary; no attendance note, no note.
    await student.goto(`/student/lessons/${w.past.id}`)
    await expect(h1(student, 'Thì hiện tại hoàn thành')).toBeVisible()
    await expect(student.getByText('Tóm tắt buổi học')).toBeVisible()
    const summary = student.getByText(/^Ôn thì hiện tại hoàn thành/)
    await expect(summary).toBeVisible()
    await expect(student.getByRole('main').getByRole('link', { name: JOIN })).toHaveCount(0)
    await noSecrets()
    await check(student, testInfo, 'student-lesson-completed', 'vi', [summary])
    await inLanguage(student, 'en')
    await expect(student.getByText('Lesson summary')).toBeVisible()
    await check(student, testInfo, 'student-lesson-completed', 'en', [summary])
    await inLanguage(student, 'vi')

    // Cancelled and absent: no reason, no attendance note.
    for (const lesson of [w.cancelled, w.absent]) {
      await student.goto(`/student/lessons/${lesson.id}`)
      await expect(student.getByRole('heading', { level: 1 })).toBeVisible()
      await expect(student.getByRole('main').getByText(/^(Đã hủy|Vắng mặt)$/)).toBeVisible()
      await noSecrets()
    }
    await expect(student.getByRole('main')).not.toContainText('Tóm tắt buổi học')

    // Another student's lesson: not found, with the way back.
    await student.goto(`/student/lessons/${w.foreign.id}`)
    await expect(h1(student, 'Không tìm thấy buổi học')).toBeVisible()
    await expect(student.getByRole('main')).not.toContainText('Của người khác')
    const back = student.getByRole('link', { name: 'Về danh sách buổi học' })
    await check(student, testInfo, 'student-lesson-not-found', 'vi')
    await inLanguage(student, 'en')
    await expect(h1(student, 'Lesson not found')).toBeVisible()
    await check(student, testInfo, 'student-lesson-not-found', 'en')
    await inLanguage(student, 'vi')
    await tabTo(student, back)
    await student.keyboard.press('Enter')
    await expect(h1(student, 'Buổi học')).toBeFocused()
    acceptStatus(consoleGuard, 404, `/api/v1/student/lessons/${w.foreign.id}`)

    // Home: the Next lesson card (the lesson in progress, with Join); its column within 40rem.
    await student.goto('/student/home')
    const card = region(student, NEXT)
    await expect(card.getByRole('listitem')).toContainText('Đang diễn ra')
    await expect(card.getByRole('link', { name: JOIN })).toHaveAttribute('href', w.live.meetingUrl!)
    await expect(card.getByRole('link').first()).toHaveAttribute('href', `/student/lessons/${w.live.id}`)
    await expectColumn(student)
    await noSecrets()
    await check(student, testInfo, 'student-home-next', 'vi')
    await inLanguage(student, 'en')
    await expect(region(student, NEXT).getByRole('listitem')).toContainText('Đang diễn ra')
    await check(student, testInfo, 'student-home-next', 'en')

    // AC2 over the wire: no student answer carried a planted text.
    expect(bodies.length).toBeGreaterThan(0)
    for (const secret of Object.values(w.secrets)) expect(bodies.join('\n')).not.toContain(secret)
    await w.context.close()
  })

  test('AC1: Join appears when the clock reaches 15 minutes before the start (re-evaluated each minute)', async ({
    page,
    browser,
    consoleGuard,
  }) => {
    await quietToday(page)
    await page.goto('/tutor/today')
    const t = token()
    const created = await apiStudent(page, { fullName: `Học Viên Giờ ${t}`, username: `e2e-sl-c-${t}-${token()}` })
    const start = Math.ceil((Date.now() + 20 * MINUTE) / MINUTE) * MINUTE
    const lesson = await apiLesson(page, {
      studentId: created.student.id,
      startsAt: new Date(start).toISOString(),
      durationMinutes: 30,
      title: 'Giờ vào lớp',
      meetingUrl: `https://meet.example.com/clock-${t}`,
    })
    const { context, page: student } = await studentSession(browser, created, consoleGuard)
    // Half a minute before the window: the page's minute tick (at the next minute boundary) opens it.
    await student.clock.install({ time: new Date(start - 15 * MINUTE - 30_000) })
    await student.goto(`/student/lessons/${lesson.id}`)
    await expect(h1(student, 'Giờ vào lớp')).toBeVisible()
    const join = student.getByRole('main').getByRole('link', { name: JOIN })
    await expect(join).toHaveCount(0)
    await expect(student.getByText('Nút Vào lớp hiện từ 15 phút trước giờ học.')).toBeVisible()
    await student.clock.runFor(30_000)
    await expect(join).toBeVisible()
    await expect(student.getByText('Nút Vào lớp hiện từ 15 phút trước giờ học.')).toHaveCount(0)
    await join.focus()
    // Past the end, at the next tick: a focused Join stays until it loses focus (never drops focus to the page), then goes.
    await student.clock.setSystemTime(new Date(start + 31 * MINUTE))
    await student.clock.runFor(MINUTE)
    await expectFocusNotLost(student)
    await expect(join).toBeFocused()
    await student.getByRole('heading', { level: 1 }).focus()
    await expect(join).toHaveCount(0)
    await context.close()
  })

  // T-M3.13 (QA-5): split from one test (20 s alone, 31 s under the gate's load): first use; loading and error per language; Load more.
  test('AC1, AC5: first use; vi and en', async ({ page, browser, consoleGuard }, testInfo) => {
    await quietToday(page)
    await page.goto('/tutor/today')
    const t = token()
    const empty = await apiStudent(page, { fullName: `Học Viên Mới ${t}`, username: `e2e-sl-e-${t}-${token()}` })

    // First use (Home's empty line too).
    const first = await studentSession(browser, empty, consoleGuard)
    for (const lang of ['vi', 'en'] as const) {
      await first.page.goto('/student/home')
      if (lang === 'en') await inLanguage(first.page, 'en')
      await expect(region(first.page, NEXT)).toContainText(
        lang === 'vi' ? 'Chưa có buổi học nào trong 30 ngày tới.' : 'No lessons in the next 30 days.',
      )
      await expectColumn(first.page)
      await check(first.page, testInfo, 'student-home-next-none', lang)
      await first.page.goto('/student/lessons')
      await expect(
        first.page.getByRole('heading', { level: 3, name: lang === 'vi' ? 'Chưa có buổi học nào' : 'No lessons yet' }),
      ).toBeVisible()
      await expect(region(first.page, UPCOMING)).toContainText(
        lang === 'vi' ? 'Không có buổi học nào trong 30 ngày tới.' : 'No lessons in the next 30 days.',
      )
      await check(first.page, testInfo, 'student-lessons-empty', lang)
    }
    await first.context.close()
  })

  // Loading (the skeleton after 150 ms) and error (Try again recovers), one test per language (T-M3.13 QA-5).
  for (const lang of ['vi', 'en'] as const) {
    test(`AC1, AC5: loading and error; ${lang}`, async ({ page, browser, consoleGuard }, testInfo) => {
      await quietToday(page)
      await page.goto('/tutor/today')
      const t = token()
      const empty = await apiStudent(page, { fullName: `Học Viên Mới ${t}`, username: `e2e-sl-e-${t}-${token()}` })
      const first = await studentSession(browser, empty, consoleGuard)
      await first.page.goto('/student/lessons')
      await inLanguage(first.page, lang)
      let release!: () => void
      const held = new Promise<void>((resolve) => (release = resolve))
      await first.page.route(lessonsApi, async (route) => {
        await held
        await route.fallback()
      })
      await first.page.reload()
      await expect(first.page.locator('main output[aria-busy="true"]')).toHaveCount(2)
      await expect(first.page.locator('main output[aria-busy="true"] [data-shown]')).toHaveCount(2)
      await check(first.page, testInfo, 'student-lessons-loading', lang)
      release()
      await first.page.unrouteAll({ behavior: 'wait' })
      await first.page.route(lessonsApi, (route) =>
        route.fulfill({ status: 503, contentType: 'application/problem+json', body: '{"status":503}' }),
      )
      await first.page.reload()
      await expect(first.page.getByRole('alert')).toHaveCount(2, { timeout: 10_000 })
      const retry = region(first.page, UPCOMING).getByRole('button', { name: lang === 'vi' ? 'Thử lại' : 'Try again' })
      await check(first.page, testInfo, 'student-lessons-error', lang, [
        first.page.getByRole('alert').first().getByText(lang === 'vi' ? 'Kiểm tra kết nối rồi thử lại.' : 'Check your connection and try again.'),
      ])
      await first.page.unrouteAll({ behavior: 'wait' })
      await tabTo(first.page, retry)
      await first.page.keyboard.press('Enter')
      await expect(first.page.getByRole('heading', { level: 2, name: UPCOMING })).toBeFocused()
      await expect(region(first.page, UPCOMING).getByRole('alert')).toHaveCount(0)
      acceptStatus(consoleGuard, 503, '/api/v1/student/lessons')
      await first.context.close()
    })
  }

  test('AC1, AC5: Load more (focus stays on it, then the first new lesson); vi and en', async ({
    page,
    browser,
    consoleGuard,
  }, testInfo) => {
    await quietToday(page)
    await page.goto('/tutor/today')
    const t = token()
    const busy = await apiStudent(page, { fullName: `Học Viên Nhiều ${t}`, username: `e2e-sl-m-${t}-${token()}` })
    // 41 past lessons (history pages of 20): Load more twice.
    await Promise.all(
      Array.from({ length: 41 }, (_, i) =>
        apiLesson(page, { studentId: busy.student.id, startsAt: at(addDays(today(), -3 - i), '10:00'), title: `Buổi ${i + 1}` }),
      ),
    )

    // Load more: focus stays on the button while pages remain, then moves to the first new lesson.
    const many = await studentSession(browser, busy, consoleGuard)
    await many.page.goto('/student/lessons')
    const history = region(many.page, HISTORY)
    await expect(history.getByRole('listitem')).toHaveCount(20)
    const more = history.getByRole('button', { name: 'Xem thêm' })
    await tabTo(many.page, more, 80)
    await many.page.keyboard.press('Enter')
    await expect(history.getByRole('listitem')).toHaveCount(40)
    await expect(more).toBeFocused()
    await many.page.keyboard.press('Enter')
    await expect(history.getByRole('listitem')).toHaveCount(41)
    await expect(more).toHaveCount(0)
    await expect(history.getByRole('listitem').nth(40).getByRole('link').first()).toBeFocused()
    await expectFocusNotLost(many.page)
    await expect(history.getByRole('listitem').nth(40)).toContainText('Buổi 41')
    await check(many.page, testInfo, 'student-lessons-more', 'vi')
    await inLanguage(many.page, 'en')
    await expect(region(many.page, HISTORY).getByRole('button', { name: 'Load more' })).toBeVisible()
    await check(many.page, testInfo, 'student-lessons-more', 'en')
    await many.context.close()
  })
})
