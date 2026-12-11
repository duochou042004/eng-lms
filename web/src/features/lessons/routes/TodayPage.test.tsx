import { act, getDefaultNormalizer, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { expectNoAxeViolations } from '../../../test/axe'
import { lessonRow } from '../../../test/lessons'
import { renderRoute } from '../../../test/render'
import { problem, server, sessionAs, todayAs, todayBody } from '../../../test/server'

// T-M3.4 AC3–AC6: the page's order and sections, Join's window, Open and the quick actions, loading, empty and error.

const H1 = 'Hôm nay, Thứ Ba 15/12'
const exact = { normalizer: getDefaultNormalizer({ collapseWhitespace: false }) }
const h1 = () => screen.findByRole('heading', { level: 1, name: H1 })

const day = (overrides: Record<string, unknown> = {}) =>
  todayBody({ date: '2026-12-15', summary: { activeStudents: 12, lessonsToday: 2 }, ...overrides })

function populated() {
  return day({
    // In the server's order (by start).
    todayLessons: [
      lessonRow(), // 09:00–10:00 online
      lessonRow({ id: 'l3', startsAt: '2026-12-15T03:00:00Z', status: 'CANCELLED', studentName: 'Học viên 03' }),
      lessonRow({
        id: 'l2',
        startsAt: '2026-12-15T16:30:00Z', // 23:30 local, the next day in UTC
        title: null,
        mode: 'OFFLINE',
        meetingUrl: null,
        location: 'Phòng 3',
        studentName: 'Học viên 02',
      }),
    ],
    upcoming: [
      lessonRow({ id: 'u1', startsAt: '2026-12-16T01:00:00Z', studentName: 'Học viên 04' }), // Wed 08:00
      lessonRow({ id: 'u2', startsAt: '2026-12-16T08:00:00Z', studentName: 'Học viên 05' }), // Wed 15:00
      lessonRow({ id: 'u3', startsAt: '2026-12-18T17:30:00Z', studentName: 'Học viên 06' }), // Sat 00:30 local
    ],
  })
}

afterEach(() => {
  vi.useRealTimers()
})

describe('/tutor/today', { timeout: 20_000 }, () => {
  it('AC3: the greeting with the date, the summary, Today and Upcoming in order; no other section', async () => {
    server.use(sessionAs('TUTOR'), todayAs(populated()))
    const { container } = renderRoute('/tutor/today')
    await h1()
    await waitFor(() => expect(document.title).toBe('Hôm nay · Eng-LMS'))
    // Non-breaking spaces inside each count (UI rules).
    expect(screen.getByText('12\u00a0học viên đang học · 2\u00a0buổi học hôm nay', exact)).toBeInTheDocument()
    const headings = screen.getAllByRole('heading').map((h) => `${h.tagName} ${h.textContent}`)
    expect(headings).toEqual([`H1 ${H1}`, 'H2 Buổi học hôm nay', 'H2 Sắp tới', 'H3 Thứ Tư, 16/12', 'H3 Thứ Bảy, 19/12'])
    const today = screen.getByRole('region', { name: 'Buổi học hôm nay' })
    const rows = within(today).getAllByRole('listitem')
    expect(rows[0]).toHaveTextContent(/^09:00–10:00Học viên 01Luyện nói/)
    expect(rows[1]).toHaveTextContent(/^10:00–11:00Học viên 03/)
    expect(rows[2]).toHaveTextContent(/^23:30–00:30Học viên 02Chưa có chủ đề/)
    const wednesday = screen.getByRole('region', { name: 'Thứ Tư, 16/12' })
    expect(
      within(wednesday)
        .getAllByRole('listitem')
        .map((r) => r.textContent?.slice(0, 11)),
    ).toEqual(['08:00–09:00', '15:00–16:00'])
    expect(within(screen.getByRole('region', { name: 'Thứ Bảy, 19/12' })).getAllByRole('listitem')).toHaveLength(1)
    // No M5/M7 section (no dead sections), no tile, no chart.
    for (const name of [/cần chú ý/i, /chấm/i, /gần đây/i, /tổng kết/i])
      expect(screen.queryByRole('heading', { name })).toBeNull()
    await expectNoAxeViolations(container)
  })

  it('AC4: Open goes to the lesson; Join only inside the window, in a new tab, re-evaluated each minute', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true, toFake: ['Date', 'setTimeout', 'clearTimeout'] })
    vi.setSystemTime(new Date('2026-12-15T01:44:00Z')) // 08:44 local: 16 minutes before the 09:00 lesson
    server.use(sessionAs('TUTOR'), todayAs(populated()))
    renderRoute('/tutor/today')
    await h1()
    const today = await screen.findByRole('region', { name: 'Buổi học hôm nay' })
    const [first, cancelled, offline] = within(today).getAllByRole('listitem')
    expect(within(first!).getByRole('link', { name: /^Mở ?buổi học 09:00–10:00 với Học viên 01$/ })).toHaveAttribute(
      'href',
      '/tutor/lessons/22222222-3333-4444-8555-666666666666',
    )
    expect(within(first!).queryByRole('link', { name: /^Vào lớp/ })).toBeNull()

    await act(() => vi.advanceTimersByTimeAsync(60_000)) // 08:45: the window opens
    const join = await within(first!).findByRole('link', { name: /^Vào lớp ?với Học viên 01 \(mở trong tab mới\)$/ })
    expect(join).toHaveAttribute('href', 'https://meet.example.com/abc')
    expect(join).toHaveAttribute('target', '_blank')
    expect(join).toHaveAttribute('rel', 'noopener noreferrer')
    // A cancelled online lesson in its window and an in-person lesson never show Join.
    vi.setSystemTime(new Date('2026-12-15T02:59:30Z')) // 09:59:30 local
    await act(() => vi.advanceTimersByTimeAsync(61_000)) // past 10:00: the 09:00 lesson ended, the cancelled one started
    await waitFor(() => expect(within(first!).queryByRole('link', { name: /^Vào lớp/ })).toBeNull())
    expect(within(cancelled!).queryByRole('link', { name: /^Vào lớp/ })).toBeNull()
    expect(within(offline!).queryByRole('link', { name: /^Vào lớp/ })).toBeNull()
  })

  it('AC11 (QA UX-2): a focused Join stays when its window ends and leaves once it loses focus', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true, toFake: ['Date', 'setTimeout', 'clearTimeout'] })
    vi.setSystemTime(new Date('2026-12-15T02:59:00Z')) // 09:59 local: the 09:00 lesson's last minute
    server.use(sessionAs('TUTOR'), todayAs(populated()))
    renderRoute('/tutor/today')
    await h1()
    const today = await screen.findByRole('region', { name: 'Buổi học hôm nay' })
    const [first] = within(today).getAllByRole('listitem')
    const join = await within(first!).findByRole('link', { name: /^Vào lớp/ })
    act(() => join.focus())
    await act(() => vi.advanceTimersByTimeAsync(61_000)) // past 10:00: the window ended
    await waitFor(() => expect(join).toHaveFocus())
    expect(join).toBeInTheDocument()
    const open = within(first!).getByRole('link', { name: /^Mở/ })
    act(() => open.focus())
    await waitFor(() => expect(within(first!).queryByRole('link', { name: /^Vào lớp/ })).toBeNull())
    expect(open).toHaveFocus()
  })

  it('AC5: Add student opens F2 and Schedule lesson opens the new-lesson form', async () => {
    server.use(sessionAs('TUTOR'), todayAs(populated()))
    renderRoute('/tutor/today')
    await h1()
    expect(screen.getByRole('link', { name: 'Thêm học viên' })).toHaveAttribute('href', '/tutor/students/new')
    expect(screen.getByRole('link', { name: 'Lên lịch' })).toHaveAttribute('href', '/tutor/lessons/new')
  })

  it('AC6: an empty day and an empty week', async () => {
    server.use(sessionAs('TUTOR'), todayAs(day({ summary: { activeStudents: 1, lessonsToday: 0 } })))
    const { container } = renderRoute('/tutor/today')
    await h1()
    expect(await screen.findByRole('heading', { level: 3, name: 'Hôm nay không có buổi học' })).toBeInTheDocument()
    expect(screen.getByText('Không có buổi học nào trong 7 ngày tới.')).toBeInTheDocument()
    expect(screen.getByText('1\u00a0học viên đang học · 0\u00a0buổi học hôm nay', exact)).toBeInTheDocument()
    await expectNoAxeViolations(container)
  })

  it('AC6: loading shows a busy skeleton; a failed load shows the error, and Try again recovers', async () => {
    let fail = true
    let release: () => void = () => undefined
    const held = new Promise<void>((resolve) => (release = resolve))
    server.use(
      sessionAs('TUTOR'),
      http.get('*/api/v1/tutor/dashboard/today', async () => {
        await held
        return fail ? problem(500, 'INTERNAL_ERROR') : HttpResponse.json(populated())
      }),
    )
    const { container } = renderRoute('/tutor/today')
    expect(await screen.findByRole('status', { name: 'Đang tải trang Hôm nay' })).toHaveAttribute('aria-busy', 'true')
    // The greeting shows at once, from the session's zone.
    expect(screen.getByRole('heading', { level: 1, name: /^Hôm nay, / })).toBeInTheDocument()
    release()
    const alert = await screen.findByRole('alert', {}, { timeout: 10_000 })
    expect(alert).toHaveTextContent('Không tải được trang Hôm nay')
    await expectNoAxeViolations(container)
    fail = false
    await userEvent.click(within(alert).getByRole('button', { name: 'Thử lại' }))
    expect(screen.getByRole('heading', { level: 1 })).toHaveFocus()
    expect(await screen.findByRole('region', { name: 'Buổi học hôm nay' })).toBeInTheDocument()
  })

  it('renders the times in the answer zone, never the browser zone', async () => {
    server.use(
      sessionAs('TUTOR'),
      todayAs(day({ timeZone: 'Europe/London', todayLessons: [lessonRow({ startsAt: '2026-12-15T23:30:00Z' })] })),
    )
    renderRoute('/tutor/today')
    await h1()
    const today = await screen.findByRole('region', { name: 'Buổi học hôm nay' })
    expect(within(today).getByRole('listitem')).toHaveTextContent(/^23:30–00:30/)
    expect(screen.getByText('Giờ theo múi giờ Europe/London.')).toBeInTheDocument()
  })

  it('reads the new day once the account zone passes midnight', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true, toFake: ['Date', 'setTimeout', 'clearTimeout'] })
    vi.setSystemTime(new Date('2026-12-15T16:59:30Z')) // 23:59:30 local on the 15th
    server.use(sessionAs('TUTOR'), todayAs(day()))
    renderRoute('/tutor/today')
    await screen.findByRole('heading', { level: 3, name: 'Hôm nay không có buổi học' }) // the 15th's answer
    let requests = 0
    server.use(
      http.get('*/api/v1/tutor/dashboard/today', () => {
        requests++
        return HttpResponse.json(day({ date: '2026-12-16' }))
      }),
    )
    await act(() => vi.advanceTimersByTimeAsync(10_000)) // 23:59:40: no new request
    expect(requests).toBe(0)
    await act(() => vi.advanceTimersByTimeAsync(21_000)) // 00:00 local on the 16th
    expect(await screen.findByRole('heading', { level: 1, name: 'Hôm nay, Thứ Tư 16/12' })).toBeInTheDocument()
    expect(requests).toBe(1)
  })
})
