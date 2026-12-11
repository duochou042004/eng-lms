import { QueryClientProvider, useQuery } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { delay, http, HttpResponse } from 'msw'
import { afterEach, describe, expect, it } from 'vitest'
import { AUTH_CHANNEL } from '../features/auth/api/authChannel'
import { SESSION_KEY, useSession } from '../features/auth/api/session'
import { api } from '../lib/api'
import { renderRoute } from '../test/render'
import { META, problem, server, sessionAs, sessionBody, setXsrfCookie } from '../test/server'
import { openAccountMenu } from '../test/shell'
import { connectAuthProblems } from './guards'
import { createQueryClient } from './queryClient'
import { createTestRouter } from './router'

// T-M2.12 scope 3 and 4 (T-M2.4 SEC S4-2): a tab follows a session changed elsewhere, through a 403 FORBIDDEN_ROLE or
// another tab's sign-in/out message, and never keeps a previous user's cached data.

const path = (router: { state: { location: { pathname: string; search: string } } }) =>
  router.state.location.pathname + router.state.location.search
const TUTOR_DATA = ['tutor', 'students'] as const

/** Counts the requests the mock server sees, as `METHOD path`. */
function recordCalls() {
  const calls: string[] = []
  server.events.on('request:start', ({ request }) => calls.push(`${request.method} ${new URL(request.url).pathname}`))
  return calls
}
const sessionReads = (calls: string[]) => calls.filter((c) => c === 'GET /api/v1/auth/session').length

/** Another tab of the same browser: its own channel instance. Records what it receives. */
function otherTab() {
  const channel = new BroadcastChannel(AUTH_CHANNEL)
  const received: unknown[] = []
  channel.addEventListener('message', (event) => received.push(event.data))
  return { post: (data: unknown) => channel.postMessage(data), received }
}

/** A tutor's tab on `at`, with some cached tutor data (a stand-in for the pages of T-M2.5). */
async function tutorTab(at = '/tutor/today') {
  server.use(sessionAs('TUTOR'))
  const result = renderRoute(at)
  await screen.findByRole('heading', { level: 1, name: 'Hôm nay, Thứ Năm 10/12' })
  await screen.findByText(META.displayName) // the shell's own GET /meta has settled
  result.queryClient.setQueryData(TUTOR_DATA, [{ name: 'An' }])
  return result
}

const bareTabs: Array<() => void> = []
afterEach(() => bareTabs.splice(0).forEach((disconnect) => disconnect()))

/** The router and cache alone (no rendering, so no page refetches anything): the receiver's own effect on the cache. */
async function bareTab(at: string) {
  const queryClient = createQueryClient()
  queryClient.setDefaultOptions({ queries: { retry: false } })
  const router = createTestRouter(queryClient, at)
  const disconnect = connectAuthProblems(router, queryClient)
  bareTabs.push(disconnect)
  await waitFor(() => expect(router.state.initialized && router.state.navigation.state === 'idle').toBe(true))
  return { router, queryClient, disconnect }
}

