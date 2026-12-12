import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { api, type components } from '../../../lib/api'

/** The student's own lesson (design §6): never a cancel reason, an attendance note or a note (ADR-0016). */
export type MyLesson = components['schemas']['StudentLessonResponse']
type MyLessonPage = components['schemas']['StudentLessonResponsePage']

/** The student's keys (T-M3.7): in the lessons family, apart from the tutor's (no student id: the server reads the session). */
export const myLessonKeys = {
  upcoming: ['lessons', 'mine', 'upcoming'] as const,
  history: ['lessons', 'mine', 'history'] as const,
  detail: (id: string) => ['lessons', 'mine', id] as const,
}

/** `GET /student/lessons?scope=upcoming` (design §5.1): own, scheduled, not yet ended, within 30 days, ascending. */
export function useMyUpcoming() {
  return useQuery({
    queryKey: myLessonKeys.upcoming,
    queryFn: async () =>
      (await api.GET('/api/v1/student/lessons', { params: { query: { scope: 'upcoming' } } })).data as MyLesson[],
  })
}

export const MY_HISTORY_PAGE_SIZE = 20

/** `GET /student/lessons?scope=history`, newest first, page by page for "Load more". */
export function useMyHistoryPages() {
  return useInfiniteQuery({
    queryKey: myLessonKeys.history,
    queryFn: async ({ pageParam }) =>
      (
        await api.GET('/api/v1/student/lessons', {
          params: { query: { scope: 'history', page: pageParam, size: MY_HISTORY_PAGE_SIZE } },
        })
      ).data as MyLessonPage,
    initialPageParam: 0,
    getNextPageParam: (last) => (last.page + 1 < last.totalPages ? last.page + 1 : undefined),
  })
}

/** `GET /student/lessons/{lid}`; another student's or a rescheduled lesson answers 404. No request for a non-UUID id. */
export function useMyLesson(lid: string, enabled: boolean) {
  return useQuery({
    queryKey: myLessonKeys.detail(lid),
    queryFn: async () => (await api.GET('/api/v1/student/lessons/{lid}', { params: { path: { lid } } })).data!,
    enabled,
  })
}
