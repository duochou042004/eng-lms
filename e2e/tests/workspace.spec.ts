import type { Locator, Page } from '@playwright/test'
import { apiCall, TUTOR_STATE } from '../support/auth'
import {
  expectFocusNotLost,
  expectNoHorizontalScroll,
  expectNoMidWordBreak,
  expectSettledAccessible,
} from '../support/checks'
import { evidenceRecord } from '../support/evidence'
import { acceptStatus, expect, test } from '../support/fixtures'
import { addDays, apiLesson, at, dayHeading, dayHeadingEn, getLesson, slotDay, tabTo, today } from '../support/lessons'
import { quietToday } from '../support/shell'
import { StepCounter } from '../support/steps'
import { apiStudent, h1, shot, toastRegion, token, wide } from '../support/students'

// T-M3.5 AC1 (the workspace tabs, the Overview at the index, the header actions, F3 from the header), AC2 (the Lessons
// tab), AC3/AC4 (notes on the Notes tab and the lesson detail; Add note in ≤ 2 steps), AC6 (the students list's next
// lesson column and sort URL), AC7 (axe, overflow, mid-word breaks, 44 px targets, keyboard-only notes) and AC9 (one date
// format per locale on the lesson detail), each screen in vi and en (DEC-218, DEC-220).

test.use({ storageState: TUTOR_STATE })

