import { z } from 'zod'
import type { FieldError } from '../../../lib/api'
import { instantToZonedParts, isDate, isTime, zonedWallTimeToInstant } from '../../../lib/time/zoned'
import type {
  CreateLessonRequest,
  LessonMode,
  LessonView,
  RescheduleLessonRequest,
  UpdateLessonRequest,
} from '../api/lessons'

// The CSP has no 'unsafe-eval' (security.md §5): zod's eval-based fast path stays off (as the other forms' schemas).
z.config({ jitless: true })

/** Every field of the lesson forms; each form renders a subset (`FIELDS`). */
export interface LessonFormValues {
  studentId: string
  date: string
  time: string
  duration: string
  mode: LessonMode
  meetingUrl: string
  location: string
  title: string
  note: string
  summaryForStudent: string
  attendanceNote: string
}

export type LessonField = keyof LessonFormValues

/** A field's input id (the error summary's link target). */
export const fieldId = (field: LessonField) => `lesson-${field}`
export type LessonFormKind = 'create' | 'reschedule' | 'editSchedule' | 'editRecord'

const SCHEDULE: LessonField[] = ['date', 'time', 'duration', 'mode', 'meetingUrl', 'location']
const RECORD: LessonField[] = ['title', 'summaryForStudent', 'attendanceNote']

/** The fields each form shows, in order (design §9; the edit groups of design §4). */
export const FIELDS: Record<LessonFormKind, readonly LessonField[]> = {
  create: ['studentId', ...SCHEDULE, 'title', 'note'],
  reschedule: SCHEDULE,
  editSchedule: [...SCHEDULE, ...RECORD],
  editRecord: RECORD,
}

/** validation-rules "lessons" and "notes" (T-M3.1, T-M3.2). */
export const LIMITS = {
  durationMin: 5,
  durationMax: 600,
  title: 200,
  location: 200,
  meetingUrl: 2048,
  note: 10_000,
  summaryForStudent: 5_000,
  attendanceNote: 2_000,
  cancelReason: 500,
} as const

export const DURATION_PRESETS = ['30', '45', '60', '90'] as const

const length = (value: string) => [...value].length

/** An `http`/`https` URL with a host (the Common "URL" rule). */
export function isWebUrl(value: string) {
  try {
    const url = new URL(value)
    return (url.protocol === 'http:' || url.protocol === 'https:') && url.hostname !== ''
  } catch {
    return false
  }
}

/** Message keys (`form.errors.<code>`) in the `lessons` namespace. */
const REQUIRED = 'form.errors.REQUIRED'

/**
 * The form's schema for `kind`: only the shown fields are checked; the link is checked only for an online lesson and
 * the place only for an in-person one (the other stays in the form, unsent).
 */
export function lessonSchema(kind: LessonFormKind) {
  const shown = new Set(FIELDS[kind])
  return z
    .object({
      studentId: z.string(),
      date: z.string(),
      time: z.string(),
      duration: z.string(),
      mode: z.enum(['ONLINE', 'OFFLINE']),
      meetingUrl: z.string(),
      location: z.string(),
      title: z.string(),
      note: z.string(),
      summaryForStudent: z.string(),
      attendanceNote: z.string(),
    })
    .superRefine((v, ctx) => {
      const fail = (path: LessonField, message: string) => ctx.addIssue({ code: 'custom', path: [path], message })
      if (shown.has('studentId') && !v.studentId) fail('studentId', REQUIRED)
      if (shown.has('date')) {
        if (!v.date) fail('date', REQUIRED)
        else if (!isDate(v.date)) fail('date', 'form.errors.INVALID_FORMAT')
      }
      if (shown.has('time')) {
        if (!v.time) fail('time', REQUIRED)
        else if (!isTime(v.time)) fail('time', 'form.errors.INVALID_FORMAT')
      }
      if (shown.has('duration')) {
        const minutes = Number(v.duration.trim())
        if (!v.duration.trim()) fail('duration', REQUIRED)
        else if (!/^\d+$/.test(v.duration.trim()) || minutes < LIMITS.durationMin || minutes > LIMITS.durationMax)
          fail('duration', 'form.errors.duration')
      }
      const url = v.meetingUrl.trim()
      if (shown.has('meetingUrl') && v.mode === 'ONLINE' && url) {
        if (length(url) > LIMITS.meetingUrl) fail('meetingUrl', 'form.errors.TOO_LONG')
        else if (!isWebUrl(url)) fail('meetingUrl', 'form.errors.meetingUrl')
      }
      if (shown.has('location') && v.mode === 'OFFLINE' && length(v.location.trim()) > LIMITS.location)
        fail('location', 'form.errors.TOO_LONG')
      for (const field of ['title', 'note', 'summaryForStudent', 'attendanceNote'] as const)
        if (shown.has(field) && length(v[field].trim()) > LIMITS[field]) fail(field, 'form.errors.TOO_LONG')
    })
}

