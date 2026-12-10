import type { Page } from '@playwright/test'
import { apiCall, TUTOR_STATE } from '../support/auth'
import {
  expectFocusNotLost,
  expectNoHorizontalScroll,
  expectNoMidWordBreak,
  expectSettledAccessible,
} from '../support/checks'
import { evidenceRecord } from '../support/evidence'
import { accept, acceptStatus, expect, test } from '../support/fixtures'
import {
  addDays,
  apiLesson,
  at,
  dayHeading,
  getLesson,
  lessonStudent,
  pickStudent,
  runIndex,
  slotDay,
  tabTo,
  today,
} from '../support/lessons'
import { StepCounter } from '../support/steps'
import { h1, shot, toastRegion, wide } from '../support/students'

// T-M3.3 AC3 (F3 ≤ 5 steps from the Schedule button and from `?student=`, the defaults of design §9, the stored instant
// with the account zone ≠ the browser zone), AC4 (the overlap warning), AC5 (the detail, Join), AC6 (each transition
// where legal, confirmations, pending, the stale-version choice), AC8 (d) (the start page after a shell chunk failure)
// and AC9 (axe, overflow, mid-word breaks, keyboard-only F3 and transitions). Lessons sit on each test's own days
// (support/lessons.ts), so the overlap check never sees another run's lessons.

test.use({ storageState: TUTOR_STATE })

const field = {
  student: (page: Page) => page.getByRole('combobox', { name: 'Học viên (bắt buộc)' }),
  date: (page: Page) => page.getByLabel('Ngày (bắt buộc)'),
  time: (page: Page) => page.getByLabel('Giờ bắt đầu (bắt buộc)'),
  duration: (page: Page) => page.getByRole('textbox', { name: 'Thời lượng tính bằng phút (bắt buộc)' }),
  link: (page: Page) => page.getByRole('textbox', { name: 'Link lớp học' }),
  note: (page: Page) => page.getByRole('textbox', { name: 'Ghi chú riêng' }),
  title: (page: Page) => page.getByRole('textbox', { name: 'Chủ đề' }),
}
const submit = (page: Page) => page.getByRole('button', { name: 'Lên lịch', exact: true })
const action = (page: Page, name: string) => page.getByRole('main').getByRole('button', { name, exact: true })
const badge = (page: Page) => page.getByRole('main').locator('header').getByText(/^(Đã lên lịch|Hoàn thành|Vắng mặt|Đã hủy|Đã dời lịch)$/)
const toastText = (page: Page, text: string) => toastRegion(page).getByText(text)
const same = (a: string, b: string) => expect(Date.parse(a)).toBe(Date.parse(b))
const lessonId = (page: Page) => /\/tutor\/lessons\/([0-9a-f-]{36})$/.exec(page.url())![1]!

