import type { LessonView } from '../api/lessons'

export interface LessonActions {
  complete: boolean
  absent: boolean
  cancel: boolean
  reschedule: boolean
  reopen: boolean
  delete: boolean
  /** Edit in place: the record fields; `editSchedule` adds the schedule fields. */
  edit: boolean
  editSchedule: boolean
}

/** What the detail offers (m3-schedule-design §4): only the legal transitions; Reopen until `reopenableUntil`, Delete when `deletable`. */
export function lessonActions(lesson: Pick<LessonView, 'status' | 'reopenableUntil' | 'deletable'>, now: Date) {
  const scheduled = lesson.status === 'SCHEDULED'
  return {
    complete: scheduled,
    absent: scheduled,
    cancel: scheduled,
    reschedule: scheduled,
    reopen:
      !scheduled &&
      lesson.status !== 'RESCHEDULED' &&
      lesson.reopenableUntil !== null &&
      now < new Date(lesson.reopenableUntil),
    delete: scheduled && lesson.deletable,
    edit: lesson.status !== 'RESCHEDULED',
    editSchedule: scheduled,
  } satisfies LessonActions
}
