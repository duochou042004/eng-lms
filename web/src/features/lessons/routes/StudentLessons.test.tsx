import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { onlineManager } from '@tanstack/react-query'
import { http, HttpResponse } from 'msw'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { changeLocale } from '../../../lib/i18n'
import { expectNoAxeViolations } from '../../../test/axe'
import { renderRoute } from '../../../test/render'
import { myLessonsAs, problem, server, sessionAs } from '../../../test/server'

// T-M3.7 AC1, AC3 (unit): the student's Lessons page (Upcoming, History, Load more), the lesson page (Join in its
// window, the summary only when completed, not found) and Home's Next lesson card; every state in vi, the main ones in en.

const MINUTE = 60_000
const iso = (ms: number) => new Date(ms).toISOString()
const id = (n: number) => `eeeeeeee-0000-4000-8000-${String(n).padStart(12, '0')}`

/** A `StudentLessonResponse` (design §6): no cancel reason, attendance note or note exists in this shape. */
function mine(n: number, overrides: Record<string, unknown> = {}) {
  return {
    id: id(n),
    startsAt: '2026-12-15T02:00:00Z', // Tuesday 09:00 in Ho Chi Minh City
    durationMinutes: 60,
    title: 'Luyện nói',
    mode: 'ONLINE',
    meetingUrl: 'https://meet.example.com/abc',
    location: null,
    status: 'SCHEDULED',
    summaryForStudent: null,
    ...overrides,
  }
}

const h1 = (name: string | RegExp) => screen.findByRole('heading', { level: 1, name })
const region = (name: string) => within(screen.getByRole('region', { name }))

afterEach(async () => {
  vi.useRealTimers()
  await changeLocale('vi')
})

