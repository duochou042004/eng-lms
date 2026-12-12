import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'

export const META = { name: 'englms', version: '0.0.1-test', locales: ['vi', 'en'], displayName: 'Lớp cô Lan' }

export function problem(status: number, code: string, requestId = 'req-test-1', extra: Record<string, unknown> = {}) {
  return HttpResponse.json(
    { type: `https://englms.local/problems/${code.toLowerCase()}`, title: 'Error', status, code, requestId, ...extra },
    { status, headers: { 'Content-Type': 'application/problem+json', 'X-Request-Id': requestId } },
  )
}

export type TestRole = 'TUTOR' | 'STUDENT'

/** A `GET /auth/session` body (SessionResponse). */
export function sessionBody(role: TestRole, mustChangePassword = false) {
  return {
    userId: role === 'TUTOR' ? '00000000-0000-0000-0000-000000000001' : '00000000-0000-0000-0000-000000000002',
    username: role === 'TUTOR' ? 'co-lan' : 'an.nguyen',
    role,
    displayName: null,
    locale: 'vi',
    timeZone: 'Asia/Ho_Chi_Minh',
    mustChangePassword,
  }
}

/** The browser's `XSRF-TOKEN` cookie as the server would set it (MSW cannot set cookies in jsdom). */
export function setXsrfCookie(value = 'xsrf-test-token') {
  document.cookie = `XSRF-TOKEN=${value}; path=/`
}

export function clearXsrfCookie() {
  document.cookie = 'XSRF-TOKEN=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT'
}

/** `GET /auth/session` answering as `role` (or anonymous with `null`); it primes the XSRF cookie, like the server. */
export function sessionAs(role: TestRole | null, mustChangePassword = false) {
  return http.get('*/api/v1/auth/session', () => {
    setXsrfCookie()
    return role ? HttpResponse.json(sessionBody(role, mustChangePassword)) : problem(401, 'UNAUTHENTICATED')
  })
}

/**
 * `PATCH /auth/preferences` answering 200 with the session body of `role` plus the sent values (T-M2.6); `seen` collects
 * the request bodies.
 */
export function preferencesAs(role: TestRole, seen: unknown[] = []) {
  return http.patch('*/api/v1/auth/preferences', async ({ request }) => {
    const body = (await request.json()) as Record<string, unknown>
    seen.push(body)
    return HttpResponse.json({ ...sessionBody(role), ...body })
  })
}

/** The signed-in student's `GET /student/account` body (StudentAccountResponse, T-M2.7). */
export const STUDENT_ACCOUNT = { fullName: 'Nguyễn Văn An', username: 'an.nguyen' }

/** `GET /student/account` answering `body` (T-M2.7; the student Home's greeting and the Account page read it). */
export function studentAccountAs(body: { fullName: string; username: string } = STUDENT_ACCOUNT) {
  return http.get('*/api/v1/student/account', () => HttpResponse.json(body))
}

/** A `GET /tutor/dashboard/today` body (TodayResponse, T-M3.4): by default an empty day with no students. */
export function todayBody(overrides: Record<string, unknown> = {}) {
  return {
    date: '2026-12-10',
    timeZone: 'Asia/Ho_Chi_Minh',
    summary: { activeStudents: 0, lessonsToday: 0 },
    todayLessons: [],
    upcoming: [],
    ...overrides,
  }
}

/** `GET /tutor/dashboard/today` answering `body` (the tutor's start page reads it). */
export function todayAs(body: Record<string, unknown> = todayBody()) {
  return http.get('*/api/v1/tutor/dashboard/today', () => HttpResponse.json(body))
}

/** An empty page (PageResponse) of `size`. */
const emptyPage = (size = 20) => ({ items: [], page: 0, size, totalItems: 0, totalPages: 0 })

/**
 * A student's lessons (T-M3.5: the workspace header, Overview and Lessons tab): none upcoming (an array) and an empty
 * history page by default.
 */
export function studentLessonsAs(upcoming: unknown[] = [], history: unknown[] = []) {
  return http.get('*/api/v1/tutor/students/:sid/lessons', ({ request }) => {
    const query = new URL(request.url).searchParams
    if (query.get('scope') === 'upcoming') return HttpResponse.json(upcoming)
    const size = Number(query.get('size') ?? 20)
    return HttpResponse.json({
      ...emptyPage(size),
      items: history,
      totalItems: history.length,
      totalPages: history.length > 0 ? 1 : 0,
    })
  })
}

/**
 * The signed-in student's own lessons (T-M3.7: `/student/lessons`, the lesson page and Home's Next lesson): none upcoming
 * and an empty history page by default; `history` is cut into pages of the request's `size`.
 */
export function myLessonsAs(upcoming: unknown[] = [], history: unknown[] = []) {
  return http.get('*/api/v1/student/lessons', ({ request }) => {
    const query = new URL(request.url).searchParams
    if (query.get('scope') === 'upcoming') return HttpResponse.json(upcoming)
    const size = Number(query.get('size') ?? 20)
    const page = Number(query.get('page') ?? 0)
    return HttpResponse.json({
      items: history.slice(page * size, (page + 1) * size),
      page,
      size,
      totalItems: history.length,
      totalPages: Math.ceil(history.length / size),
    })
  })
}

/** A student's notes (T-M3.5): an empty page by default. */
export function studentNotesAs(items: unknown[] = []) {
  return http.get('*/api/v1/tutor/students/:sid/notes', () =>
    HttpResponse.json({ ...emptyPage(), items, totalItems: items.length, totalPages: items.length > 0 ? 1 : 0 }),
  )
}

// Default: anonymous visitor; public metadata; a preferences save answered as the tutor's (the language switcher's best-effort call); the student's account (T-M2.7); an empty Today (T-M3.4); a student's lessons and notes, none (T-M3.5); the signed-in student's own lessons, none (T-M3.7).
export const handlers = [
  sessionAs(null),
  http.get('*/api/v1/meta', () => HttpResponse.json(META)),
  preferencesAs('TUTOR'),
  studentAccountAs(),
  todayAs(),
  studentLessonsAs(),
  studentNotesAs(),
  myLessonsAs(),
]

/** Mock API for component tests (MSW). */
export const server = setupServer(...handlers)