const MINUTE = 60_000
const tabs = (page: Page) => page.getByRole('navigation', { name: /^(Các mục của học viên|Student's sections)$/ })
const region = (page: Page, name: string) => page.getByRole('region', { name, exact: true })
const target = async (control: Locator) =>
  expect((await control.boundingBox())!.height, 'a 44 px target').toBeGreaterThanOrEqual(44)

/** A student with a completed lesson 2 days ago (summary, private note) and a lesson starting in 5 minutes (Join open). */
async function studentWithLessons(page: Page, label: string) {
  await quietToday(page)
  await page.goto('/tutor/today')
  const t = token()
  const { student } = await apiStudent(page, { fullName: `${label} ${t}`, username: `e2e-ws-${t}-${token()}` })
  const pastDay = addDays(today(), -2)
  const past = await apiLesson(page, {
    studentId: student.id,
    startsAt: at(pastDay, '09:00'),
    title: 'Thì hiện tại hoàn thành',
    meetingUrl: 'https://meet.example.com/past',
    note: 'Còn nhầm **have/has**; ôn lại bài 3 trước buổi sau.',
  })
  const summary = await apiCall(page, 'PATCH', `/api/v1/tutor/lessons/${past.id}`, {
    version: past.version,
    summaryForStudent: 'Ôn thì hiện tại hoàn thành với already, yet, just. Làm bài 3 và bài 4 trong sách.',
  })
  expect(summary.status).toBe(200)
  const completed = await apiCall(page, 'POST', `/api/v1/tutor/lessons/${past.id}/complete`, { version: past.version + 1 })
  expect(completed.status).toBe(200)
  const soon = new Date(Math.ceil((Date.now() + 5 * MINUTE) / MINUTE) * MINUTE).toISOString()
  const next = await apiLesson(page, {
    studentId: student.id,
    startsAt: soon,
    title: 'Luyện nói chủ đề du lịch',
    meetingUrl: `https://meet.example.com/ws-${t}`,
  })
  return { student, past, pastDay, next }
}

/** The 44 px targets and the tab bar that never wraps (UI rules: it scrolls in its own box below 768 px). */
async function checkTabBar(page: Page) {
  const links = tabs(page).getByRole('link')
  await expect(links).toHaveCount(4)
  const tops = new Set<number>()
  for (const link of await links.all()) {
    await target(link)
    tops.add(Math.round((await link.boundingBox())!.y))
    await expectNoMidWordBreak(link)
  }
  expect(tops.size, 'the tabs on one row').toBe(1)
  await expectNoHorizontalScroll(page)
}

test.describe('the student workspace', () => {
  test('AC1, AC2: the index is the Overview (Next lesson with Join, Last lesson); the tabs; the Lessons tab', async ({
    page,
  }, testInfo) => {
    const { student, past, pastDay, next } = await studentWithLessons(page, 'Tổng quan')
    await page.goto(`/tutor/students/${student.id}`)
    await expect(h1(page, student.fullName)).toBeVisible()
    await expect(tabs(page).getByRole('link', { name: 'Tổng quan' })).toHaveAttribute('aria-current', 'page')
    await checkTabBar(page)
    // Header: the next lesson with Join (inside its window), Schedule lesson, Add note.
    const header = page.getByRole('main').locator('header')
    await expect(header.getByRole('link', { name: /^Buổi học tới:/ })).toHaveAttribute('href', `/tutor/lessons/${next.id}`)
    const join = header.getByRole('link', { name: /^Vào lớp/ })
    await expect(join).toHaveAttribute('href', next.meetingUrl!)
    await expect(join).toHaveAttribute('target', '_blank')
    await expect(join).toHaveAttribute('rel', 'noopener noreferrer')
    await target(join)
    await target(header.getByRole('link', { name: 'Lên lịch buổi học' }))
    await target(header.getByRole('link', { name: 'Thêm ghi chú' }))
    // Overview: Next lesson (Join, Open), Last lesson (status, summary, the private note's excerpt).
    const nextCard = region(page, 'Buổi học tới')
    await expect(nextCard).toContainText('Luyện nói chủ đề du lịch')
    await expect(nextCard.getByRole('link', { name: /^Vào lớp/ })).toBeVisible()
    const last = region(page, 'Buổi học trước')
    await expect(last).toContainText(`09:00–10:00, ${dayHeading(pastDay, true)}`)
    await expect(last.getByText('Hoàn thành', { exact: true })).toBeVisible()
    await expect(last).toContainText('Ôn thì hiện tại hoàn thành')
    await expect(last.getByText('Ghi chú riêng')).toBeVisible()
    await expect(last).toContainText('Còn nhầm have/has')
    await expect(last.locator('strong')).toHaveText('have/has')
    for (const text of [last.getByText('Ôn thì hiện tại hoàn thành'), last.getByText('Còn nhầm')]) await expectNoMidWordBreak(text)
    await expectSettledAccessible(page)
    await shot(page, testInfo, 'workspace-overview-vi')
    // "What did we do last time?": one click from the student page.
    const open = last.getByRole('link', { name: /^Mở buổi học/ })
    await target(open)
    await open.click()
    await expect(page).toHaveURL(`/tutor/lessons/${past.id}`)
    await page.goBack()

    // The Lessons tab: a tab switch focuses its panel heading; upcoming then history, newest first.
    await tabs(page).getByRole('link', { name: 'Buổi học' }).click()
    await expect(page.getByRole('heading', { level: 2, name: 'Sắp tới' })).toBeFocused()
    await expect(tabs(page).getByRole('link', { name: 'Buổi học' })).toHaveAttribute('aria-current', 'page')
    await expect(region(page, 'Sắp tới')).toContainText('Luyện nói chủ đề du lịch')
    const history = region(page, 'Đã học')
    await expect(history.getByRole('listitem')).toHaveCount(1)
    await expect(history).toContainText('Hoàn thành')
    await expect(history.getByText('Ghi chú riêng')).toBeVisible()
    await expectNoMidWordBreak(history.getByRole('link').first())
    await expectSettledAccessible(page)
    await shot(page, testInfo, 'workspace-lessons-vi')
    // The Profile tab keeps the T-M2.14 view.
    await tabs(page).getByRole('link', { name: 'Hồ sơ' }).click()
    await expect(page.getByRole('heading', { level: 2, name: 'Thông tin cá nhân' })).toBeFocused()
    await expect(page).toHaveURL(`/tutor/students/${student.id}/profile`)
  })

  test('AC1: F3 from the header Schedule lesson, the student preselected, ≤ 5 steps', async ({ page }, testInfo) => {
    const { student } = await studentWithLessons(page, 'F3 đầu trang')
    const d = slotDay(testInfo, 14)
    await page.goto(`/tutor/students/${student.id}/notes`)
    await expect(h1(page, student.fullName)).toBeVisible()
    const steps = new StepCounter()
    await steps.step('Header → Schedule lesson', async () => {
      await page.getByRole('main').locator('header').getByRole('link', { name: 'Lên lịch buổi học' }).click()
      await expect(h1(page, 'Lên lịch buổi học')).toBeFocused()
      await expect(page.getByRole('combobox', { name: 'Học viên (bắt buộc)' })).toHaveValue(student.fullName)
    })
    await steps.step('Date', () => page.getByLabel('Ngày (bắt buộc)').fill(d))
    await steps.step('Schedule', async () => {
      await page.getByRole('button', { name: 'Lên lịch', exact: true }).click()
      await expect(page).toHaveURL(/\/tutor\/lessons\/[0-9a-f-]{36}$/)
    })
    steps.expectAtMost(5)
    await evidenceRecord(testInfo, 'steps-f3-header', { steps: steps.steps, count: steps.count })
    const lesson = await getLesson(page, /([0-9a-f-]{36})$/.exec(page.url())![1]!)
    expect(lesson).toMatchObject({ studentId: student.id, durationMinutes: 60, status: 'SCHEDULED' })
  })

  test('AC3, AC4, AC7: notes keyboard-only: Add note from another tab (≤ 2 steps), save, edit, pin, delete; a hostile body', async ({
    page,
  }, testInfo) => {
    const { student } = await studentWithLessons(page, 'Ghi chú')
    await page.goto(`/tutor/students/${student.id}/lessons`)
    await expect(h1(page, student.fullName)).toBeVisible()
    const steps = new StepCounter()
    const field = page.getByRole('textbox', { name: 'Ghi chú mới' })
    await steps.step('Header → Add note (the editor open and focused on the Notes tab)', async () => {
      const add = page.getByRole('main').locator('header').getByRole('link', { name: 'Thêm ghi chú' })
      await tabTo(page, add)
      await page.keyboard.press('Enter')
      await expect(field).toBeFocused()
    })
    steps.expectAtMost(2)
    await evidenceRecord(testInfo, 'steps-quick-note', { steps: steps.steps, count: steps.count })
    await expect(tabs(page).getByRole('link', { name: 'Ghi chú' })).toHaveAttribute('aria-current', 'page')
    // The current tab is scrolled into the tab row (at 360 px the row is wider than the screen).
    const row = (await tabs(page).getByRole('list').boundingBox())!
    const current = (await tabs(page).getByRole('link', { name: 'Ghi chú' }).boundingBox())!
    expect(current.x).toBeGreaterThanOrEqual(row.x - 1)
    expect(current.x + current.width).toBeLessThanOrEqual(row.x + row.width + 1)
    const hostile = '<img src=x onerror=alert(1)> [bấm](javascript:alert(1)) **Quan trọng** [tài liệu](https://example.com/bai-3)\n\n- ôn bài 3\n- đọc to'
    await page.keyboard.insertText(hostile)
    await expectSettledAccessible(page)
    await shot(page, testInfo, 'workspace-notes-editing-vi')
    const save = page.getByRole('button', { name: 'Lưu ghi chú' })
    await tabTo(page, save)
    await page.keyboard.press('Enter')
    await expect(toastRegion(page).getByText('Đã thêm ghi chú')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Thêm ghi chú' })).toBeFocused()
    const notes = page.getByRole('main').getByRole('listitem').filter({ hasText: 'Viết lúc' })
    await expect(notes).toHaveCount(2)
    const mine = notes.filter({ hasText: 'Quan trọng' })
    // The hostile parts are text; the safe link renders with rel and a new tab.
    await expect(mine.locator('img, script')).toHaveCount(0)
    await expect(mine).toContainText('<img src=x onerror=alert(1)>')
    await expect(mine.getByRole('link', { name: /^bấm/ })).toHaveCount(0)
    await expect(mine).toContainText('[bấm](javascript:alert(1))')
    await expect(mine.getByRole('link', { name: 'tài liệu (mở trong tab mới)' })).toHaveAttribute('rel', 'noopener noreferrer')
    await expect(mine.locator('strong')).toHaveText('Quan trọng')
    await expect(mine.getByRole('listitem')).toHaveText(['ôn bài 3', 'đọc to'])
    // The lesson's note (linked) links its lesson.
    await expect(notes.filter({ hasText: 'have/has' }).getByRole('link', { name: 'Mở buổi học' })).toBeVisible()
    await expectSettledAccessible(page)
    await shot(page, testInfo, 'workspace-notes-vi')

    // Edit by keyboard: focus back on the note's Edit after saving.
    const edit = mine.getByRole('button', { name: /^Sửa ghi chú viết lúc/ })
    await target(edit)
    await tabTo(page, edit)
    await page.keyboard.press('Enter')
    const editField = page.getByRole('textbox', { name: 'Sửa ghi chú' })
    await expect(editField).toBeFocused()
    await page.keyboard.press('Control+End')
    await page.keyboard.insertText('\n- làm bài 4')
    await tabTo(page, page.getByRole('button', { name: 'Lưu ghi chú' }))
    await page.keyboard.press('Enter')
    await expect(mine.getByRole('listitem')).toHaveText(['ôn bài 3', 'đọc to', 'làm bài 4'])
    await expect(edit).toBeFocused()

    // Pin: the note moves first (pinned, a separator before the rest); focus follows it to Unpin.
    const pin = mine.getByRole('button', { name: /^Ghim ghi chú viết lúc/ })
    await tabTo(page, pin)
    await page.keyboard.press('Enter')
    const unpin = mine.getByRole('button', { name: /^Bỏ ghim ghi chú viết lúc/ })
    await expect(unpin).toBeFocused()
    await expect(notes.first()).toContainText('Đã ghim')
    await expect(notes.first()).toContainText('Quan trọng')
    await expect(page.getByRole('heading', { level: 3, name: 'Các ghi chú khác' })).toBeVisible()
    await expectFocusNotLost(page)

    // The filter: not linked shows only the new note.
    await page.getByRole('radio', { name: 'Không gắn' }).click()
    await expect(page).toHaveURL(/link=none/)
    await expect(notes).toHaveCount(1)
    await page.getByRole('radio', { name: 'Tất cả' }).click()
    await expect(notes).toHaveCount(2)

    // Delete with confirm: focus to the next note's Edit.
    const del = mine.getByRole('button', { name: /^Xóa ghi chú viết lúc/ })
    await tabTo(page, del)
    await page.keyboard.press('Enter')
    const dialog = page.getByRole('alertdialog', { name: /^Xóa ghi chú viết lúc/ })
    await expect(dialog.getByRole('button', { name: 'Giữ ghi chú' })).toBeFocused()
    await expectSettledAccessible(page)
    await shot(page, testInfo, 'workspace-notes-delete-vi')
    await page.keyboard.press('Shift+Tab')
    await expect(dialog.getByRole('button', { name: 'Xóa ghi chú' })).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(notes).toHaveCount(1)
    await expect(notes.first().getByRole('button', { name: /^Sửa ghi chú viết lúc/ })).toBeFocused()
    await expectFocusNotLost(page)
  })

  test('AC3: the notes on the lesson detail; AC9: one date format on the detail (vi)', async ({ page }, testInfo) => {
    const { past, pastDay } = await studentWithLessons(page, 'Chi tiết')
    await page.goto(`/tutor/lessons/${past.id}`)
    await expect(h1(page, 'Thì hiện tại hoàn thành')).toBeVisible()
    const main = page.getByRole('main')
    // Every date on the page: the day-heading format ("Thứ Hai, 15/12/2026"), never a bare "15/12/2026".
    await expect(main).toContainText(`09:00–10:00, ${dayHeading(pastDay, true)}`)
    await expect(main.getByText(/^Có thể mở lại đến \d\d:\d\d, Thứ /)).toBeVisible()
    const notes = region(page, 'Ghi chú riêng')
    await expect(notes.locator('strong')).toHaveText('have/has')
    await expect(notes).toContainText(`Viết lúc`)
    // Without its day-heading dates, no bare "15/12/2026" is left.
    expect((await main.innerText()).replace(/Thứ [^,]+, \d\d\/\d\d(\/\d{4})?/g, '')).not.toMatch(/\d\d\/\d\d\/\d{4}/)
    await notes.getByRole('button', { name: 'Thêm ghi chú' }).click()
    await notes.getByRole('textbox', { name: 'Ghi chú mới' }).fill('Nhắc học viên mang sách.')
    await notes.getByRole('button', { name: 'Lưu ghi chú' }).click()
    await expect(notes.getByRole('listitem').filter({ hasText: 'Viết lúc' })).toHaveCount(2)
    await expect(notes.getByRole('button', { name: 'Thêm ghi chú' })).toBeFocused()
    await expectSettledAccessible(page)
    await shot(page, testInfo, 'lesson-detail-notes-vi')
    const lesson = await getLesson(page, past.id)
    expect(lesson.notes).toHaveLength(2)
  })

  test('AC7: the empty and error states (a new student; the notes request failing)', async ({ page, consoleGuard }, testInfo) => {
    await quietToday(page)
    await page.goto('/tutor/today')
    const t = token()
    const { student } = await apiStudent(page, { fullName: `Trống ${t}`, username: `e2e-ws-empty-${t}` })
    await page.goto(`/tutor/students/${student.id}`)
    await expect(region(page, 'Buổi học tới')).toContainText('Chưa có buổi học nào trong 30 ngày tới.')
    await expect(region(page, 'Buổi học trước')).toContainText('Chưa có buổi học nào đã diễn ra.')
    await expect(page.getByRole('main').locator('header')).toContainText('Không có buổi học trong 30 ngày tới')
    await expectSettledAccessible(page)
    await shot(page, testInfo, 'workspace-overview-empty-vi')
    await tabs(page).getByRole('link', { name: 'Buổi học' }).click()
    await expect(page.getByRole('heading', { level: 3, name: 'Chưa có buổi học nào' })).toBeVisible()
    await expectSettledAccessible(page)
    await shot(page, testInfo, 'workspace-lessons-empty-vi')
    await tabs(page).getByRole('link', { name: 'Ghi chú' }).click()
    await expect(page.getByRole('heading', { level: 3, name: 'Chưa có ghi chú' })).toBeVisible()
    await expectNoMidWordBreak(page.getByText(/^Ghi lại điều cần nhớ/))
    await expectSettledAccessible(page)
    await shot(page, testInfo, 'workspace-notes-empty-vi')
    await page.route((url) => url.pathname === `/api/v1/tutor/students/${student.id}/notes`, (route) =>
      route.fulfill({ status: 503, body: '' }),
    )
    await page.reload()
    const alert = page.getByRole('alert').filter({ hasText: 'Không tải được ghi chú' })
    await expect(alert).toBeVisible()
    await target(alert.getByRole('button', { name: 'Thử lại' }))
    acceptStatus(consoleGuard, 503, `/api/v1/tutor/students/${student.id}/notes`)
    await expectSettledAccessible(page)
    await shot(page, testInfo, 'workspace-notes-error-vi')
  })
})

test.describe('the students list: next lesson', () => {
  test('AC6: the Next lesson column (account zone, "—"), sorted by it without sort; sort=name and newest round-trip', async ({
    page,
  }, testInfo) => {
    await quietToday(page)
    await page.goto('/tutor/today')
    const prefix = `Sắp xếp ${token()}`
    // "A" has no lesson, "B" has one: the default order puts B first, sort=name A first.
    await apiStudent(page, { fullName: `${prefix} A`, username: `e2e-nl-a-${token()}` })
    const b = await apiStudent(page, { fullName: `${prefix} B`, username: `e2e-nl-b-${token()}` })
    const d = slotDay(testInfo, 15)
    await apiLesson(page, { studentId: b.student.id, startsAt: at(d, '19:30') })
    const names = page.getByRole('main').getByRole('link', { name: new RegExp(`^${prefix} [AB]$`) })
    await page.goto(`/tutor/students?q=${encodeURIComponent(prefix)}`)
    await expect(names).toHaveText([`${prefix} B`, `${prefix} A`])
    await expect(page.getByRole('radio', { name: 'Buổi học tới' })).toHaveAttribute('aria-checked', 'true')
    const rowB = page.getByRole(wide(page) ? 'row' : 'listitem').filter({ hasText: `${prefix} B` })
    const rowA = page.getByRole(wide(page) ? 'row' : 'listitem').filter({ hasText: `${prefix} A` })
    const date = `${d.slice(8)}/${d.slice(5, 7)}/${d.slice(0, 4)}`
    await expect(rowB).toContainText(`19:30, ${date}`)
    // T-M3.5 UX-4: "—" at every width (the column, the name-cell line, the card line).
    await expect(rowA).toContainText('—')
    if (page.viewportSize()!.width >= 1280) {
      await expect(page.getByRole('columnheader')).toHaveText(['Họ tên', 'Buổi học tới', 'Trạng thái', 'Email', 'Điện thoại'])
      // UI rules: the column takes 20 % of the table; the date never breaks.
      const table = (await page.getByRole('table').boundingBox())!.width
      const column = (await page.getByRole('columnheader', { name: 'Buổi học tới' }).boundingBox())!.width
      expect(Math.abs(column / table - 0.2)).toBeLessThan(0.01)
    } else {
      // A labelled line: of the card below 768 px, of the name cell from 768 to 1279 px (T-M2.5's columns keep their room).
      await expect(rowB.getByText('Buổi học tới:')).toBeVisible()
      await expect(rowA.getByText('Buổi học tới:')).toBeVisible()
    }
    await expectNoMidWordBreak(rowB.getByText(date))
    await expectSettledAccessible(page)
    await shot(page, testInfo, 'students-next-lesson-vi')
    // sort=name, then newest; Back and Forward restore each (a shared link too).
    await page.getByRole('radio', { name: 'Tên' }).click()
    await expect(page).toHaveURL(/sort=name/)
    await expect(names).toHaveText([`${prefix} A`, `${prefix} B`])
    await page.getByRole('radio', { name: 'Mới nhất' }).click()
    await expect(page).toHaveURL(/sort=newest/)
    await expect(names).toHaveText([`${prefix} B`, `${prefix} A`])
    await page.goBack()
    await expect(page).toHaveURL(/sort=name/)
    await expect(names).toHaveText([`${prefix} A`, `${prefix} B`])
    await page.goBack()
    await expect(page).not.toHaveURL(/sort=/)
    await expect(names).toHaveText([`${prefix} B`, `${prefix} A`])
    await page.goForward()
    await expect(page.getByRole('radio', { name: 'Tên' })).toHaveAttribute('aria-checked', 'true')
    await page.goto(`/tutor/students?q=${encodeURIComponent(prefix)}&sort=name`)
    await expect(names).toHaveText([`${prefix} A`, `${prefix} B`])
    await page.goto(`/tutor/students?q=${encodeURIComponent(prefix)}&sort=bogus`)
    await expect(names).toHaveText([`${prefix} B`, `${prefix} A`])
  })
})

// The same screens and states in English (DEC-218, DEC-220).
test.describe('English UI', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('englms.locale', 'en'))
  })

  test('the Overview, the Lessons tab and the notes in English', async ({ page }, testInfo) => {
    const { student, pastDay } = await studentWithLessons(page, 'Overview en')
    await page.goto(`/tutor/students/${student.id}`)
    await expect(h1(page, student.fullName)).toBeVisible()
    await checkTabBar(page)
    await expect(tabs(page).getByRole('link', { name: 'Overview' })).toHaveAttribute('aria-current', 'page')
    const last = region(page, 'Last lesson')
    await expect(last).toContainText(`09:00–10:00, ${dayHeadingEn(pastDay, true)}`)
    await expect(last.getByText('Private note')).toBeVisible()
    await expectNoMidWordBreak(last.getByText('Ôn thì hiện tại hoàn thành'))
    await target(page.getByRole('main').locator('header').getByRole('link', { name: 'Schedule lesson' }))
    await expectSettledAccessible(page)
    await shot(page, testInfo, 'workspace-overview-en')
    await tabs(page).getByRole('link', { name: 'Lessons' }).click()
    await expect(page.getByRole('heading', { level: 2, name: 'Upcoming' })).toBeFocused()
    await expect(region(page, 'Past lessons')).toContainText('Completed')
    await expectSettledAccessible(page)
    await shot(page, testInfo, 'workspace-lessons-en')

    await page.getByRole('main').locator('header').getByRole('link', { name: 'Add note' }).click()
    const field = page.getByRole('textbox', { name: 'New note' })
    await expect(field).toBeFocused()
    await field.fill('**Important**: review unit 3 [notes](https://example.com/unit-3)')
    await expectNoMidWordBreak(page.getByText('Supports **bold**, *italic*, lists (- or 1.) and links [text](https://…).'))
    await expectSettledAccessible(page)
    await shot(page, testInfo, 'workspace-notes-editing-en')
    await page.getByRole('button', { name: 'Save note' }).click()
    await expect(page.getByRole('button', { name: 'Add note' })).toBeFocused()
    const notes = page.getByRole('main').getByRole('listitem').filter({ hasText: 'Written' })
    await expect(notes).toHaveCount(2)
    const mine = notes.filter({ hasText: 'Important' })
    await mine.getByRole('button', { name: /^Pin the note written/ }).click()
    await expect(mine.getByRole('button', { name: /^Unpin the note written/ })).toBeFocused()
    await expect(page.getByRole('heading', { level: 3, name: 'Other notes' })).toBeVisible()
    for (const button of await mine.getByRole('button').all()) await target(button)
    await expectSettledAccessible(page)
    await shot(page, testInfo, 'workspace-notes-en')
    await mine.getByRole('button', { name: /^Delete the note written/ }).click()
    await expect(page.getByRole('alertdialog', { name: /^Delete the note written/ })).toBeVisible()
    await expectSettledAccessible(page)
    await shot(page, testInfo, 'workspace-notes-delete-en')
  })

  test('the empty and error states in English (a new student; the notes request failing)', async ({ page, consoleGuard }, testInfo) => {
    await quietToday(page)
    await page.goto('/tutor/today')
    const t = token()
    const { student } = await apiStudent(page, { fullName: `Empty ${t}`, username: `e2e-ws-empty-en-${t}` })
    await page.goto(`/tutor/students/${student.id}`)
    await expect(region(page, 'Next lesson')).toContainText('No lessons in the next 30 days.')
    await expect(region(page, 'Last lesson')).toContainText('No lesson has taken place yet.')
    await expect(page.getByRole('main').locator('header')).toContainText('No lesson in the next 30 days')
    await expectSettledAccessible(page)
    await shot(page, testInfo, 'workspace-overview-empty-en')
    await tabs(page).getByRole('link', { name: 'Lessons' }).click()
    await expect(page.getByRole('heading', { level: 3, name: 'No lessons yet' })).toBeVisible()
    await expectSettledAccessible(page)
    await shot(page, testInfo, 'workspace-lessons-empty-en')
    await tabs(page).getByRole('link', { name: 'Notes' }).click()
    await expect(page.getByRole('heading', { level: 3, name: 'No notes yet' })).toBeVisible()
    await expectNoMidWordBreak(page.getByText(/^Keep what to remember/))
    await expectSettledAccessible(page)
    await shot(page, testInfo, 'workspace-notes-empty-en')
    await page.route((url) => url.pathname === `/api/v1/tutor/students/${student.id}/notes`, (route) =>
      route.fulfill({ status: 503, body: '' }),
    )
    await page.reload()
    const alert = page.getByRole('alert').filter({ hasText: "Couldn't load the notes" })
    await expect(alert).toBeVisible()
    await target(alert.getByRole('button', { name: 'Try again' }))
    acceptStatus(consoleGuard, 503, `/api/v1/tutor/students/${student.id}/notes`)
    await expectSettledAccessible(page)
    await shot(page, testInfo, 'workspace-notes-error-en')
  })

  test('AC9: one date format on the English lesson detail, with its notes', async ({ page }, testInfo) => {
    const { past, pastDay } = await studentWithLessons(page, 'Detail en')
    await page.goto(`/tutor/lessons/${past.id}`)
    await expect(h1(page, 'Thì hiện tại hoàn thành')).toBeVisible()
    const main = page.getByRole('main')
    await expect(main).toContainText(`09:00–10:00, ${dayHeadingEn(pastDay, true)}`)
    // T-M3.9 (c): "You can reopen it until 14:34, Thursday 17 Dec 2026." (was "14:34, 17/12/2026").
    await expect(main.getByText(/^You can reopen it until \d\d:\d\d, [A-Z][a-z]+day \d{1,2} [A-Z][a-z]{2} \d{4}\.$/)).toBeVisible()
    await expect(region(page, 'Private notes')).toContainText('Written')
    expect(await main.innerText(), 'no numeric date on the en page').not.toMatch(/\b\d{1,2}\/\d{1,2}\/\d{4}\b/)
    await expectSettledAccessible(page)
    await shot(page, testInfo, 'lesson-detail-notes-en')
  })

  test('AC6: the Next lesson column in English', async ({ page }, testInfo) => {
    await quietToday(page)
    await page.goto('/tutor/today')
    const prefix = `Next en ${token()}`
    const b = await apiStudent(page, { fullName: `${prefix} B`, username: `e2e-nl-en-${token()}` })
    await apiStudent(page, { fullName: `${prefix} A`, username: `e2e-nl-en-${token()}` })
    await apiLesson(page, { studentId: b.student.id, startsAt: at(slotDay(testInfo, 13), '07:15') })
    await page.goto(`/tutor/students?q=${encodeURIComponent(prefix)}`)
    await expect(page.getByRole('radio', { name: 'Next lesson' })).toHaveAttribute('aria-checked', 'true')
    if (page.viewportSize()!.width >= 1280)
      await expect(page.getByRole('columnheader')).toHaveText(['Name', 'Next lesson', 'Status', 'Email', 'Phone'])
    else await expect(page.getByText('Next lesson:').first()).toBeVisible()
    await expectSettledAccessible(page)
    await shot(page, testInfo, 'students-next-lesson-en')
  })
})
