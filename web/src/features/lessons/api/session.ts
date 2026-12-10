import { useQuery, type QueryClient } from '@tanstack/react-query'

/** The auth feature's session key, read by key (features do not import each other, frontend-architecture §1). */
const SESSION_KEY = ['auth', 'session'] as const
/** The default account zone (m3-schedule-design §3), for the moment before a session is cached. */
const DEFAULT_ZONE = 'Asia/Ho_Chi_Minh'

/** Whether the cached session is the tutor's: a lessons write stores its answer only then (as the students writes, DEC-127). */
export function isTutorSession(queryClient: QueryClient) {
  return queryClient.getQueryData<{ role?: unknown } | null>(SESSION_KEY)?.role === 'TUTOR'
}

/**
 * The account's time zone (FR-SET-02): every lesson time is entered and shown in it, never the browser's (L-12). Read from
 * the cached session (this observer never fetches); the tutor routes always have one.
 */
export function useAccountZone(): string {
  return (
    useQuery({
      queryKey: SESSION_KEY,
      enabled: false,
      select: (session: { timeZone?: string } | null) => session?.timeZone,
    }).data ?? DEFAULT_ZONE
  )
}