describe('T-M3.7 /student/lessons', { timeout: 20_000 }, () => {
  it('Upcoming with Join only inside the window, History newest first; rows link to the detail; nav item current', async () => {
    const now = Date.now()
    const live = mine(1, { startsAt: iso(now - 10 * MINUTE), title: 'Đang học' })
    const later = mine(2, { startsAt: iso(now + 2 * 24 * 60 * MINUTE), title: 'Tuần sau' })
    const done = mine(3, {
      startsAt: '2026-11-30T02:00:00Z',
      status: 'COMPLETED',
      title: 'Đã xong',
      summaryForStudent: 'Ôn tập',
    })
    server.use(sessionAs('STUDENT'), myLessonsAs([live, later], [done]))
    const { container } = renderRoute('/student/lessons')
    await h1('Buổi học')
    await waitFor(() => expect(region('Sắp tới').getAllByRole('listitem')).toHaveLength(2))
    const [first, second] = region('Sắp tới').getAllByRole('listitem')
    const join = within(first!).getByRole('link', { name: /^Vào lớp/ })
    expect(join).toHaveAttribute('href', live.meetingUrl)
    expect(join).toHaveAttribute('target', '_blank')
    expect(join).toHaveAttribute('rel', 'noopener noreferrer')
    expect(within(second!).queryByRole('link', { name: /^Vào lớp/ })).not.toBeInTheDocument()
    expect(within(second!).getAllByRole('link')[0]).toHaveAttribute('href', `/student/lessons/${later.id}`)
    // The format: an icon with its hidden name, and the visible word.
    expect(within(second!).getAllByText('Trực tuyến')).toHaveLength(2)
    expect(within(second!).getByText('Đã lên lịch')).toBeInTheDocument()
    const past = await waitFor(() => region('Đã học').getByRole('listitem'))
    expect(past).toHaveTextContent('09:00–10:00, Thứ Hai, 30/11/2026')
    expect(within(past).getByText('Hoàn thành')).toBeInTheDocument()
    // Rows show no summary (the detail does).
    expect(past).not.toHaveTextContent('Ôn tập')
    const nav = screen.getByRole('navigation', { name: 'Điều hướng học viên' })
    expect(within(nav).getByRole('link', { name: 'Buổi học' })).toHaveAttribute('aria-current', 'page')
    await waitFor(() => expect(document.title).toBe('Buổi học · Eng-LMS'))
    await expectNoAxeViolations(container)
  })

  it('Load more keeps focus on the button while pages remain, then on the first new row', async () => {
    const history = Array.from({ length: 45 }, (_, i) =>
      mine(i + 10, { startsAt: iso(Date.parse('2026-11-30T02:00:00Z') - i * 24 * 60 * MINUTE), status: 'COMPLETED' }),
    )
    server.use(sessionAs('STUDENT'), myLessonsAs([], history))
    renderRoute('/student/lessons')
    await h1('Buổi học')
    await waitFor(() => expect(region('Đã học').getAllByRole('listitem')).toHaveLength(20))
    const more = region('Đã học').getByRole('button', { name: 'Xem thêm' })
    await userEvent.click(more)
    await waitFor(() => expect(region('Đã học').getAllByRole('listitem')).toHaveLength(40))
    await waitFor(() => expect(region('Đã học').getByRole('button', { name: 'Xem thêm' })).toHaveFocus())
    await userEvent.keyboard('{Enter}')
    await waitFor(() => expect(region('Đã học').getAllByRole('listitem')).toHaveLength(45))
    expect(region('Đã học').queryByRole('button', { name: 'Xem thêm' })).not.toBeInTheDocument()
    await waitFor(() =>
      expect(within(region('Đã học').getAllByRole('listitem')[40]!).getAllByRole('link')[0]).toHaveFocus(),
    )
  })

  it.each([
    ['vi', 'Buổi học', 'Không có buổi học nào trong 30 ngày tới.', 'Chưa có buổi học nào'],
    ['en', 'Lessons', 'No lessons in the next 30 days.', 'No lessons yet'],
  ] as const)('[%s] first use: the Upcoming line and the History empty state', async (lang, title, none, empty) => {
    await changeLocale(lang)
    server.use(sessionAs('STUDENT'))
    const { container } = renderRoute('/student/lessons')
    await h1(title)
    expect(await screen.findByText(none)).toBeVisible()
    expect(await screen.findByRole('heading', { level: 3, name: empty })).toBeVisible()
    await expectNoAxeViolations(container)
  })

  it('a failed read: an alert with Try again per section; Try again focuses the heading and recovers', async () => {
    let fail = true
    server.use(
      sessionAs('STUDENT'),
      http.get('*/api/v1/student/lessons', ({ request }) => {
        if (fail) return problem(400, 'BAD') // a 4xx is not retried
        return new URL(request.url).searchParams.get('scope') === 'upcoming'
          ? HttpResponse.json([mine(1, { startsAt: '2099-01-06T02:00:00Z' })])
          : HttpResponse.json({ items: [], page: 0, size: 20, totalItems: 0, totalPages: 0 })
      }),
    )
    const { container } = renderRoute('/student/lessons')
    await h1('Buổi học')
    await waitFor(() => expect(screen.getAllByRole('alert')).toHaveLength(2))
    expect(screen.getAllByText('Không tải được buổi học')).toHaveLength(2)
    await expectNoAxeViolations(container)
    fail = false
    await userEvent.click(region('Sắp tới').getByRole('button', { name: 'Thử lại' }))
    expect(screen.getByRole('heading', { level: 2, name: 'Sắp tới' })).toHaveFocus()
    await waitFor(() => expect(region('Sắp tới').getAllByRole('listitem')).toHaveLength(1))
  })
})

