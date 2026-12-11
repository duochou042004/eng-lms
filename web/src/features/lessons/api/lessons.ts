import { keepPreviousData, useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo } from 'react'
import { api, type components } from '../../../lib/api'
import { isTutorSession } from './session'

export type LessonRow = components['schemas']['LessonRow']
export type LessonView = components['schemas']['LessonView']
export type LessonMode = LessonRow['mode']
export type CreateLessonRequest = components['schemas']['CreateLessonRequest']
export type UpdateLessonRequest = components['schemas']['UpdateLessonRequest']
export type RescheduleLessonRequest = components['schemas']['RescheduleLessonRequest']
export type StudentLessonRow = components['schemas']['StudentLessonRow']
export type TodayResponse = components['schemas']['TodayResponse']
export type TodayLesson = components['schemas']['TodayLesson']

/** Query keys (packet design notes): the range and detail families; every lessons write invalidates both. */
export const lessonKeys = {
  all: ['lessons'] as const,
  range: (from: string, to: string, studentId: string | null) => ['lessons', 'range', from, to, studentId] as const,
  detail: (id: string) => ['lessons', id] as const,
  history: (studentId: string) => ['lessons', 'history', studentId] as const,
  /** The Lessons tab's history, page by page (T-M3.5). */
  historyPages: (studentId: string) => ['lessons', 'history-pages', studentId] as const,
  /** The student's upcoming lessons (design §5.1; the workspace header and Overview, T-M3.5). */
  upcoming: (studentId: string) => ['lessons', 'upcoming', studentId] as const,
  studentOptions: ['lessons', 'student-options'] as const,
  /** Today (T-M3.4): in the lessons family, so every lessons write refreshes it. */
  today: ['lessons', 'today'] as const,
}

/** `GET /tutor/dashboard/today` (design §8): the local day, the summary, today's lessons and the next 7 days. */
export function useToday() {
  return useQuery({
    queryKey: lessonKeys.today,
    queryFn: async (): Promise<TodayResponse> => (await api.GET('/api/v1/tutor/dashboard/today')).data!,
  })
}

/** `GET /tutor/lessons?from=&to=&studentId=` (design §3: the visible range, half-open); the previous range stays while the next loads. */
export function useLessonRange(from: string, to: string, studentId: string | null) {
  return useQuery({
    queryKey: lessonKeys.range(from, to, studentId),
    queryFn: async (): Promise<LessonRow[]> =>
      (await api.GET('/api/v1/tutor/lessons', { params: { query: { from, to, studentId: studentId ?? undefined } } }))
        .data!,
    placeholderData: keepPreviousData,
  })
}

/** `GET /tutor/lessons/{lid}`; `enabled` is false for an id that is not a UUID (no request). */
export function useLesson(lid: string, enabled: boolean) {
  return useQuery({
    queryKey: lessonKeys.detail(lid),
    queryFn: async (): Promise<LessonView> =>
      (await api.GET('/api/v1/tutor/lessons/{lid}', { params: { path: { lid } } })).data!,
    enabled,
  })
}

/** The student's history page 1 (design §5.1 "last lesson": the client picks the first row that has started). */
export function useStudentHistory(studentId: string | null) {
  return useQuery({
    queryKey: lessonKeys.history(studentId ?? ''),
    queryFn: async () => {
      const page = (
        await api.GET('/api/v1/tutor/students/{sid}/lessons', {
          params: { path: { sid: studentId! }, query: { scope: 'history', page: 0, size: 20 } },
        })
      ).data as components['schemas']['StudentLessonRowPage']
      return page.items
    },
    enabled: studentId !== null,
  })
}

/** `GET /tutor/students/{sid}/lessons?scope=upcoming` (design §5.1): scheduled, not yet ended, within 30 days, ascending. */
export function useStudentUpcoming(studentId: string) {
  return useQuery({
    queryKey: lessonKeys.upcoming(studentId),
    queryFn: async () =>
      (
        await api.GET('/api/v1/tutor/students/{sid}/lessons', {
          params: { path: { sid: studentId }, query: { scope: 'upcoming' } },
        })
      ).data as StudentLessonRow[],
  })
}

export const HISTORY_PAGE_SIZE = 20

/** The history (design §5.1, newest first), page by page for "Load more" (FR-LES-08). */
export function useStudentHistoryPages(studentId: string) {
  return useInfiniteQuery({
    queryKey: lessonKeys.historyPages(studentId),
    queryFn: async ({ pageParam }) =>
      (
        await api.GET('/api/v1/tutor/students/{sid}/lessons', {
          params: { path: { sid: studentId }, query: { scope: 'history', page: pageParam, size: HISTORY_PAGE_SIZE } },
        })
      ).data as components['schemas']['StudentLessonRowPage'],
    initialPageParam: 0,
    getNextPageParam: (last) => (last.page + 1 < last.totalPages ? last.page + 1 : undefined),
  })
}

export interface StudentOption {
  id: string
  fullName: string
  status: string
}

/**
 * The students for the pickers, the most recently added first (ux-flows F3 "recent students first"; every status: the
 * schedule filter shows archived students' past lessons, the form offers the others), plus `selected` (from the URL)
 * when it is not among them. Every page is read (T-M3.3 QA-1): any student can be picked. shortcut: the whole roster
 * is loaded (one tutor, ~200 students over 3 years: 2–3 requests); add a server-side search to the combobox past ~1,000.
 */