export const EMPTY_VALUES: LessonFormValues = {
  studentId: '',
  date: '',
  time: '',
  duration: '60',
  mode: 'ONLINE',
  meetingUrl: '',
  location: '',
  title: '',
  note: '',
  summaryForStudent: '',
  attendanceNote: '',
}

/** The form values of a stored lesson, in the account's zone. */
export function toFormValues(lesson: LessonView, zone: string): LessonFormValues {
  const { date, time } = instantToZonedParts(lesson.startsAt, zone)
  return {
    ...EMPTY_VALUES,
    studentId: lesson.studentId,
    date,
    time,
    duration: String(lesson.durationMinutes),
    mode: lesson.mode,
    meetingUrl: lesson.meetingUrl ?? '',
    location: lesson.location ?? '',
    title: lesson.title ?? '',
    summaryForStudent: lesson.summaryForStudent ?? '',
    attendanceNote: lesson.attendanceNote ?? '',
  }
}

const startsAt = (v: LessonFormValues, zone: string) => zonedWallTimeToInstant(v.date, v.time, zone).toISOString()
const optional = (value: string) => value.trim() || undefined

/** The schedule fields as the API takes them: the instant of the wall time in the account's zone, the shown mode's field only. */
function scheduleBody(v: LessonFormValues, zone: string) {
  return {
    startsAt: startsAt(v, zone),
    durationMinutes: Number(v.duration.trim()),
    mode: v.mode,
    meetingUrl: v.mode === 'ONLINE' ? optional(v.meetingUrl) : undefined,
    location: v.mode === 'OFFLINE' ? optional(v.location) : undefined,
  }
}

export function toCreateRequest(v: LessonFormValues, zone: string, allowOverlap: boolean): CreateLessonRequest {
  return {
    studentId: v.studentId,
    ...scheduleBody(v, zone),
    title: optional(v.title),
    note: optional(v.note),
    allowOverlap: allowOverlap || undefined,
  }
}

export function toRescheduleRequest(
  v: LessonFormValues,
  zone: string,
  version: number,
  allowOverlap: boolean,
): RescheduleLessonRequest {
  return { version, ...scheduleBody(v, zone), allowOverlap: allowOverlap || undefined }
}

/**
 * The PATCH body of an edit: `version` and the changed fields only (absent = unchanged, `null` clears a text). A changed
 * mode sends the mode and its own field. `null` when nothing changed.
 */
export function toPatchRequest(
  initial: LessonFormValues,
  v: LessonFormValues,
  kind: 'editSchedule' | 'editRecord',
  zone: string,
  version: number,
  allowOverlap: boolean,
): UpdateLessonRequest | null {
  const body: UpdateLessonRequest = { version }
  const text = (value: string) => value.trim() || null
  for (const field of ['title', 'summaryForStudent', 'attendanceNote'] as const)
    if (v[field].trim() !== initial[field].trim()) body[field] = text(v[field])
  if (kind === 'editSchedule') {
    const at = startsAt(v, zone)
    if (at !== startsAt(initial, zone)) body.startsAt = at
    if (Number(v.duration.trim()) !== Number(initial.duration)) body.durationMinutes = Number(v.duration.trim())
    if (v.mode !== initial.mode) body.mode = v.mode
    if (v.mode === 'ONLINE' && (body.mode || v.meetingUrl.trim() !== initial.meetingUrl.trim()))
      body.meetingUrl = text(v.meetingUrl)
    if (v.mode === 'OFFLINE' && (body.mode || v.location.trim() !== initial.location.trim()))
      body.location = text(v.location)
    if (allowOverlap && (body.startsAt || body.durationMinutes)) body.allowOverlap = true
  }
  return Object.keys(body).length > 1 ? body : null
}

const SERVER_FIELDS: Record<string, LessonField> = {
  studentId: 'studentId',
  startsAt: 'date',
  durationMinutes: 'duration',
  mode: 'mode',
  meetingUrl: 'meetingUrl',
  location: 'location',
  title: 'title',
  note: 'note',
  summaryForStudent: 'summaryForStudent',
  attendanceNote: 'attendanceNote',
}
const KNOWN_CODES = new Set(['REQUIRED', 'TOO_LONG', 'INVALID_FORMAT', 'INVALID_VALUE'])

/** Maps a 422's `errors[]` to the shown fields (interaction-states §2.2); anything else goes to the summary. */
export function mapLessonErrors(errors: readonly FieldError[], shown: readonly LessonField[]) {
  const fields: Array<{ path: LessonField; message: string }> = []
  const unknown: string[] = []
  for (const { field, code } of errors) {
    const path = SERVER_FIELDS[field]
    const message =
      field === 'startsAt' && code === 'INVALID_VALUE'
        ? 'form.errors.startsAtRange'
        : field === 'studentId' && code === 'INVALID_VALUE'
          ? 'form.errors.studentArchived'
          : `form.errors.${KNOWN_CODES.has(code) ? code : 'server'}`
    if (path && shown.includes(path)) fields.push({ path, message })
    else unknown.push('form.errors.server')
  }
  return { fields, unknown }
}
