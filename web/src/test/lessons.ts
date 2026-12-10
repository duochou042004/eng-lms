import { http, HttpResponse } from 'msw'
import type { LessonView } from '../features/lessons/api/lessons'
import { server, sessionAs } from './server'
import { page, row } from './students'

/** MSW fixtures for the lessons pages (T-M3.3): rows and views (api-catalog "lessons"). */
export const LID = '22222222-3333-4444-8555-666666666666'
export const STUDENT_ID = row(1).id

export function lessonRow(overrides: Record<string, unknown> = {}) {
  return {
    id: LID,
    studentId: STUDENT_ID,
    studentName: 'Học viên 01',
    startsAt: '2026-12-15T02:00:00Z', // Tuesday 09:00 in Ho Chi Minh City
    durationMinutes: 60,
    title: 'Luyện nói',
    mode: 'ONLINE',
    meetingUrl: 'https://meet.example.com/abc',
    location: null,
    status: 'SCHEDULED',
    ...overrides,
  }
}

export function lessonView(overrides: Record<string, unknown> = {}): LessonView {
  return {
    ...lessonRow(),
    cancelReason: null,
    attendanceNote: null,
    summaryForStudent: null,
    completedAt: null,
    statusChangedAt: null,
    rescheduledToId: null,
    rescheduledFromId: null,
    reopenableUntil: null,
    deletable: true,
    notes: [],
    version: 0,
    ...overrides,
  } as LessonView
}

/** The tutor's session, the students for the pickers and the lesson range answering `rows` (requests recorded). */
export function scheduleApi(rows: unknown[] | (() => Response)) {
  const requests: URLSearchParams[] = []
  server.use(
    sessionAs('TUTOR'),
    http.get('*/api/v1/tutor/students', () => HttpResponse.json(page([row(1), row(2)], { size: 100 }))),
    http.get('*/api/v1/tutor/lessons', ({ request }) => {
      requests.push(new URL(request.url).searchParams)
      return typeof rows === 'function' ? rows() : HttpResponse.json(rows)
    }),
  )
  return requests
}