export function useStudentOptions(selected: string | null) {
  const list = useQuery({
    queryKey: lessonKeys.studentOptions,
    queryFn: async (): Promise<StudentOption[]> => {
      const all: StudentOption[] = []
      for (let page = 0; ; page++) {
        const data = (
          await api.GET('/api/v1/tutor/students', {
            params: { query: { status: ['ACTIVE', 'PAUSED', 'ARCHIVED'], page, size: 100, sort: 'createdAt,desc' } },
          })
        ).data!
        all.push(...data.items.map(({ id, fullName, status }) => ({ id, fullName, status })))
        if (page + 1 >= data.totalPages) return all
      }
    },
    staleTime: 60_000,
  })
  const missing = selected !== null && list.data !== undefined && !list.data.some((s) => s.id === selected)
  const extra = useQuery({
    queryKey: [...lessonKeys.studentOptions, selected],
    queryFn: async (): Promise<StudentOption> => {
      const { id, fullName, status } = (
        await api.GET('/api/v1/tutor/students/{sid}', { params: { path: { sid: selected! } } })
      ).data!
      return { id, fullName, status }
    },
    enabled: missing,
    retry: false,
    staleTime: 60_000,
  })
  const data = useMemo(
    () => (list.data && missing && extra.data ? [...list.data, extra.data] : list.data),
    [list.data, missing, extra.data],
  )
  return { data, isPending: list.isPending || (missing && extra.isPending), isError: list.isError }
}

/** A write's answer: the detail entry takes it (`null`: deleted), every other lessons query (ranges, histories) is invalidated. */
function useStoreLesson() {
  const queryClient = useQueryClient()
  return (lesson: LessonView | null, id: string) => {
    if (!isTutorSession(queryClient)) return
    // A deleted lesson's entry is left alone: its page is still mounted until it navigates, and a refetch would 404.
    if (lesson) queryClient.setQueryData(lessonKeys.detail(lesson.id), lesson)
    void queryClient.invalidateQueries({
      queryKey: lessonKeys.all,
      predicate: (query) => query.queryKey[1] !== (lesson?.id ?? id) && query.queryKey[1] !== 'student-options',
    })
  }
}

// The tutor waits on every write: never paused offline (a network failure shows at once; handoff gotcha).
const WAITED_ON = { networkMode: 'always' } as const

/** `POST /tutor/lessons` (FR-LES-02). */
export function useCreateLesson() {
  const store = useStoreLesson()
  return useMutation({
    ...WAITED_ON,
    mutationFn: async (body: CreateLessonRequest): Promise<LessonView> =>
      (await api.POST('/api/v1/tutor/lessons', { body })).data!,
    onSuccess: (lesson) => store(lesson, lesson.id),
  })
}

/** `PATCH /tutor/lessons/{lid}` with `version` and the changed fields. */
export function useUpdateLesson(lid: string) {
  const store = useStoreLesson()
  return useMutation({
    ...WAITED_ON,
    mutationFn: async (body: UpdateLessonRequest): Promise<LessonView> =>
      (await api.PATCH('/api/v1/tutor/lessons/{lid}', { params: { path: { lid } }, body })).data!,
    onSuccess: (lesson) => store(lesson, lid),
  })
}

export type Transition =
  | { action: 'complete' | 'absent'; version: number }
  | { action: 'cancel'; version: number; cancelReason?: string }
  | { action: 'reopen'; version: number; allowOverlap?: boolean }

/** `POST /tutor/lessons/{lid}/{complete|absent|cancel|reopen}` (design §4). */
export function useTransition(lid: string) {
  const store = useStoreLesson()
  return useMutation({
    ...WAITED_ON,
    mutationFn: async ({ action, ...body }: Transition): Promise<LessonView> => {
      const path = { params: { path: { lid } } }
      switch (action) {
        case 'complete':
          return (await api.POST('/api/v1/tutor/lessons/{lid}/complete', { ...path, body })).data!
        case 'absent':
          return (await api.POST('/api/v1/tutor/lessons/{lid}/absent', { ...path, body })).data!
        case 'cancel':
          return (await api.POST('/api/v1/tutor/lessons/{lid}/cancel', { ...path, body })).data!
        case 'reopen':
          return (await api.POST('/api/v1/tutor/lessons/{lid}/reopen', { ...path, body })).data!
      }
    },
    onSuccess: (lesson) => store(lesson, lid),
  })
}

/** `POST /tutor/lessons/{lid}/reschedule`: 201 with the new lesson; the original (now RESCHEDULED) is refetched when shown. */
export function useReschedule(lid: string) {
  const store = useStoreLesson()
  const queryClient = useQueryClient()
  return useMutation({
    ...WAITED_ON,
    mutationFn: async (body: RescheduleLessonRequest): Promise<LessonView> =>
      (await api.POST('/api/v1/tutor/lessons/{lid}/reschedule', { params: { path: { lid } }, body })).data!,
    onSuccess: (lesson) => {
      store(lesson, lesson.id)
      void queryClient.invalidateQueries({ queryKey: lessonKeys.detail(lid) })
    },
  })
}

/** `DELETE /tutor/lessons/{lid}?version=` (only when `deletable`). */
export function useDeleteLesson(lid: string) {
  const store = useStoreLesson()
  return useMutation({
    ...WAITED_ON,
    mutationFn: async (version: number) => {
      await api.DELETE('/api/v1/tutor/lessons/{lid}', { params: { path: { lid }, query: { version } } })
    },
    onSuccess: () => store(null, lid),
  })
}