test.describe('F3: schedule a lesson', () => {
  test('AC3: from the Schedule button, ≤ 5 steps with the defaults of the last lesson', async ({ page }, testInfo) => {
    const student = await lessonStudent(page, 'F3 nút')
    // The last lesson: 6 days ago (the weekday of tomorrow) at a per-run hour, 45 minutes online.
    const hour = `${String(runIndex(testInfo)).padStart(2, '0')}:00`
    const link = `https://meet.example.com/f3-${student.id.slice(0, 8)}`
    await apiLesson(page, {
      studentId: student.id,
      startsAt: at(addDays(today(), -6), hour),
      durationMinutes: 45,
      meetingUrl: link,
    })
    await page.goto('/tutor/schedule')
    await expect(h1(page, 'Lịch dạy')).toBeVisible()

    const steps = new StepCounter()
    await steps.step('Schedule → Schedule lesson', async () => {
      await page.getByRole('main').getByRole('link', { name: 'Lên lịch buổi học' }).first().click()
      await expect(h1(page, 'Lên lịch buổi học')).toBeFocused()
    })
    await steps.step('Student (the defaults follow)', async () => {
      await pickStudent(page, field.student(page), student.fullName)
      await expect(field.date(page)).toHaveValue(addDays(today(), 1))
      await expect(field.time(page)).toHaveValue(hour)
      await expect(field.duration(page)).toHaveValue('45')
      await expect(field.link(page)).toHaveValue(link)
      await expect(page.getByRole('radio', { name: '45 phút' })).toBeChecked()
    })
    await expectSettledAccessible(page)
    await shot(page, testInfo, 'new-defaults')
    await steps.step('Schedule', async () => {
      await submit(page).click()
      await expect(page).toHaveURL(/\/tutor\/lessons\/[0-9a-f-]{36}$/)
      await expect(toastText(page, 'Đã lên lịch buổi học')).toBeVisible()
    })
    steps.expectAtMost(5)
    await evidenceRecord(testInfo, 'steps-f3-button', { steps: steps.steps, count: steps.count })
    const lesson = await getLesson(page, lessonId(page))
    same(lesson.startsAt, at(addDays(today(), 1), hour))
    expect(lesson).toMatchObject({ studentId: student.id, durationMinutes: 45, meetingUrl: link, status: 'SCHEDULED' })
  })

  test.describe(() => {
    // The browser in New York, the account in Ho Chi Minh City (UTC+7): the wall time is the account's.
    test.use({ timezoneId: 'America/New_York' })

    test('AC3: from ?student=, ≤ 5 steps with a private note; the account zone, not the browser zone, is stored', async ({
      page,
    }, testInfo) => {
      const student = await lessonStudent(page, 'F3 URL')
      const d = slotDay(testInfo, 3)
      const steps = new StepCounter()
      await steps.step('Open Schedule lesson for the student', async () => {
        await page.goto(`/tutor/lessons/new?student=${student.id}`)
        await expect(h1(page, 'Lên lịch buổi học')).toBeVisible()
        await expect(field.student(page)).toHaveValue(student.fullName)
      })
      await expect(page.getByText('Giờ theo múi giờ Asia/Ho_Chi_Minh.')).toBeVisible()
      await steps.step('Date', () => field.date(page).fill(d))
      await steps.step('Time', () => field.time(page).fill('09:00'))
      await steps.step('Private note', () => field.note(page).fill('Ôn lại thì hiện tại hoàn thành.'))
      await expectSettledAccessible(page)
      await shot(page, testInfo, 'new-filled')
      await steps.step('Schedule', async () => {
        await submit(page).click()
        await expect(page).toHaveURL(/\/tutor\/lessons\/[0-9a-f-]{36}$/)
      })
      steps.expectAtMost(5)
      await evidenceRecord(testInfo, 'steps-f3-url', { steps: steps.steps, count: steps.count })
      const lesson = await getLesson(page, lessonId(page))
      // 09:00 in Ho Chi Minh City = 02:00Z (in New York it would have been 14:00Z).
      same(lesson.startsAt, `${d}T02:00:00Z`)
      expect(lesson.notes).toHaveLength(1)
      await expect(page.getByRole('main')).toContainText(`09:00–10:00, ${dayHeading(d, true)}`)
    })
  })

  test('AC3: errors: required fields, the summary and its focus; an invalid link', async ({ page }, testInfo) => {
    await page.goto('/tutor/lessons/new')
    await expect(h1(page, 'Lên lịch buổi học')).toBeVisible()
    await field.date(page).fill('')
    await field.duration(page).fill('4')
    await field.link(page).fill('javascript:alert(1)')
    await submit(page).click()
    const summary = page.getByRole('alert').filter({ hasText: 'Chưa lưu được buổi học' })
    await expect(summary).toBeFocused()
    await expect(summary.getByRole('link')).toHaveText([
      'Trường này là bắt buộc.',
      'Trường này là bắt buộc.',
      'Nhập số phút từ 5 đến 600.',
      'Nhập link bắt đầu bằng http:// hoặc https://.',
    ])
    await expectSettledAccessible(page)
    await shot(page, testInfo, 'new-errors')
    await summary.getByRole('link').first().click()
    await expect(field.student(page)).toBeFocused()
  })
})

