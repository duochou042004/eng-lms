import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { delay, http, HttpResponse } from 'msw'
import { describe, expect, it, vi } from 'vitest'
import { changeLocale } from '../../../lib/i18n'
import { expectNoAxeViolations } from '../../../test/axe'
import { LID, lessonView, scheduleApi, STUDENT_ID } from '../../../test/lessons'
import { renderRoute } from '../../../test/render'
import type { LessonView } from '../api/lessons'
import { problem, server } from '../../../test/server'
import { setViewportWidth } from '../../../test/viewport'

// T-M3.3 AC5, AC6: the detail's fields, the legal actions only, pending, confirmations, focus, the stale-version choice.

/** The lesson API as a small server: GET answers the current view; a transition applies `next` and bumps `version`. */
function lessonApi(initial: Record<string, unknown> = {}) {
  let current = lessonView(initial)
  const calls: Array<{ action: string; body: Record<string, unknown> }> = []
  let stale = false
  let gate: Promise<void> | null = null
  scheduleApi([])
  server.use(
    http.get('*/api/v1/tutor/lessons/:lid', ({ params }) =>
      params.lid === LID ? HttpResponse.json(current) : problem(404, 'NOT_FOUND'),
    ),
    http.post('*/api/v1/tutor/lessons/:lid/:action', async ({ params, request }) => {
      const body = (await request.json()) as Record<string, unknown>
      calls.push({ action: String(params.action), body })
      await delay(30)
      if (gate) await gate
      if (stale) return problem(409, 'STALE_VERSION')
      const statuses: Record<string, LessonView['status']> = {
        complete: 'COMPLETED',
        absent: 'STUDENT_ABSENT',
        cancel: 'CANCELLED',
        reopen: 'SCHEDULED',
      }
      const status = statuses[String(params.action)]
      const reopenable = status === 'SCHEDULED' ? null : '2999-01-01T00:00:00Z'
      current = {
        ...current,
        status: status!,
        reopenableUntil: reopenable,
        cancelReason: (body.cancelReason as string) ?? null,
        version: current.version + 1,
      }
      return HttpResponse.json(current)
    }),
    http.delete('*/api/v1/tutor/lessons/:lid', () => new HttpResponse(null, { status: 204 })),
  )
  return {
    calls,
    /** Holds the next transitions' answers until the returned function is called. */
    hold: () => {
      let release = () => {}
      gate = new Promise<void>((resolve) => (release = resolve))
      return () => {
        gate = null
        release()
      }
    },
    setStale: (value: boolean) => (stale = value),
    change: (patch: Record<string, unknown>) => (current = { ...current, ...patch }),
  }
}

const h1 = (name: string | RegExp) => screen.findByRole('heading', { level: 1, name })
const button = (name: string) => screen.getByRole('button', { name })

