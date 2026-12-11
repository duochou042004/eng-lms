import { useQuery, type QueryClient } from '@tanstack/react-query'

/** The auth feature's session key, read by key (features do not import each other, frontend-architecture §1). */
const SESSION_KEY = ['auth', 'session'] as const
const DEFAULT_ZONE = 'Asia/Ho_Chi_Minh'

/** Whether the cached session is the tutor's: a notes write refreshes the cache only then (as the lessons writes). */
export function isTutorSession(queryClient: QueryClient) {
  return queryClient.getQueryData<{ role?: unknown } | null>(SESSION_KEY)?.role === 'TUTOR'
}

/** The account's time zone from the cached session (no fetch), as `features/lessons/api/session.ts`. */
export function useAccountZone(): string {
  return (
    useQuery({
      queryKey: SESSION_KEY,
      enabled: false,
      select: (session: { timeZone?: string } | null) => session?.timeZone,
    }).data ?? DEFAULT_ZONE
  )
}