describe('T-M3.7 /student/lessons/:id', { timeout: 20_000 }, () => {
  function lessonAs(body: ReturnType<typeof mine>) {
    server.use(
      sessionAs('STUDENT'),
      http.get('*/api/v1/student/lessons/:lid', () => HttpResponse.json(body)),
    )
  }

  it('an upcoming online lesson: date, time, format, status; no Join before the window, a line saying when', async () => {
    const lesson = mine(1, { startsAt: iso(Date.now() + 2 * 60 * MINUTE), title: null })
    lessonAs(lesson)
    const { container } = renderRoute(`/student/lessons/${lesson.id}`)
    await h1(/^Buổi học /)
    expect(screen.getByText('Đã lên lịch')).toBeInTheDocument()
    expect(screen.getAllByText('Trực tuyến')).toHaveLength(2)
    expect(screen.getByText('Nút Vào lớp hiện từ 15 phút trước giờ học.')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /^Vào lớp/ })).not.toBeInTheDocument()
    // The meeting link itself is not shown before the window.
    expect(container).not.toHaveTextContent('meet.example.com')
    await expectNoAxeViolations(container)
  })

  it('Join appears when the window opens and goes at the end, re-evaluated each minute', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'], shouldAdvanceTime: true })
    const start = Math.ceil((Date.now() + 16 * MINUTE) / MINUTE) * MINUTE
    const lesson = mine(1, { startsAt: iso(start), durationMinutes: 30 })
    lessonAs(lesson)
    renderRoute(`/student/lessons/${lesson.id}`)
    await h1('Luyện nói')
    expect(screen.queryByRole('link', { name: /^Vào lớp/ })).not.toBeInTheDocument()
    // Minute by minute, as the clock ticks (each tick schedules the next after the render).
    const tickUntil = async (at: number) => {
      while (Date.now() < at) await act(() => vi.advanceTimersByTimeAsync(Math.min(MINUTE, at - Date.now())))
    }
    await tickUntil(start - 15 * MINUTE)
    const join = await screen.findByRole('link', { name: /^Vào lớp/ })
    expect(join).toHaveAttribute('href', lesson.meetingUrl)
    expect(screen.queryByText('Nút Vào lớp hiện từ 15 phút trước giờ học.')).not.toBeInTheDocument()
    await tickUntil(start + 30 * MINUTE)
    await waitFor(() => expect(screen.queryByRole('link', { name: /^Vào lớp/ })).not.toBeInTheDocument())
  })

  it.each([
    ['vi', 'Hoàn thành', 'Tóm tắt buổi học'],
    ['en', 'Completed', 'Lesson summary'],
  ] as const)(
    '[%s] a completed lesson shows its summary; an offline one its place; no Join',
    async (lang, status, term) => {
      await changeLocale(lang)
      const lesson = mine(1, {
        status: 'COMPLETED',
        mode: 'OFFLINE',
        meetingUrl: null,
        location: 'Phòng 2',
        summaryForStudent: 'Ôn thì hiện tại hoàn thành.',
      })
      lessonAs(lesson)
      const { container } = renderRoute(`/student/lessons/${lesson.id}`)
      await h1('Luyện nói')
      expect(screen.getByText(status)).toBeInTheDocument()
      expect(screen.getByText(term)).toBeInTheDocument()
      expect(screen.getByText('Ôn thì hiện tại hoàn thành.')).toBeInTheDocument()
      expect(screen.getByText('Phòng 2')).toBeInTheDocument()
      expect(screen.queryByRole('link', { name: /^(Vào lớp|Join)/ })).not.toBeInTheDocument()
      await expectNoAxeViolations(container)
    },
  )

  it('a summary on a lesson that is not completed is not shown', async () => {
    const lesson = mine(1, { status: 'CANCELLED', summaryForStudent: 'Không hiện' })
    lessonAs(lesson)
    renderRoute(`/student/lessons/${lesson.id}`)
    await h1('Luyện nói')
    expect(screen.getByText('Đã hủy')).toBeInTheDocument()
    expect(screen.queryByText('Không hiện')).not.toBeInTheDocument()
    expect(screen.queryByText('Tóm tắt buổi học')).not.toBeInTheDocument()
  })

  it.each([
    ['another student’s lesson (404)', id(9)],
    ['a malformed id (no request)', 'not-a-uuid'],
  ])('%s: the not-found view with a link back to the lessons', async (_, lid) => {
    let requests = 0
    server.use(
      sessionAs('STUDENT'),
      http.get('*/api/v1/student/lessons/:lid', () => {
        requests++
        return problem(404, 'NOT_FOUND')
      }),
    )
    const { container } = renderRoute(`/student/lessons/${lid}`)
    await h1('Không tìm thấy buổi học')
    expect(screen.getByRole('link', { name: 'Về danh sách buổi học' })).toHaveAttribute('href', '/student/lessons')
    expect(requests).toBe(lid === 'not-a-uuid' ? 0 : 1)
    await expectNoAxeViolations(container)
  })

  it('a failed read: the error view; Try again recovers', async () => {
    let fail = true
    const lesson = mine(1)
    server.use(
      sessionAs('STUDENT'),
      http.get('*/api/v1/student/lessons/:lid', () => (fail ? problem(400, 'BAD') : HttpResponse.json(lesson))),
    )
    renderRoute(`/student/lessons/${lesson.id}`)
    await h1('Không tải được buổi học')
    expect(screen.getByRole('alert')).toBeInTheDocument()
    fail = false
    await userEvent.click(screen.getByRole('button', { name: 'Thử lại' }))
    await h1('Luyện nói')
  })
})