describe('/tutor/lessons/:lessonId', { timeout: 20_000 }, () => {
  it('shows every field in the account zone; Join opens a new tab; only the legal actions', async () => {
    setViewportWidth(1280)
    lessonApi({ attendanceNote: 'Đến muộn', summaryForStudent: 'Tốt' })
    const { container } = renderRoute(`/tutor/lessons/${LID}`)
    await h1('Luyện nói')
    const main = screen.getByRole('main')
    expect(within(main).getByRole('link', { name: 'Học viên 01' })).toHaveAttribute(
      'href',
      `/tutor/students/${STUDENT_ID}`,
    )
    expect(main).toHaveTextContent('09:00–10:00, Thứ Ba, 15/12/2026')
    expect(main).toHaveTextContent('60 phút')
    expect(main).toHaveTextContent('Đến muộn')
    expect(main).toHaveTextContent('Tốt')
    // jsdom joins the hidden suffix without its space; the E2E checks the exact name in Chromium.
    const join = within(main).getByRole('link', { name: /^Vào lớp.*\(mở trong tab mới\)$/ })
    expect(join).toHaveAttribute('href', 'https://meet.example.com/abc')
    expect(join).toHaveAttribute('target', '_blank')
    expect(join).toHaveAttribute('rel', 'noopener noreferrer')
    for (const name of ['Hoàn thành', 'Vắng mặt', 'Dời lịch', 'Sửa buổi học', 'Hủy buổi', 'Xóa'])
      expect(button(name)).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Mở lại' })).not.toBeInTheDocument()
    await expectNoAxeViolations(container)
  })

  it('shows every date in one format per locale (T-M3.5 AC9: no "17/12/2026" beside "Tuesday 15 Dec 2026" in en)', async () => {
    // T-M3.13 (M3 G5 QA-2): the Reopen window is read against the clock, so "now" is fixed before reopenableUntil.
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-15T03:00:00Z'))
    try {
      lessonApi({ status: 'COMPLETED', reopenableUntil: '2026-12-17T07:34:00Z' })
      renderRoute(`/tutor/lessons/${LID}`)
      await h1('Luyện nói')
      const main = screen.getByRole('main')
      expect(main).toHaveTextContent('Có thể mở lại đến 14:34, Thứ Năm, 17/12/2026.')
      await act(() => changeLocale('en'))
      await waitFor(() => expect(main).toHaveTextContent('You can reopen it until 14:34, Thursday 17 Dec 2026.'))
      expect(main).toHaveTextContent('09:00–10:00, Tuesday 15 Dec 2026')
      expect(main).toHaveTextContent('09:00, Tuesday 15 Dec')
      // No numeric date anywhere on the en page.
      expect(main.textContent).not.toMatch(/\d{1,2}\/\d{1,2}\/\d{4}/)
    } finally {
      vi.useRealTimers()
    }
  })

  it('lists the private notes of the lesson and adds one linked to the lesson (T-M3.5 AC3)', async () => {
    const api = lessonApi({
      notes: [
        {
          id: 'cccccccc-0000-4000-8000-000000000001',
          studentId: STUDENT_ID,
          lessonId: LID,
          body: 'Còn nhầm **have/has**',
          pinned: true,
          createdAt: '2026-12-15T03:00:00Z',
          updatedAt: '2026-12-15T03:00:00Z',
          version: 0,
        },
      ],
    })
    const posted: unknown[] = []
    server.use(
      http.post('*/api/v1/tutor/lessons/:lid/notes', async ({ params, request }) => {
        posted.push({ lid: params.lid, body: await request.json() })
        api.change({ version: 1 })
        return HttpResponse.json({}, { status: 201 })
      }),
    )
    const { container } = renderRoute(`/tutor/lessons/${LID}`)
    await h1('Luyện nói')
    const notes = within(screen.getByRole('region', { name: 'Ghi chú riêng' }))
    expect(notes.getByText('have/has').tagName).toBe('STRONG')
    expect(notes.getByText('Đã ghim')).toBeVisible()
    // Its own lesson is not linked again.
    expect(notes.queryByRole('link', { name: 'Mở buổi học' })).not.toBeInTheDocument()
    await expectNoAxeViolations(container)
    await userEvent.click(notes.getByRole('button', { name: 'Thêm ghi chú' }))
    // One form at a time: the lesson's Edit waits.
    expect(button('Sửa buổi học')).toBeDisabled()
    await userEvent.type(await notes.findByRole('textbox', { name: 'Ghi chú mới' }), 'Nhắc ôn bài 3')
    await userEvent.click(notes.getByRole('button', { name: 'Lưu ghi chú' }))
    await waitFor(() => expect(notes.getByRole('button', { name: 'Thêm ghi chú' })).toHaveFocus())
    expect(posted).toEqual([{ lid: LID, body: { body: 'Nhắc ôn bài 3' } }])
  })

  it('Complete: pending, then the new status, focus on the heading; Reopen until the window ends', async () => {
    const api = lessonApi()
    renderRoute(`/tutor/lessons/${LID}`)
    await h1('Luyện nói')
    const release = api.hold()
    await userEvent.click(button('Hoàn thành'))
    expect(await screen.findByRole('button', { name: 'Đang lưu…' })).toBeInTheDocument()
    expect(button('Vắng mặt')).toBeDisabled()
    release()
    await waitFor(() => expect(screen.getByRole('heading', { level: 1 })).toHaveFocus())
    expect(screen.getByText('Hoàn thành', { selector: 'header span' })).toBeVisible()
    expect(button('Mở lại')).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Xóa' })).not.toBeInTheDocument()
    expect(api.calls).toEqual([{ action: 'complete', body: { version: 0 } }])
    await userEvent.click(button('Mở lại'))
    await waitFor(() => expect(button('Hoàn thành')).toBeVisible())
    expect(api.calls[1]).toEqual({ action: 'reopen', body: { version: 1 } })
  })

  it('Reopen is not offered after the window; nothing on a rescheduled lesson', async () => {
    lessonApi({ status: 'COMPLETED', reopenableUntil: null, deletable: false })
    renderRoute(`/tutor/lessons/${LID}`)
    await h1('Luyện nói')
    expect(screen.queryByRole('button', { name: 'Mở lại' })).not.toBeInTheDocument()
    expect(button('Sửa buổi học')).toBeVisible()
  })

  it('Edit moves focus to the edit form heading, not the body (QA-2)', async () => {
    lessonApi()
    renderRoute(`/tutor/lessons/${LID}`)
    await h1('Luyện nói')
    await userEvent.click(button('Sửa buổi học'))
    await waitFor(() => expect(screen.getByRole('heading', { level: 2, name: 'Sửa buổi học' })).toHaveFocus())
  })

  it('a rescheduled lesson links to the new one and offers no action', async () => {
    lessonApi({ status: 'RESCHEDULED', rescheduledToId: 'abababab-0000-4000-8000-000000000001', deletable: false })
    renderRoute(`/tutor/lessons/${LID}`)
    await h1('Luyện nói')
    expect(screen.getByRole('link', { name: 'Mở buổi học mới' })).toHaveAttribute(
      'href',
      '/tutor/lessons/abababab-0000-4000-8000-000000000001',
    )
    expect(within(screen.getByRole('main')).queryAllByRole('button')).toHaveLength(0)
  })

  it('Cancel asks first; Keep returns focus to the button; the reason is sent', async () => {
    const api = lessonApi()
    renderRoute(`/tutor/lessons/${LID}`)
    await h1('Luyện nói')
    await userEvent.click(button('Hủy buổi'))
    const dialog = await screen.findByRole('alertdialog', { name: 'Hủy buổi học lúc 09:00, Thứ Ba, 15/12?' })
    expect(within(dialog).getByRole('button', { name: 'Giữ buổi học' })).toHaveFocus()
    await userEvent.click(within(dialog).getByRole('button', { name: 'Giữ buổi học' }))
    await waitFor(() => expect(button('Hủy buổi')).toHaveFocus())
    await userEvent.click(button('Hủy buổi'))
    const again = await screen.findByRole('alertdialog')
    await userEvent.type(within(again).getByRole('textbox', { name: 'Lý do (không bắt buộc)' }), 'Ốm')
    await userEvent.click(within(again).getByRole('button', { name: 'Hủy buổi' }))
    // (The success toast is an alertdialog too: the confirmation is found by its name.)
    await waitFor(() => expect(screen.queryByRole('alertdialog', { name: /^Hủy buổi học/ })).not.toBeInTheDocument())
    await waitFor(() => expect(screen.getByRole('heading', { level: 1 })).toHaveFocus())
    expect(api.calls).toEqual([{ action: 'cancel', body: { version: 0, cancelReason: 'Ốm' } }])
    expect(screen.getByRole('main')).toHaveTextContent('Lý do hủyỐm')
  })

  it('a stale version offers Reload (shows the latest, focus on the heading) or Keep', async () => {
    const api = lessonApi()
    renderRoute(`/tutor/lessons/${LID}`)
    await h1('Luyện nói')
    api.setStale(true)
    await userEvent.click(button('Hoàn thành'))
    const dialog = await screen.findByRole('alertdialog', { name: 'Đã có thay đổi ở nơi khác' })
    await userEvent.click(within(dialog).getByRole('button', { name: 'Giữ thay đổi của tôi' }))
    await waitFor(() =>
      expect(screen.queryByRole('alertdialog', { name: 'Đã có thay đổi ở nơi khác' })).not.toBeInTheDocument(),
    )
    expect(button('Hoàn thành')).toBeVisible()
    api.change({ title: 'Đổi ở nơi khác', version: 5 })
    await userEvent.click(button('Hoàn thành'))
    const again = await screen.findByRole('alertdialog', { name: 'Đã có thay đổi ở nơi khác' })
    await userEvent.click(within(again).getByRole('button', { name: 'Tải lại' }))
    expect(await h1('Đổi ở nơi khác')).toBeVisible()
    await waitFor(() => expect(screen.getByRole('heading', { level: 1 })).toHaveFocus())
  })

  it('Delete asks first, then opens the schedule at the lesson week', async () => {
    lessonApi()
    const { router } = renderRoute(`/tutor/lessons/${LID}`)
    await h1('Luyện nói')
    await userEvent.click(button('Xóa'))
    const dialog = await screen.findByRole('alertdialog', { name: 'Xóa buổi học lúc 09:00, Thứ Ba, 15/12?' })
    await userEvent.click(within(dialog).getByRole('button', { name: 'Xóa buổi học' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/tutor/schedule'))
    expect(router.state.location.search).toBe('?date=2026-12-15')
  })

  it('an unknown or malformed id shows the not-found view', async () => {
    lessonApi()
    renderRoute('/tutor/lessons/abababab-0000-4000-8000-000000000009')
    expect(await h1('Không tìm thấy buổi học')).toBeVisible()
    expect(screen.getByRole('link', { name: 'Về lịch dạy' })).toHaveAttribute('href', '/tutor/schedule')
  })
})