test('AC4: an overlap shows the warning; Change time returns to the time; Schedule anyway saves', async ({
  page,
  consoleGuard,
}, testInfo) => {
  const other = await lessonStudent(page, 'Trùng giờ khác')
  const student = await lessonStudent(page, 'Trùng giờ')
  const d = slotDay(testInfo, 4)
  await apiLesson(page, { studentId: other.id, startsAt: at(d, '10:00') })
  await page.goto(`/tutor/lessons/new?student=${student.id}`)
  await expect(field.student(page)).toHaveValue(student.fullName)
  await field.date(page).fill(d)
  await field.time(page).fill('10:30')
  await submit(page).click()
  const warning = page.getByRole('alert').filter({ hasText: 'Trùng giờ với buổi học khác' })
  await expect(warning).toContainText(`10:00–11:00, ${dayHeading(d)} · ${other.fullName}`)
  await expect(warning.locator('..')).toBeFocused()
  acceptStatus(consoleGuard, 409, '/api/v1/tutor/lessons')
  await page.keyboard.press('Tab')
  await expect(warning.getByRole('button', { name: 'Vẫn lên lịch' })).toBeFocused()
  await expectSettledAccessible(page)
  await shot(page, testInfo, 'overlap-warning')

  await warning.getByRole('button', { name: 'Đổi giờ' }).click()
  await expect(field.time(page)).toBeFocused()
  await expect(warning).toHaveCount(0)
  await field.time(page).fill('10:45')
  await submit(page).click()
  await expect(warning).toBeVisible()
  await warning.getByRole('button', { name: 'Vẫn lên lịch' }).click()
  await expect(page).toHaveURL(/\/tutor\/lessons\/[0-9a-f-]{36}$/)
  acceptStatus(consoleGuard, 409, '/api/v1/tutor/lessons')
  same((await getLesson(page, lessonId(page))).startsAt, at(d, '10:45'))
})

