import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { todayIn } from '../../../lib/time/zoned'
import { expectNoAxeViolations } from '../../../test/axe'
import { lessonRow, scheduleApi, STUDENT_ID } from '../../../test/lessons'
import { renderRoute } from '../../../test/render'
import { problem, server } from '../../../test/server'
import { page, row, student } from '../../../test/students'
import { setViewportWidth } from '../../../test/viewport'

// T-M3.3 AC1, AC2: the page states (populated, empty first use, empty filtered, error with retry), the URL and the month.

const h1 = () => screen.findByRole('heading', { level: 1, name: 'Lịch dạy' })
const search = (router: { state: { location: { search: string } } }) => router.state.location.search

describe('/tutor/schedule', { timeout: 20_000 }, () => {
  // T-M3.13 (M3 G5 QA-3): a fixed "today" outside the fixtures' December 2026 weeks, so no heading gains "Hôm nay" on a real date.
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2027-03-10T03:00:00Z'))
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('lists the week by day in the account zone and asks for the week as a half-open range', async () => {
    const requests = scheduleApi([
      lessonRow(),
      lessonRow({ id: 'l2', startsAt: '2026-12-15T16:30:00Z', title: null, mode: 'OFFLINE', status: 'COMPLETED' }),
    ])
    const { container } = renderRoute('/tutor/schedule?date=2026-12-16')
    await h1()
    const tuesday = await screen.findByRole('region', { name: 'Thứ Ba, 15/12' })
    expect(within(tuesday).getAllByRole('link')[0]).toHaveTextContent(
      '09:00–10:00Học viên 01Luyện nóiTrực tuyếnĐã lên lịch',
    )
    // 16:30Z is 23:30 on the 15th in Ho Chi Minh City (the account's day, not UTC's): Tuesday's second row.
    expect(within(tuesday).getAllByRole('link')).toHaveLength(2)
    expect(within(tuesday).getAllByRole('link')[1]).toHaveTextContent(
      '23:30–00:30Học viên 01Chưa có chủ đềTrực tiếpHoàn thành',
    )
    expect(within(screen.getByRole('region', { name: 'Thứ Hai, 14/12' })).getByText('Không có buổi học')).toBeVisible()
    expect(screen.getAllByRole('heading', { level: 2 })).toHaveLength(7)
    expect(requests[0]!.get('from')).toBe('2026-12-13T17:00:00.000Z')
    expect(requests[0]!.get('to')).toBe('2026-12-20T17:00:00.000Z')
    expect(screen.getByRole('link', { name: 'Lên lịch buổi học' })).toHaveAttribute('href', '/tutor/lessons/new')
    await expectNoAxeViolations(container)
  })

  it('navigates by week and to This week, keeping the filter in the URL', async () => {
    const requests = scheduleApi([])
    const { router } = renderRoute(`/tutor/schedule?date=2026-12-16&student=${STUDENT_ID}`)
    await h1()
    expect(await screen.findByRole('combobox', { name: 'Học viên' })).toHaveValue('Học viên 01')
    await userEvent.click(screen.getByRole('button', { name: 'Tuần sau' }))
    expect(search(router)).toBe(`?date=2026-12-23&student=${STUDENT_ID}`)
    await userEvent.click(screen.getByRole('button', { name: 'Tuần trước' }))
    await userEvent.click(screen.getByRole('button', { name: 'Tuần trước' }))
    expect(search(router)).toBe(`?date=2026-12-09&student=${STUDENT_ID}`)
    await userEvent.click(screen.getByRole('button', { name: 'Tuần này' }))
    expect(search(router)).toBe(`?date=${todayIn('Asia/Ho_Chi_Minh')}&student=${STUDENT_ID}`)
    await waitFor(() => expect(requests.at(-1)!.get('studentId')).toBe(STUDENT_ID))
    expect(screen.getByRole('link', { name: 'Lên lịch buổi học' })).toHaveAttribute(
      'href',
      `/tutor/lessons/new?student=${STUDENT_ID}`,
    )
  })

  it('asks for the recent students first and adds a filtered student who is not among them', async () => {
    const requests: URLSearchParams[] = []
    scheduleApi([])
    const other = 'abababab-0000-4000-8000-000000000042'
    server.use(
      http.get('*/api/v1/tutor/students', ({ request }) => {
        requests.push(new URL(request.url).searchParams)
        return HttpResponse.json(page([row(1)], { size: 100 }))
      }),
      http.get('*/api/v1/tutor/students/:sid', () =>
        HttpResponse.json(student({ id: other, fullName: 'Học viên cũ' })),
      ),
    )
    renderRoute(`/tutor/schedule?date=2026-12-16&student=${other}`)
    await waitFor(() => expect(screen.getByRole('combobox', { name: 'Học viên' })).toHaveValue('Học viên cũ'))
    expect(requests[0]!.get('sort')).toBe('createdAt,desc')
    expect(requests[0]!.getAll('status')).toEqual(['ACTIVE', 'PAUSED', 'ARCHIVED'])
  })

  it('reads every page of students, so a student past the first 100 can be picked (QA-1)', async () => {
    const pages: string[] = []
    scheduleApi([])
    server.use(
      http.get('*/api/v1/tutor/students', ({ request }) => {
        const p = Number(new URL(request.url).searchParams.get('page'))
        pages.push(String(p))
        const item =
          p === 0 ? row(1) : student({ id: 'abababab-0000-4000-8000-000000000101', fullName: 'Học viên thứ 101' })
        return HttpResponse.json(page([item], { page: p, size: 100, totalItems: 101 }))
      }),
    )
    renderRoute('/tutor/schedule?date=2026-12-16')
    const input = await screen.findByRole('combobox', { name: 'Học viên' })
    await waitFor(() => expect(pages).toEqual(['0', '1']))
    await userEvent.clear(input)
    await userEvent.type(input, 'thứ 101')
    expect(await screen.findByRole('option', { name: 'Học viên thứ 101' })).toBeInTheDocument()
    expect(pages).toEqual(['0', '1'])
  })

  it('empty: first use offers Schedule lesson; filtered offers Clear filter (focus to the filter)', async () => {
    scheduleApi([])
    const { router, container } = renderRoute(`/tutor/schedule?date=2026-12-16&student=${STUDENT_ID}`)
    expect(
      await screen.findByRole('heading', { level: 2, name: 'Không có buổi học với Học viên 01 trong tuần này' }),
    ).toBeVisible()
    await expectNoAxeViolations(container)
    await userEvent.click(screen.getByRole('button', { name: 'Bỏ bộ lọc' }))
    expect(search(router)).toBe('?date=2026-12-16')
    await waitFor(() => expect(screen.getByRole('combobox', { name: 'Học viên' })).toHaveFocus())
    expect(await screen.findByRole('heading', { level: 2, name: 'Tuần này chưa có buổi học' })).toBeVisible()
    expect(screen.getAllByRole('link', { name: 'Lên lịch buổi học' })).toHaveLength(2)
  })

  it('error: an alert with Try again, which refetches', async () => {
    let fail = true
    scheduleApi(() => (fail ? problem(503, 'INTERNAL_ERROR') : HttpResponse.json([lessonRow()])))
    renderRoute('/tutor/schedule?date=2026-12-16')
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Không tải được lịch dạy')
    fail = false
    await userEvent.click(within(alert).getByRole('button', { name: 'Thử lại' }))
    expect(await screen.findByRole('region', { name: 'Thứ Ba, 15/12' })).toBeVisible()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('month: counts per day without cancelled lessons; a grid at ≥ 768 px, a list of days below; a day opens its week', async () => {
    setViewportWidth(1280)
    const requests = scheduleApi([
      lessonRow(),
      lessonRow({ id: 'l2', startsAt: '2026-12-15T05:00:00Z' }),
      lessonRow({ id: 'l3', startsAt: '2026-12-16T05:00:00Z', status: 'CANCELLED' }),
    ])
    const { router, container } = renderRoute('/tutor/schedule?view=month&date=2026-12-16')
    const cell = await screen.findByRole('link', { name: 'Thứ Ba, 15/12: 2 buổi' })
    expect(screen.getByRole('link', { name: 'Thứ Tư, 16/12: Không có buổi học' })).toBeVisible()
    expect(within(screen.getByRole('list', { name: 'Số buổi học mỗi ngày' })).getAllByRole('link')).toHaveLength(31)
    expect(requests[0]!.get('from')).toBe('2026-11-30T17:00:00.000Z')
    expect(requests[0]!.get('to')).toBe('2026-12-31T17:00:00.000Z')
    await expectNoAxeViolations(container)
    await userEvent.click(cell)
    expect(search(router)).toBe('?date=2026-12-15')
    await waitFor(() => expect(screen.getByRole('heading', { level: 2, name: 'Thứ Ba, 15/12' })).toHaveFocus())

    setViewportWidth(360)
    await router.navigate('/tutor/schedule?view=month&date=2026-12-16')
    const list = await screen.findByRole('list', { name: 'Các ngày có buổi học' })
    expect(within(list).getAllByRole('link')).toHaveLength(1)
    expect(within(list).getByRole('link', { name: 'Thứ Ba, 15/12: 2 buổi' })).toBeVisible()
  })
})