describe('403 FORBIDDEN_ROLE (T-M2.12 AC4)', () => {
  it.each([
    ['STUDENT', '/forbidden'],
    [null, '/login?next=%2Ftutor%2Ftoday'],
  ] as const)(
    'the server now says %s: one session read, cached data gone, the guards send the tab to %s',
    async (role, target) => {
      const { router, queryClient } = await tutorTab()
      const calls = recordCalls()
      server.use(
        sessionAs(role),
        http.get('*/api/v1/meta', () => problem(403, 'FORBIDDEN_ROLE'), { once: true }),
      )
      const error = await api.GET('/api/v1/meta').catch((e: unknown) => e)
      expect(error).toMatchObject({ status: 403, code: 'FORBIDDEN_ROLE' })
      await waitFor(() => expect(path(router)).toBe(target))
      expect(queryClient.getQueryData(TUTOR_DATA)).toBeUndefined()
      expect(queryClient.getQueryData(SESSION_KEY)).toEqual(role ? sessionBody(role) : null)
      expect(sessionReads(calls)).toBe(1)
      expect(calls).not.toContain('POST /api/v1/auth/logout')
    },
  )

  it('the session is unchanged: no navigation, the cache stays', async () => {
    const { router, queryClient } = await tutorTab('/tutor/today?tab=1')
    const calls = recordCalls()
    server.use(http.get('*/api/v1/meta', () => problem(403, 'FORBIDDEN_ROLE'), { once: true }))
    await api.GET('/api/v1/meta').catch(() => undefined)
    await waitFor(() => expect(sessionReads(calls)).toBe(1))
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(path(router)).toBe('/tutor/today?tab=1')
    expect(queryClient.getQueryData(TUTOR_DATA)).toEqual([{ name: 'An' }])
  })

  it('three concurrent 403s cause one session read', async () => {
    const { router } = await tutorTab()
    const calls = recordCalls()
    let forbidden = 3
    server.use(
      sessionAs('STUDENT'),
      http.get('*/api/v1/meta', () => (forbidden-- > 0 ? problem(403, 'FORBIDDEN_ROLE') : HttpResponse.json(META))),
    )
    await Promise.all([1, 2, 3].map(() => api.GET('/api/v1/meta').catch(() => undefined)))
    await waitFor(() => expect(router.state.location.pathname).toBe('/forbidden'))
    expect(sessionReads(calls)).toBe(1)
  })
})

describe('cross-tab sign-in/out: the receiving tab (T-M2.12 AC5, AC6, AC7)', () => {
  it('signed-out: the tab goes to /login?next=, with only the anonymous session cached (AC5)', async () => {
    server.use(sessionAs('TUTOR'))
    const { router, queryClient } = await bareTab('/tutor/today')
    queryClient.setQueryData(TUTOR_DATA, [{ name: 'An' }])
    queryClient.setQueryData(['settings', 'meta'], { displayName: 'Lớp cô Lan' })
    server.use(sessionAs(null))
    otherTab().post({ type: 'signed-out' })
    await waitFor(() => expect(path(router)).toBe('/login?next=%2Ftutor%2Ftoday'))
    expect(
      queryClient
        .getQueryCache()
        .getAll()
        .map((q) => q.queryKey),
    ).toEqual([SESSION_KEY])
    expect(queryClient.getQueryData(SESSION_KEY)).toBeNull()
  })

  it('signed-out, rendered: the page leaves tutor content without user action', async () => {
    const { router, queryClient } = await tutorTab()
    server.use(sessionAs(null))
    otherTab().post({ type: 'signed-out' })
    await screen.findByRole('heading', { level: 1, name: 'Đăng nhập' })
    expect(path(router)).toBe('/login?next=%2Ftutor%2Ftoday')
    expect(queryClient.getQueryData(TUTOR_DATA)).toBeUndefined()
    expect(screen.queryByRole('heading', { name: 'Hôm nay' })).not.toBeInTheDocument()
  })

  it('signed-in as a student while on a tutor page: the guard sends the tab to /forbidden (AC6)', async () => {
    const { router, queryClient } = await tutorTab()
    server.use(sessionAs('STUDENT'))
    otherTab().post({ type: 'signed-in' })
    await waitFor(() => expect(router.state.location.pathname).toBe('/forbidden'))
    expect(queryClient.getQueryData(TUTOR_DATA)).toBeUndefined()
  })

  it.each([
    ['TUTOR', false, '/tutor/today'],
    ['STUDENT', true, '/change-password'],
  ] as const)(
    'on /login, another tab signs in (%s, must change: %s): the tab goes to %s and never logs out (AC6, D-2)',
    async (role, mustChange, target) => {
      const { router } = await bareTab('/login?next=%2Ftutor')
      const calls = recordCalls()
      server.use(sessionAs(role, mustChange))
      otherTab().post({ type: 'signed-in' })
      await waitFor(() => expect(router.state.location.pathname).toBe(target))
      expect(calls).not.toContain('POST /api/v1/auth/logout')
      // `/`, replaced: Back does not return to the sign-in page of the old state.
      expect(router.state.historyAction).toBe('REPLACE')
    },
  )

  it('on /login, a signed-out message changes nothing', async () => {
    const { router } = await bareTab('/login')
    const calls = recordCalls()
    otherTab().post({ type: 'signed-out' })
    await waitFor(() => expect(sessionReads(calls)).toBe(1))
    expect(path(router)).toBe('/login')
    expect(calls).not.toContain('POST /api/v1/auth/logout')
  })

  it('a revalidation of /login never runs its must-change logout (DEC-116 (4))', async () => {
    const { router } = await bareTab('/login')
    const calls = recordCalls()
    server.use(sessionAs('STUDENT', true))
    await router.revalidate()
    expect(calls).not.toContain('POST /api/v1/auth/logout')
    expect(path(router)).toBe('/login')
  })

  it('ignores unknown or malformed messages', async () => {
    const { router, queryClient } = await tutorTab()
    const calls = recordCalls()
    const tab = otherTab()
    for (const data of [
      { type: 'signed-out', userId: 'x' },
      { type: 'logout' },
      'signed-out',
      null,
      [{ type: 'signed-out' }],
      { kind: 'signed-in' },
    ])
      tab.post(data)
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(calls).toEqual([])
    expect(path(router)).toBe('/tutor/today')
    expect(queryClient.getQueryData(TUTOR_DATA)).toEqual([{ name: 'An' }])
  })

  it('a received message never makes the tab post (no ping-pong)', async () => {
    await tutorTab()
    const sender = otherTab()
    const watcher = otherTab()
    server.use(sessionAs(null))
    sender.post({ type: 'signed-out' })
    await screen.findByRole('heading', { level: 1, name: 'Đăng nhập' })
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(watcher.received).toEqual([{ type: 'signed-out' }])
    expect(sender.received).toEqual([])
  })
})

