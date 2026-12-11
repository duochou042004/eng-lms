import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { expectNoAxeViolations } from '../../../test/axe'
import { lessonRow } from '../../../test/lessons'
import { renderRoute } from '../../../test/render'
import { problem, server, sessionAs, studentLessonsAs } from '../../../test/server'
import { SID, student } from '../../../test/students'

// T-M3.5 AC1, AC2 (unit): the workspace tab bar and header, the Overview (Next lesson, Last lesson) and the Lessons tab.

const MINUTE = 60_000
const iso = (ms: number) => new Date(ms).toISOString()

function studentLesson(index: number, overrides: Record<string, unknown> = {}) {
  return {
    ...lessonRow({ id: `dddddddd-0000-4000-8000-${String(index).padStart(12, '0')}`, studentId: SID }),
    studentName: 'Nguyễn Văn An',
    summaryForStudent: null,
    noteExcerpt: null,
    ...overrides,
  }
}

function workspaceApi(upcoming: unknown[], history: unknown[]) {
  server.use(
    sessionAs('TUTOR'),
    http.get('*/api/v1/tutor/students/:sid', () => HttpResponse.json(student())),
    studentLessonsAs(upcoming, history),
  )
}

const h1 = () => screen.findByRole('heading', { level: 1, name: 'Nguyễn Văn An' })

