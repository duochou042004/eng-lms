import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { api, type components } from '../../../lib/api'
import { isTutorSession } from './session'

export type NoteView = components['schemas']['NoteView']
export type NoteLink = 'all' | 'lesson' | 'none'

export const NOTES_PAGE_SIZE = 20

/** Query keys (frontend-architecture §2). A note write also refreshes the lessons family (by key: the lesson detail's
 * `notes` and the history's `noteExcerpt`), as the features do not import each other. */
export const noteKeys = {
  all: ['notes'] as const,
  list: (studentId: string, link: NoteLink) => ['notes', studentId, link] as const,
}
const LESSONS_KEY = ['lessons'] as const

/** `GET /tutor/students/{sid}/notes?link=` (pinned first, then newest), page by page ("Load more"). */
export function useStudentNotes(studentId: string, link: NoteLink) {
  return useInfiniteQuery({
    queryKey: noteKeys.list(studentId, link),
    queryFn: async ({ pageParam }) =>
      (
        await api.GET('/api/v1/tutor/students/{sid}/notes', {
          params: { path: { sid: studentId }, query: { link, page: pageParam, size: NOTES_PAGE_SIZE } },
        })
      ).data as components['schemas']['PageResponseNoteView'],
    initialPageParam: 0,
    getNextPageParam: (last) => (last.page + 1 < last.totalPages ? last.page + 1 : undefined),
  })
}

// The tutor waits on every write: never paused offline (a network failure shows at once).
const WAITED_ON = { networkMode: 'always' } as const

function useRefresh() {
  const queryClient = useQueryClient()
  return () => {
    if (!isTutorSession(queryClient)) return
    void queryClient.invalidateQueries({ queryKey: noteKeys.all })
    void queryClient.invalidateQueries({ queryKey: LESSONS_KEY })
  }
}

/** Where a new note goes: the student (`POST /tutor/students/{sid}/notes`) or a lesson (`POST /tutor/lessons/{lid}/notes`). */
export type NoteTarget = { studentId: string } | { lessonId: string }

export function useCreateNote(target: NoteTarget) {
  const refresh = useRefresh()
  return useMutation({
    ...WAITED_ON,
    mutationFn: async (body: string): Promise<NoteView> =>
      'lessonId' in target
        ? (
            await api.POST('/api/v1/tutor/lessons/{lid}/notes', {
              params: { path: { lid: target.lessonId } },
              body: { body },
            })
          ).data!
        : (
            await api.POST('/api/v1/tutor/students/{sid}/notes', {
              params: { path: { sid: target.studentId } },
              body: { body },
            })
          ).data!,
    onSuccess: refresh,
  })
}

/** `PATCH /tutor/notes/{nid}` with `version` and the changed field (the body, or pinned). */
export function useUpdateNote() {
  const refresh = useRefresh()
  return useMutation({
    ...WAITED_ON,
    mutationFn: async ({ id, ...body }: { id: string; version: number; body?: string; pinned?: boolean }) =>
      (await api.PATCH('/api/v1/tutor/notes/{nid}', { params: { path: { nid: id } }, body })).data!,
    onSuccess: refresh,
  })
}

/** `DELETE /tutor/notes/{nid}?version=` (a hard delete, confirmed first). */
export function useDeleteNote() {
  const refresh = useRefresh()
  return useMutation({
    ...WAITED_ON,
    mutationFn: async ({ id, version }: { id: string; version: number }) => {
      await api.DELETE('/api/v1/tutor/notes/{nid}', { params: { path: { nid: id }, query: { version } } })
    },
    onSuccess: refresh,
  })
}