describe('T-M3.7 Home: Next lesson', { timeout: 20_000 }, () => {
  it.each([
    ['vi', 'Trang chủ', 'Buổi học tới', 'Chưa có buổi học nào trong 30 ngày tới.'],
    ['en', 'Home', 'Next lesson', 'No lessons in the next 30 days.'],
  ] as const)('[%s] none: the empty line under the heading', async (lang, title, heading, none) => {
    await changeLocale(lang)
    server.use(sessionAs('STUDENT'))
    const { container } = renderRoute('/student/home')
    await h1(title)
    expect(await screen.findByRole('heading', { level: 2, name: heading })).toBeInTheDocument()
    expect(await screen.findByText(none)).toBeVisible()
    await expectNoAxeViolations(container)
  })

  it('the first upcoming lesson with Join in its window; its date links to the detail', async () => {
    const live = mine(1, { startsAt: iso(Date.now() - 5 * MINUTE), title: 'Đang học' })
    server.use(sessionAs('STUDENT'), myLessonsAs([live, mine(2, { startsAt: '2099-01-06T02:00:00Z' })]))
    const { container } = renderRoute('/student/home')
    await h1('Trang chủ')
    const card = await waitFor(() => region('Buổi học tới').getByRole('listitem'))
    expect(card).toHaveTextContent('Đang học')
    expect(within(card).getAllByRole('link')[0]).toHaveAttribute('href', `/student/lessons/${live.id}`)
    expect(within(card).getByRole('link', { name: /^Vào lớp/ })).toHaveAttribute('href', live.meetingUrl)
    await expectNoAxeViolations(container)
  })

  it('a failed read: the card’s alert with Try again (the greeting and the rest stay)', async () => {
    server.use(
      sessionAs('STUDENT'),
      http.get('*/api/v1/student/lessons', () => problem(400, 'BAD')),
    )
    renderRoute('/student/home')
    await h1('Trang chủ')
    const alert = await screen.findByRole('alert')
    expect(within(alert).getByRole('button', { name: 'Thử lại' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Chưa có gì ở đây' })).toBeInTheDocument()
  })

  it('offline: Home renders with the card’s loading line, no lessons request and no alert; online, the card loads', async () => {
    let requests = 0
    server.use(
      sessionAs('STUDENT'),
      http.get('*/api/v1/student/lessons', () => {
        requests++
        return HttpResponse.json([])
      }),
    )
    // Signed in on another student page, then offline (as T-M2.7's E2E: Home comes from the shell alone).
    const { router } = renderRoute('/student/nope')
    await h1('Không tìm thấy trang')
    onlineManager.setOnline(false)
    try {
      await act(() => router.navigate('/student/home'))
      await h1('Trang chủ')
      expect(screen.getByRole('status', { name: 'Đang tải buổi học tới' })).toHaveAttribute('aria-busy', 'true')
      expect(screen.queryByRole('heading', { level: 2, name: 'Buổi học tới' })).not.toBeInTheDocument()
      expect(screen.queryByRole('alert')).not.toBeInTheDocument()
      expect(requests).toBe(0)
    } finally {
      act(() => onlineManager.setOnline(true))
    }
    expect(await screen.findByText('Chưa có buổi học nào trong 30 ngày tới.')).toBeVisible()
    expect(requests).toBe(1)
  })
})
