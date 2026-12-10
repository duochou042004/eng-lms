import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { delay, http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { addDays, todayIn, weekdayOf } from '../../../lib/time/zoned'
import { expectNoAxeViolations } from '../../../test/axe'
import { LID, lessonView, scheduleApi, STUDENT_ID } from '../../../test/lessons'
import { renderRoute } from '../../../test/render'
import { problem, server } from '../../../test/server'
import { page } from '../../../test/students'

// T-M3.3 AC3, AC4: the F3 form: defaults from the last lesson, the stored instant, the overlap warning, errors, no double submit.

const ZONE = 'Asia/Ho_Chi_Minh'

/** The create endpoint answering `answers` in turn (the last one repeats); bodies recorded. */
function createApi(...answers: Array<() => Response | Promise<Response>>) {
  const bodies: Array<Record<string, unknown>> = []
  server.use(
    http.post('*/api/v1/tutor/lessons', async ({ request }) => {
      bodies.push((await request.json()) as Record<string, unknown>)
      await delay(20)
      return answers[Math.min(bodies.length, answers.length) - 1]!()
    }),
    http.get('*/api/v1/tutor/lessons/:lid', () => HttpResponse.json(lessonView())),
  )
  return bodies
}

/** The student's history: one completed lesson a week ago on Monday at 10:30 local (03:30Z), 45 minutes, a link. */
function historyApi(items: unknown[]) {
  server.use(http.get('*/api/v1/tutor/students/:sid/lessons', () => HttpResponse.json(page(items, { size: 20 }))))
}

const lastMonday = () => {
  const today = todayIn(ZONE)
  return addDays(today, -(weekdayOf(today) - 1) - 7)
}
const field = (name: string) => screen.getByLabelText(name)

describe('/tutor/lessons/new', { timeout: 20_000 }, () => {
  it('prefills the student from the URL and the defaults from the last lesson; stores the instant of the wall time', async () => {
    scheduleApi([])
    historyApi([
      {
        ...lessonView({ startsAt: `${lastMonday()}T03:30:00Z`, durationMinutes: 45, status: 'COMPLETED' }),
        noteExcerpt: null,
      },
    ])
    const bodies = createApi(() => HttpResponse.json(lessonView(), { status: 201 }))
    const { router, container } = renderRoute(`/tutor/lessons/new?student=${STUDENT_ID}`)
    expect(await screen.findByRole('heading', { level: 1, name: 'Lên lịch buổi học' })).toBeVisible()
    await waitFor(() =>
      expect(screen.getByRole('combobox', { name: 'Học viên (bắt buộc)' })).toHaveValue('Học viên 01'),
    )
    const nextMonday = addDays(lastMonday(), 7)
    const expected = new Date(`${nextMonday}T03:30:00Z`) > new Date() ? nextMonday : addDays(nextMonday, 7)
    await waitFor(() => expect(field('Ngày (bắt buộc)')).toHaveValue(expected))
    expect(field('Giờ bắt đầu (bắt buộc)')).toHaveValue('10:30')
    expect(field('Thời lượng tính bằng phút (bắt buộc)')).toHaveValue('45')
    expect(field('Link lớp học')).toHaveValue('https://meet.example.com/abc')
    expect(screen.getByRole('radio', { name: '45 phút' })).toBeChecked()
    await expectNoAxeViolations(container)

    await userEvent.type(field('Ghi chú riêng'), 'Ôn bài')
    await userEvent.click(screen.getByRole('button', { name: 'Lên lịch' }))
    await waitFor(() => expect(router.state.location.pathname).toBe(`/tutor/lessons/${LID}`))
    expect(bodies).toEqual([
      {
        studentId: STUDENT_ID,
        startsAt: new Date(`${expected}T03:30:00Z`).toISOString(),
        durationMinutes: 45,
        mode: 'ONLINE',
        meetingUrl: 'https://meet.example.com/abc',
        note: 'Ôn bài',
      },
    ])
  })

  it('an overlap shows the warning (focused); Change time goes to the time; Schedule anyway resends with allowOverlap', async () => {
    scheduleApi([])
    historyApi([])
    const overlap = problem(409, 'LESSON_OVERLAP', 'r1', {
      overlaps: [{ id: 'o1', startsAt: '2026-12-15T02:00:00Z', durationMinutes: 60, studentName: 'Học viên 02' }],
    })
    const bodies = createApi(
      () => overlap.clone(),
      () => overlap.clone(),
      () => HttpResponse.json(lessonView(), { status: 201 }),
    )
    const { router } = renderRoute(`/tutor/lessons/new?student=${STUDENT_ID}`)
    await waitFor(() =>
      expect(screen.getByRole('combobox', { name: 'Học viên (bắt buộc)' })).toHaveValue('Học viên 01'),
    )
    await userEvent.click(screen.getByRole('button', { name: 'Lên lịch' }))
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Trùng giờ với buổi học khác')
    expect(alert).toHaveTextContent('09:00–10:00, Thứ Ba, 15/12 · Học viên 02')
    await waitFor(() => expect(alert.parentElement).toHaveFocus())
    await userEvent.tab()
    expect(within(alert).getByRole('button', { name: 'Vẫn lên lịch' })).toHaveFocus()
    await userEvent.click(within(alert).getByRole('button', { name: 'Đổi giờ' }))
    expect(field('Giờ bắt đầu (bắt buộc)')).toHaveFocus()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Lên lịch' }))
    await userEvent.click(within(await screen.findByRole('alert')).getByRole('button', { name: 'Vẫn lên lịch' }))
    await waitFor(() => expect(router.state.location.pathname).toBe(`/tutor/lessons/${LID}`))
    expect(bodies.map((b) => b.allowOverlap)).toEqual([undefined, undefined, true])
  })

  it('errors: the summary takes focus; a server range error lands on the date; no double submit; offline says so', async () => {
    scheduleApi([])
    historyApi([])
    const bodies = createApi(
      // Slow enough that the second press lands while the first is pending.
      async () => {
        await delay(300)
        return problem(422, 'VALIDATION_FAILED', 'r2', { errors: [{ field: 'startsAt', code: 'INVALID_VALUE' }] })
      },
      () => HttpResponse.error(),
    )
    const { router } = renderRoute('/tutor/lessons/new')
    await screen.findByRole('heading', { level: 1, name: 'Lên lịch buổi học' })
    await userEvent.click(screen.getByRole('button', { name: 'Lên lịch' }))
    const summary = await screen.findByRole('alert')
    await waitFor(() => expect(summary).toHaveFocus())
    expect(within(summary).getByRole('link')).toHaveTextContent('Trường này là bắt buộc.')
    expect(bodies).toHaveLength(0)
    // The student from the URL (the list is virtualised: jsdom has no layout to render its options).
    await router.navigate(`/tutor/lessons/new?student=${STUDENT_ID}`)
    await waitFor(() =>
      expect(screen.getByRole('combobox', { name: 'Học viên (bắt buộc)' })).toHaveValue('Học viên 01'),
    )

    const save = screen.getByRole('button', { name: 'Lên lịch' })
    await userEvent.click(save)
    await userEvent.click(save)
    await waitFor(() =>
      expect(field('Ngày (bắt buộc)')).toHaveAccessibleDescription(
        'Chọn thời gian trong vòng một năm tính từ hôm nay.',
      ),
    )
    expect(bodies).toHaveLength(1)
    await userEvent.click(screen.getByRole('button', { name: 'Lên lịch' }))
    expect(await screen.findByText('Không lưu được. Kiểm tra kết nối rồi thử lại.')).toBeVisible()
  })
})