describe('the student workspace (T-M3.5)', { timeout: 20_000 }, () => {
  it('shows the four tabs (Overview current at the index), the header actions and the next lesson with Join', async () => {
    const now = Date.now()
    const live = studentLesson(1, { startsAt: iso(now - 10 * MINUTE), title: 'Luyện nói' })
    workspaceApi([live], [])
    const { container } = renderRoute(`/tutor/students/${SID}`)
    const heading = await h1()
    const tabs = within(screen.getByRole('navigation', { name: 'Các mục của học viên' }))
    expect(tabs.getAllByRole('link').map((link) => [link.textContent, link.getAttribute('href')])).toEqual([
      ['Tổng quan', `/tutor/students/${SID}`],
      ['Buổi học', `/tutor/students/${SID}/lessons`],
      ['Ghi chú', `/tutor/students/${SID}/notes`],
      ['Hồ sơ', `/tutor/students/${SID}/profile`],
    ])
    expect(tabs.getByRole('link', { name: 'Tổng quan' })).toHaveAttribute('aria-current', 'page')
    const header = heading.closest('header')!
    expect(within(header).getByRole('link', { name: 'Lên lịch buổi học' })).toHaveAttribute(
      'href',
      `/tutor/lessons/new?student=${SID}`,
    )
    expect(within(header).getByRole('link', { name: 'Thêm ghi chú' })).toHaveAttribute(
      'href',
      `/tutor/students/${SID}/notes?new=1`,
    )
    // The live lesson: Join in the header (and on the Overview card), a new tab.
    const joins = await screen.findAllByRole('link', { name: /^Vào lớp/ })
    expect(joins).toHaveLength(2)
    expect(joins[0]).toHaveAttribute('target', '_blank')
    expect(joins[0]).toHaveAttribute('rel', 'noopener noreferrer')
    expect(within(header).getByRole('link', { name: /^Buổi học tới:/ })).toHaveAttribute(
      'href',
      `/tutor/lessons/${live.id}`,
    )
    await expectNoAxeViolations(container)
  })

  it('a tab switch moves focus to the panel heading and marks the tab current', async () => {
    workspaceApi([], [])
    const { router } = renderRoute(`/tutor/students/${SID}`)
    await h1()
    const tabs = within(screen.getByRole('navigation', { name: 'Các mục của học viên' }))
    await userEvent.click(tabs.getByRole('link', { name: 'Buổi học' }))
    await waitFor(() => expect(screen.getByRole('heading', { level: 2, name: 'Sắp tới' })).toHaveFocus())
    expect(tabs.getByRole('link', { name: 'Buổi học' })).toHaveAttribute('aria-current', 'page')
    expect(tabs.getByRole('link', { name: 'Tổng quan' })).not.toHaveAttribute('aria-current')
    await userEvent.click(tabs.getByRole('link', { name: 'Hồ sơ' }))
    await waitFor(() => expect(screen.getByRole('heading', { level: 2, name: 'Thông tin cá nhân' })).toHaveFocus())
    await userEvent.click(tabs.getByRole('link', { name: 'Tổng quan' }))
    await waitFor(() => expect(screen.getByRole('heading', { level: 2, name: 'Buổi học tới' })).toHaveFocus())
    // Back restores the previous tab and focuses its heading too.
    router.navigate(-1)
    await waitFor(() => expect(screen.getByRole('heading', { level: 2, name: 'Thông tin cá nhân' })).toHaveFocus())
  })

  it('Overview: Last lesson is the newest history row that has started (a later cancelled lesson is skipped)', async () => {
    const now = Date.now()
    const cancelledLater = studentLesson(1, { startsAt: iso(now + 3 * 24 * 60 * MINUTE), status: 'CANCELLED' })
    const done = studentLesson(2, {
      startsAt: '2026-12-01T02:00:00Z',
      status: 'COMPLETED',
      title: 'Thì hiện tại',
      summaryForStudent: 'Ôn lại thì hiện tại đơn.',
      noteExcerpt: 'Còn nhầm have/has',
    })
    workspaceApi([], [cancelledLater, done])
    const { container } = renderRoute(`/tutor/students/${SID}`)
    await h1()
    const last = within(screen.getByRole('region', { name: 'Buổi học trước' }))
    expect(await last.findByText('Thì hiện tại')).toBeVisible()
    expect(last.getByText('Hoàn thành')).toBeVisible()
    expect(last.getByText('Ôn lại thì hiện tại đơn.')).toBeVisible()
    // The private note's excerpt in the tutor-only style, labelled.
    const excerpt = last.getByText('Còn nhầm have/has').closest('.private')
    expect(excerpt).not.toBeNull()
    expect(excerpt).toHaveTextContent('Ghi chú riêng')
    expect(screen.getByRole('region', { name: 'Buổi học trước' })).toHaveTextContent('09:00–10:00, Thứ Ba, 01/12/2026')
    // One click to the lesson ("what did we do last time?").
    expect(last.getByRole('link', { name: /^Mở buổi học/ })).toHaveAttribute('href', `/tutor/lessons/${done.id}`)
    const next = within(screen.getByRole('region', { name: 'Buổi học tới' }))
    expect(next.getByText('Chưa có buổi học nào trong 30 ngày tới.')).toBeVisible()
    expect(screen.getByText('Không có buổi học trong 30 ngày tới')).toBeVisible()
    await expectNoAxeViolations(container)
  })

  it('Overview: the empty lines; an error offers Try again', async () => {
    workspaceApi([], [])
    server.use(http.get('*/api/v1/tutor/students/:sid/lessons', () => problem(500, 'INTERNAL_ERROR')))
    renderRoute(`/tutor/students/${SID}`)
    await h1()
    const alerts = await screen.findAllByRole('alert')
    expect(alerts).toHaveLength(2)
    server.use(studentLessonsAs([], []))
    await userEvent.click(within(alerts[0]!).getByRole('button', { name: 'Thử lại' }))
    expect(await screen.findByText('Chưa có buổi học nào trong 30 ngày tới.')).toBeVisible()
    await waitFor(() => expect(screen.getByRole('heading', { level: 2, name: 'Buổi học tới' })).toHaveFocus())
  })

  it('Lessons: Upcoming then the history newest first; Load more pages and focuses the first new lesson', async () => {
    const history = Array.from({ length: 25 }, (_, i) =>
      studentLesson(i + 10, {
        startsAt: iso(Date.parse('2026-11-30T02:00:00Z') - i * 24 * 60 * MINUTE),
        status: 'COMPLETED',
        title: `Buổi ${i + 1}`,
      }),
    )
    workspaceApi([studentLesson(1, { startsAt: '2099-01-06T02:00:00Z', title: 'Sắp học' })], [])
    server.use(
      http.get('*/api/v1/tutor/students/:sid/lessons', ({ request }) => {
        const query = new URL(request.url).searchParams
        if (query.get('scope') === 'upcoming') return undefined
        const pageIndex = Number(query.get('page'))
        return HttpResponse.json({
          items: history.slice(pageIndex * 20, pageIndex * 20 + 20),
          page: pageIndex,
          size: 20,
          totalItems: history.length,
          totalPages: 2,
        })
      }),
    )
    const { container } = renderRoute(`/tutor/students/${SID}/lessons`)
    await h1()
    const upcoming = within(screen.getByRole('region', { name: 'Sắp tới' }))
    expect(await upcoming.findByText('Sắp học')).toBeVisible()
    const past = within(screen.getByRole('region', { name: 'Đã học' }))
    await past.findByText('Buổi 1')
    expect(past.getAllByRole('listitem')).toHaveLength(20)
    expect(past.getAllByRole('listitem')[0]).toHaveTextContent('Buổi 1')
    await expectNoAxeViolations(container)
    await userEvent.click(past.getByRole('button', { name: 'Xem thêm' }))
    await waitFor(() => expect(past.getAllByRole('listitem')).toHaveLength(25))
    await waitFor(() => expect(within(past.getAllByRole('listitem')[20]!).getByRole('link')).toHaveFocus())
    expect(past.queryByRole('button', { name: 'Xem thêm' })).not.toBeInTheDocument()
  })

  it('Lessons: a first-use history shows its empty state', async () => {
    workspaceApi([], [])
    renderRoute(`/tutor/students/${SID}/lessons`)
    expect(await screen.findByRole('heading', { level: 3, name: 'Chưa có buổi học nào' })).toBeVisible()
    expect(screen.getByText('Không có buổi học nào trong 30 ngày tới.')).toBeVisible()
  })
})