// T-M2.13 scope 2 (UX-4, G0 D-1): a `signed-out` message reads the session first; the tab shows the notice only when it
// had a session, the read is anonymous and the page needs one.
const notice = (router: { state: { location: { state: unknown } } }) =>
  (router.state.location.state as { signedOutElsewhere?: boolean } | null)?.signedOutElsewhere === true

/** Every navigation the router commits from now on (by location key, so two to the same URL count twice). */
function recordLocations(router: ReturnType<typeof createTestRouter>) {
  const seen: string[] = []
  let last = router.state.location.key
  router.subscribe((state) => {
    if (state.location.key === last) return
    last = state.location.key
    seen.push(state.location.pathname + state.location.search)
  })
  return seen
}

describe('cross-tab sign-out: the /login notice (T-M2.13 AC2)', () => {
  it.each([
    ['/tutor/today', '/login?next=%2Ftutor%2Ftoday'],
    ['/tutor/students?q=an', '/login?next=%2Ftutor%2Fstudents%3Fq%3Dan'],
    ['/student/home', '/login?next=%2Fstudent%2Fhome'],
  ])(
    'signed-out on %s: the tab goes to %s with the notice flag, and nothing but the anonymous session cached',
    async (at, target) => {
      server.use(sessionAs(at.startsWith('/student') ? 'STUDENT' : 'TUTOR'))
      const { router, queryClient } = await bareTab(at)
      queryClient.setQueryData(TUTOR_DATA, [{ name: 'An' }])
      server.use(sessionAs(null))
      otherTab().post({ type: 'signed-out' })
      await waitFor(() => expect(path(router)).toBe(target))
      expect(router.state.location.state).toEqual({ signedOutElsewhere: true })
      expect(
        queryClient
          .getQueryCache()
          .getAll()
          .map((q) => q.queryKey),
      ).toEqual([SESSION_KEY])
    },
  )

  it('signed-out on the forced /change-password: /login (no next) with the notice', async () => {
    server.use(sessionAs('STUDENT', true))
    const { router } = await bareTab('/change-password')
    server.use(sessionAs(null))
    otherTab().post({ type: 'signed-out' })
    await waitFor(() => expect(path(router)).toBe('/login'))
    expect(notice(router)).toBe(true)
  })

  it('a 401 in flight and a mounted query answering 401 during the follow: one navigation, with the notice (G0 D-1)', async () => {
    /** A page query that refetches when the session changes, and answers 401 once signed out. */
    function Probe() {
      const session = useSession().data
      const probe = useQuery({
        queryKey: ['tutor', 'probe', session?.userId ?? 'none'],
        queryFn: async () => (await api.GET('/api/v1/meta')).data!.displayName,
      })
      return <p>{probe.data ?? 'loading'}</p>
    }
    server.use(sessionAs('TUTOR'))
    const { router, queryClient } = await bareTab('/tutor/students')
    render(
      <QueryClientProvider client={queryClient}>
        <Probe />
      </QueryClientProvider>,
    )
    expect(await screen.findByText(META.displayName)).toBeInTheDocument()
    const calls = recordCalls()
    const locations = recordLocations(router)
    server.use(
      // The session read is slow, so the in-flight request's 401 arrives while it runs.
      http.get('*/api/v1/auth/session', async () => {
        await delay(60)
        return problem(401, 'UNAUTHENTICATED')
      }),
      http.get('*/api/v1/meta', async () => {
        await delay(10)
        return problem(401, 'UNAUTHENTICATED')
      }),
    )
    otherTab().post({ type: 'signed-out' })
    const inFlight = api.GET('/api/v1/meta').catch((e: unknown) => e)
    expect(await inFlight).toMatchObject({ status: 401 })
    await waitFor(() => expect(path(router)).toBe('/login?next=%2Ftutor%2Fstudents'))
    // The probe's 401 arrived during the follow (it refetched for the anonymous session).
    await waitFor(() => expect(calls).toContain('GET /api/v1/meta'))
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(locations).toEqual(['/login?next=%2Ftutor%2Fstudents'])
    expect(notice(router)).toBe(true)
  })

  it('no notice when the read still returns a session: nothing navigates', async () => {
    server.use(sessionAs('TUTOR'))
    const { router } = await bareTab('/tutor/today')
    const calls = recordCalls()
    otherTab().post({ type: 'signed-out' })
    await waitFor(() => expect(sessionReads(calls)).toBe(1))
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(path(router)).toBe('/tutor/today')
    expect(notice(router)).toBe(false)
  })

  it('no notice for a signed-in message, a pageshow restore or a 401', async () => {
    server.use(sessionAs('TUTOR'))
    const signedIn = await bareTab('/tutor/today')
    server.use(sessionAs(null))
    otherTab().post({ type: 'signed-in' })
    await waitFor(() => expect(path(signedIn.router)).toBe('/login?next=%2Ftutor%2Ftoday'))
    expect(notice(signedIn.router)).toBe(false)
    signedIn.disconnect()

    server.use(sessionAs('TUTOR'))
    const restored = await bareTab('/tutor/today')
    server.use(sessionAs(null))
    window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }))
    await waitFor(() => expect(path(restored.router)).toBe('/login?next=%2Ftutor%2Ftoday'))
    expect(notice(restored.router)).toBe(false)
    restored.disconnect()

    server.use(sessionAs('TUTOR'))
    const expired = await bareTab('/tutor/today')
    server.use(
      sessionAs(null),
      http.get('*/api/v1/meta', () => problem(401, 'SESSION_EXPIRED')),
    )
    await api.GET('/api/v1/meta').catch(() => undefined)
    await waitFor(() => expect(path(expired.router)).toBe('/login?next=%2Ftutor%2Ftoday'))
    expect(notice(expired.router)).toBe(false)
  })

  it("no notice after this tab's own logout", async () => {
    server.use(sessionAs('TUTOR'))
    const { router } = renderRoute('/tutor/today')
    await screen.findByRole('heading', { level: 1, name: 'Hôm nay, Thứ Năm 10/12' })
    setXsrfCookie()
    server.use(
      http.post('*/api/v1/auth/logout', () => new HttpResponse(null, { status: 204 })),
      sessionAs(null),
    )
    await openAccountMenu()
    await userEvent.click(screen.getByRole('button', { name: 'Đăng xuất' }))
    await screen.findByRole('heading', { level: 1, name: 'Đăng nhập' })
    expect(path(router)).toBe('/login')
    expect(notice(router)).toBe(false)
    expect(screen.queryByText('Bạn đã đăng xuất ở một thẻ khác.')).not.toBeInTheDocument()
  })

  it('rendered: /login shows the notice as a status between the heading and the form', async () => {
    const { router } = await tutorTab()
    server.use(sessionAs(null))
    otherTab().post({ type: 'signed-out' })
    await screen.findByRole('heading', { level: 1, name: 'Đăng nhập' })
    expect(path(router)).toBe('/login?next=%2Ftutor%2Ftoday')
    const status = (await screen.findByText('Bạn đã đăng xuất ở một thẻ khác.')).closest('[role="status"]')
    expect(status).not.toBeNull()
    const heading = screen.getByRole('heading', { level: 1, name: 'Đăng nhập' })
    const form = document.querySelector('form')!
    expect(heading.compareDocumentPosition(status!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(status!.compareDocumentPosition(form) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    // It never takes focus: the route focus is on the h1.
    await waitFor(() => expect(heading).toHaveFocus())
  })
})

describe('cross-tab sign-in/out: the posting tab (T-M2.12 AC7)', () => {
  it('a sign-in posts exactly { type: "signed-in" }', async () => {
    const tab = otherTab()
    server.use(http.post('*/api/v1/auth/login', () => HttpResponse.json(sessionBody('TUTOR'))))
    renderRoute('/login')
    await screen.findByRole('heading', { level: 1, name: 'Đăng nhập' })
    await userEvent.type(screen.getByLabelText('Tên đăng nhập (bắt buộc)'), 'co-lan')
    await userEvent.type(screen.getByLabelText('Mật khẩu (bắt buộc)'), 'mat-khau-dung')
    await userEvent.click(screen.getByRole('button', { name: 'Đăng nhập' }))
    await screen.findByRole('heading', { level: 1, name: 'Hôm nay, Thứ Năm 10/12' })
    await waitFor(() => expect(tab.received).toEqual([{ type: 'signed-in' }]))
  })

  it('a failed sign-in posts nothing', async () => {
    const tab = otherTab()
    server.use(http.post('*/api/v1/auth/login', () => problem(401, 'BAD_CREDENTIALS')))
    renderRoute('/login')
    await screen.findByRole('heading', { level: 1, name: 'Đăng nhập' })
    await userEvent.type(screen.getByLabelText('Tên đăng nhập (bắt buộc)'), 'co-lan')
    await userEvent.type(screen.getByLabelText('Mật khẩu (bắt buộc)'), 'sai')
    await userEvent.click(screen.getByRole('button', { name: 'Đăng nhập' }))
    await screen.findByRole('alert')
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(tab.received).toEqual([])
  })

  it.each([['succeeded', () => new HttpResponse(null, { status: 204 })]])(
    'a logout that %s posts exactly { type: "signed-out" }',
    async (_, answer) => {
      const tab = otherTab()
      server.use(sessionAs('TUTOR'))
      renderRoute('/tutor/today')
      await screen.findByRole('heading', { level: 1, name: 'Hôm nay, Thứ Năm 10/12' })
      setXsrfCookie()
      server.use(http.post('*/api/v1/auth/logout', answer), sessionAs(null))
      await openAccountMenu()
      await userEvent.click(screen.getByRole('button', { name: 'Đăng xuất' }))
      await screen.findByRole('heading', { level: 1, name: 'Đăng nhập' })
      await waitFor(() => expect(tab.received).toEqual([{ type: 'signed-out' }]))
    },
  )

  // T-M2.13 scope 3 (DEC-155): the session is still alive, so the other tabs are not told anything.
  it.each([
    ['a network error', () => HttpResponse.error() as unknown as Response],
    ['a 500', () => problem(500, 'INTERNAL_ERROR')],
  ])('a failed logout (%s) posts nothing', async (_, answer) => {
    const tab = otherTab()
    server.use(sessionAs('TUTOR'))
    const { router } = renderRoute('/tutor/today')
    await screen.findByRole('heading', { level: 1, name: 'Hôm nay, Thứ Năm 10/12' })
    setXsrfCookie()
    server.use(http.post('*/api/v1/auth/logout', answer))
    await openAccountMenu()
    await userEvent.click(screen.getByRole('button', { name: 'Đăng xuất' }))
    await screen.findByText('Bạn vẫn đang đăng nhập. Hãy thử lại.')
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(tab.received).toEqual([])
    expect(path(router)).toBe('/tutor/today')
  })

  it('the /login guard posts { type: "signed-out" } after logging out a must-change session', async () => {
    const tab = otherTab()
    let loggedOut = false
    server.use(
      http.get('*/api/v1/auth/session', () => {
        setXsrfCookie()
        return loggedOut ? problem(401, 'UNAUTHENTICATED') : HttpResponse.json(sessionBody('STUDENT', true))
      }),
      http.post('*/api/v1/auth/logout', () => {
        loggedOut = true
        return new HttpResponse(null, { status: 204 })
      }),
    )
    renderRoute('/login')
    await screen.findByRole('heading', { level: 1, name: 'Đăng nhập' })
    await waitFor(() => expect(tab.received).toEqual([{ type: 'signed-out' }]))
  })
})

describe('AC11 (e): a user switch refreshes the queries of a mounted page (SEC S4-1)', () => {
  /** A page using a query whose answer depends on who is signed in. */
  function Probe() {
    const probe = useQuery({
      queryKey: ['student', 'probe'],
      queryFn: async () => (await api.GET('/api/v1/meta')).data!.displayName,
    })
    return <p>{probe.data ?? 'loading'}</p>
  }

  it('student A to student B (same role, still on /student/home): the mounted query refetches as B', async () => {
    const studentB = { ...sessionBody('STUDENT'), userId: '00000000-0000-0000-0000-000000000003', username: 'binh' }
    let current: 'A' | 'B' = 'A'
    server.use(
      http.get('*/api/v1/auth/session', () => {
        setXsrfCookie()
        return HttpResponse.json(current === 'A' ? sessionBody('STUDENT') : studentB)
      }),
      http.get('*/api/v1/meta', () => HttpResponse.json({ ...META, displayName: `data of ${current}` })),
    )
    const { router, queryClient } = await bareTab('/student/home')
    render(
      <QueryClientProvider client={queryClient}>
        <Probe />
      </QueryClientProvider>,
    )
    expect(await screen.findByText('data of A')).toBeInTheDocument()
    current = 'B'
    server.use(http.get('*/api/v1/meta', () => problem(403, 'FORBIDDEN_ROLE'), { once: true }))
    await api.GET('/api/v1/meta').catch(() => undefined)
    expect(await screen.findByText('data of B')).toBeInTheDocument()
    expect(screen.queryByText('data of A')).not.toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/student/home')
    expect(queryClient.getQueryData(SESSION_KEY)).toEqual(studentB)
  })
})

describe('AC11 (f): a page restored from the back/forward cache (SEC S4-2)', () => {
  it('pageshow with persisted: drops the cache, reads the session and follows it', async () => {
    server.use(sessionAs('TUTOR'))
    const { router, queryClient } = await bareTab('/tutor/today')
    queryClient.setQueryData(TUTOR_DATA, [{ name: 'An' }])
    server.use(sessionAs(null))
    window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }))
    await waitFor(() => expect(path(router)).toBe('/login?next=%2Ftutor%2Ftoday'))
    expect(
      queryClient
        .getQueryCache()
        .getAll()
        .map((q) => q.queryKey),
    ).toEqual([SESSION_KEY])
  })

  it('a normal pageshow (not from the cache) changes nothing', async () => {
    server.use(sessionAs('TUTOR'))
    const { router, queryClient } = await bareTab('/tutor/today')
    queryClient.setQueryData(TUTOR_DATA, [{ name: 'An' }])
    const calls = recordCalls()
    window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: false }))
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(calls).toEqual([])
    expect(path(router)).toBe('/tutor/today')
    expect(queryClient.getQueryData(TUTOR_DATA)).toEqual([{ name: 'An' }])
  })
})