test('AC5, AC6: the detail; Join; complete, reopen, absent, cancel (confirmed), edit, reschedule', async ({
  page,
  context,
}, testInfo) => {
  const student = await lessonStudent(page, 'Chi tiết')
  const d = slotDay(testInfo, 5)
  const title =
    'Ôn tập ngữ pháp thì quá khứ hoàn thành và luyện viết đoạn văn kể lại một chuyến đi đáng nhớ cùng gia đình'
  const url = `https://meet.example.com/${student.id}`
  const lesson = await apiLesson(page, { studentId: student.id, startsAt: at(d, '09:00'), title, meetingUrl: url })
  await page.goto(`/tutor/lessons/${lesson.id}`)
  await expect(h1(page, title)).toBeVisible()
  const main = page.getByRole('main')
  await expect(main.getByRole('link', { name: student.fullName })).toHaveAttribute('href', `/tutor/students/${student.id}`)
  await expect(main).toContainText(`09:00–10:00, ${dayHeading(d, true)}`)
  await expect(main).toContainText('60 phút')
  await expect(main).toContainText('Trực tuyến')
  const join = main.getByRole('link', { name: 'Vào lớp (mở trong tab mới)' })
  await expect(join).toHaveAttribute('href', url)
  await expect(join).toHaveAttribute('target', '_blank')
  await expect(join).toHaveAttribute('rel', 'noopener noreferrer')
  await context.route('https://meet.example.com/**', (route) => route.fulfill({ body: 'meeting', contentType: 'text/plain' }))
  const popup = context.waitForEvent('page')
  await join.click()
  expect((await popup).url()).toBe(url)
  await (await popup).close()
  for (const name of ['Hoàn thành', 'Vắng mặt', 'Dời lịch', 'Sửa buổi học', 'Hủy buổi', 'Xóa'])
    await expect(action(page, name)).toBeVisible()
  await expect(action(page, 'Mở lại')).toHaveCount(0)
  await expectNoMidWordBreak(h1(page, title))
  await expectSettledAccessible(page)
  await shot(page, testInfo, 'detail-scheduled')

  // Complete: its pending state, then the heading keeps focus; Reopen is offered until the window ends.
  let release: () => void = () => undefined
  const held = new Promise<void>((resolve) => (release = resolve))
  await page.route('**/complete', async (route) => {
    await held
    await route.fallback()
  })
  await action(page, 'Hoàn thành').click()
  await expect(action(page, 'Đang lưu…')).toBeVisible()
  await expect(action(page, 'Vắng mặt')).toBeDisabled()
  release()
  await expect(toastText(page, 'Đã đánh dấu hoàn thành')).toBeVisible()
  await expect(badge(page)).toHaveText('Hoàn thành')
  await expect(h1(page, title)).toBeFocused()
  await expect(action(page, 'Mở lại')).toBeVisible()
  await expect(main).toContainText('Có thể mở lại đến')
  for (const name of ['Hoàn thành', 'Vắng mặt', 'Dời lịch', 'Hủy buổi', 'Xóa']) await expect(action(page, name)).toHaveCount(0)
  await shot(page, testInfo, 'detail-completed')
  await action(page, 'Mở lại').click()
  await expect(badge(page)).toHaveText('Đã lên lịch')
  await expect(h1(page, title)).toBeFocused()

  await action(page, 'Vắng mặt').click()
  await expect(badge(page)).toHaveText('Vắng mặt')
  await action(page, 'Mở lại').click()
  await expect(badge(page)).toHaveText('Đã lên lịch')

  // Cancel: a confirmation; Keep returns focus to the button; Cancel lesson with a reason.
  await action(page, 'Hủy buổi').click()
  const dialog = page.getByRole('alertdialog', { name: `Hủy buổi học lúc 09:00, ${dayHeading(d)}?` })
  await expect(dialog.getByRole('button', { name: 'Giữ buổi học' })).toBeFocused()
  await expectSettledAccessible(page)
  await shot(page, testInfo, 'detail-cancel-dialog')
  await dialog.getByRole('button', { name: 'Giữ buổi học' }).click()
  await expect(action(page, 'Hủy buổi')).toBeFocused()
  await action(page, 'Hủy buổi').click()
  await dialog.getByRole('textbox', { name: 'Lý do (không bắt buộc)' }).fill('Học viên bị ốm')
  await dialog.getByRole('button', { name: 'Hủy buổi' }).click()
  await expect(toastText(page, 'Đã hủy buổi học')).toBeVisible()
  await expect(badge(page)).toHaveText('Đã hủy')
  await expect(h1(page, title)).toBeFocused()
  await expect(main).toContainText('Học viên bị ốm')
  await action(page, 'Mở lại').click()
  await expect(badge(page)).toHaveText('Đã lên lịch')

  // Edit in place: Save, a toast, focus back on Edit lesson.
  await action(page, 'Sửa buổi học').click()
  const edit = page.getByRole('form', { name: 'Sửa buổi học' })
  await expect(edit).toBeVisible()
  await expectSettledAccessible(page)
  await shot(page, testInfo, 'detail-edit')
  await edit.getByRole('textbox', { name: 'Chủ đề' }).fill('Luyện nghe')
  await edit.getByRole('textbox', { name: 'Ghi chú điểm danh' }).fill('Đến muộn 5 phút')
  await edit.getByRole('button', { name: 'Lưu' }).click()
  await expect(toastText(page, 'Đã lưu')).toBeVisible()
  await expect(h1(page, 'Luyện nghe')).toBeVisible()
  await expect(action(page, 'Sửa buổi học')).toBeFocused()
  await expect(main).toContainText('Đến muộn 5 phút')

  // Reschedule: a form like create (a sheet below 768 px); the new lesson opens, both linked.
  await action(page, 'Dời lịch').click()
  const form = page.getByRole('form', { name: 'Dời lịch buổi học' })
  if (!wide(page)) await expect(page.getByRole('dialog', { name: 'Dời lịch buổi học' })).toBeVisible()
  await expectSettledAccessible(page)
  await shot(page, testInfo, 'detail-reschedule')
  // The same day, later (another run's lessons sit on the neighbouring days: support/lessons.ts `slotDay`).
  await form.getByLabel('Giờ bắt đầu (bắt buộc)').fill('15:00')
  await form.getByRole('button', { name: 'Dời lịch', exact: true }).click()
  await expect(toastText(page, 'Đã dời lịch buổi học')).toBeVisible()
  await expect(page).not.toHaveURL(new RegExp(lesson.id))
  await expect(h1(page, 'Luyện nghe')).toBeFocused()
  await expect(main).toContainText(`15:00–16:00, ${dayHeading(d, true)}`)
  await main.getByRole('link', { name: 'Mở buổi học trước đó' }).click()
  await expect(page).toHaveURL(new RegExp(lesson.id))
  await expect(badge(page)).toHaveText('Đã dời lịch')
  await expect(main.getByRole('link', { name: 'Mở buổi học mới' })).toBeVisible()
  await expect(main.getByRole('button')).toHaveCount(0)
  await expectSettledAccessible(page)
})

test('AC6: delete (only when deletable, confirmed) goes to the schedule; a stale version offers reload or keep', async ({
  page,
  consoleGuard,
}, testInfo) => {
  const student = await lessonStudent(page, 'Xóa buổi')
  const d = slotDay(testInfo, 6)
  const doomed = await apiLesson(page, { studentId: student.id, startsAt: at(d, '08:00') })
  await page.goto(`/tutor/lessons/${doomed.id}`)
  await action(page, 'Xóa').click()
  const dialog = page.getByRole('alertdialog', { name: `Xóa buổi học lúc 08:00, ${dayHeading(d)}?` })
  await expect(dialog).toContainText('không thể khôi phục')
  await shot(page, testInfo, 'detail-delete-dialog')
  await dialog.getByRole('button', { name: 'Xóa buổi học' }).click()
  await expect(page).toHaveURL(new RegExp(`/tutor/schedule\\?date=${d}$`))
  await expect(h1(page, 'Lịch dạy')).toBeFocused()
  await expect(toastText(page, 'Đã xóa buổi học')).toBeVisible()
  expect((await apiCall(page, 'GET', `/api/v1/tutor/lessons/${doomed.id}`)).status).toBe(404)
  acceptStatus(consoleGuard, 404, `/api/v1/tutor/lessons/${doomed.id}`)

  // A lesson with a note is not deletable: no Delete.
  const noted = await apiLesson(page, { studentId: student.id, startsAt: at(d, '10:00'), note: 'Ghi chú riêng' })
  await page.goto(`/tutor/lessons/${noted.id}`)
  await expect(action(page, 'Hoàn thành')).toBeVisible()
  await expect(action(page, 'Xóa')).toHaveCount(0)

  // Stale: another tab changed the lesson; Keep my changes closes the dialog, Reload shows the latest.
  expect((await apiCall(page, 'PATCH', `/api/v1/tutor/lessons/${noted.id}`, { version: 0, title: 'Đổi ở tab khác' })).status).toBe(200)
  await action(page, 'Hoàn thành').click()
  const conflict = page.getByRole('alertdialog', { name: 'Đã có thay đổi ở nơi khác' })
  await expect(conflict).toBeVisible()
  await expectSettledAccessible(page)
  await shot(page, testInfo, 'detail-conflict')
  await conflict.getByRole('button', { name: 'Giữ thay đổi của tôi' }).click()
  await expect(conflict).toHaveCount(0)
  await expectFocusNotLost(page)
  await action(page, 'Hoàn thành').click()
  await conflict.getByRole('button', { name: 'Tải lại' }).click()
  await expect(h1(page, 'Đổi ở tab khác')).toBeFocused()
  await action(page, 'Hoàn thành').click()
  await expect(badge(page)).toHaveText('Hoàn thành')
  acceptStatus(consoleGuard, 409, `/api/v1/tutor/lessons/${noted.id}/complete`)
})

test('AC9: keyboard only: F3 and each transition', async ({ page }, testInfo) => {
  const student = await lessonStudent(page, 'Bàn phím')
  const d = slotDay(testInfo, 7)
  await page.goto('/tutor/schedule')
  await expect(h1(page, 'Lịch dạy')).toBeVisible()
  await tabTo(page, page.getByRole('main').getByRole('link', { name: 'Lên lịch buổi học' }).first())
  await page.keyboard.press('Enter')
  await expect(h1(page, 'Lên lịch buổi học')).toBeFocused()
  await tabTo(page, field.student(page))
  await page.keyboard.type(student.fullName)
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')
  await expect(field.student(page)).toHaveValue(student.fullName)
  await tabTo(page, field.date(page))
  // Chromium's en-US date segments: month, day, year.
  await page.keyboard.type(`${d.slice(5, 7)}${d.slice(8)}${d.slice(0, 4)}`)
  await expect(field.date(page)).toHaveValue(d)
  await tabTo(page, field.time(page))
  await page.keyboard.type('0700A') // hour, minute, AM (en-US segments)
  await expect(field.time(page)).toHaveValue('07:00')
  await tabTo(page, submit(page))
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/\/tutor\/lessons\/[0-9a-f-]{36}$/)
  same((await getLesson(page, lessonId(page))).startsAt, at(d, '07:00'))

  const press = async (name: string) => {
    await tabTo(page, action(page, name))
    await page.keyboard.press('Enter')
  }
  await press('Hoàn thành')
  await expect(badge(page)).toHaveText('Hoàn thành')
  await press('Mở lại')
  await expect(badge(page)).toHaveText('Đã lên lịch')
  await press('Vắng mặt')
  await expect(badge(page)).toHaveText('Vắng mặt')
  await press('Mở lại')
  await press('Hủy buổi')
  const cancel = page.getByRole('alertdialog')
  await expect(cancel.getByRole('button', { name: 'Giữ buổi học' })).toBeFocused()
  await page.keyboard.press('Shift+Tab')
  await expect(cancel.getByRole('button', { name: 'Hủy buổi' })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(badge(page)).toHaveText('Đã hủy')
  await press('Mở lại')
  await expect(badge(page)).toHaveText('Đã lên lịch')
  await press('Dời lịch')
  const form = page.getByRole('form', { name: 'Dời lịch buổi học' })
  await tabTo(page, form.getByLabel('Giờ bắt đầu (bắt buộc)'))
  await page.keyboard.type('0800A')
  await tabTo(page, form.getByRole('button', { name: 'Dời lịch', exact: true }))
  await page.keyboard.press('Enter')
  await expect(toastText(page, 'Đã dời lịch buổi học')).toBeVisible()
  // The new lesson has an earlier one rescheduled into it: not deletable. A fresh one is.
  const fresh = await apiLesson(page, { studentId: student.id, startsAt: at(d, '12:00') })
  await page.goto(`/tutor/lessons/${fresh.id}`)
  await expect(h1(page, /^Buổi học với/)).toBeVisible()
  await press('Xóa')
  const remove = page.getByRole('alertdialog')
  await expect(remove.getByRole('button', { name: 'Giữ buổi học' })).toBeFocused()
  await page.keyboard.press('Shift+Tab')
  await page.keyboard.press('Enter')
  await expect(h1(page, 'Lịch dạy')).toBeFocused()
})

test('AC8 (T-M2.39 (d)): after the tutor shell chunk fails, the start-page link loads a working start page', async ({
  page,
  consoleGuard,
}) => {
  await page.goto('/forbidden')
  await expect(page.getByRole('link', { name: 'Về trang chính của bạn' })).toBeVisible()
  const chunk = /\/assets\/TutorShell-[^/]+\.js$/
  await page.route(chunk, (route) => route.abort())
  await page.getByRole('link', { name: 'Về trang chính của bạn' }).click()
  await expect(h1(page, 'Không tải được trang này')).toBeFocused({ timeout: 5000 })
  await page.unroute(chunk)
  await page.getByRole('link', { name: 'Về trang đầu' }).click()
  await expect(h1(page, 'Hôm nay')).toBeVisible()
  await expect(page).toHaveURL(/\/tutor\/today$/)
  await expectNoHorizontalScroll(page)
  accept(consoleGuard, (e) => /ERR_FAILED|TutorShell/.test(e))
})
