import { describe, expect, it } from 'vitest'
import type { LessonView, StudentLessonRow } from '../api/lessons'
import { lessonActions } from './actions'
import { lastLesson, scheduleDefaults } from './defaults'
import { joinOpen } from './display'
import {
  EMPTY_VALUES,
  lessonSchema,
  mapLessonErrors,
  toCreateRequest,
  toFormValues,
  toPatchRequest,
  type LessonFormValues,
} from './lessonForm'
import { parseScheduleView, toScheduleParams, visibleRange } from './scheduleParams'

const ZONE = 'Asia/Ho_Chi_Minh'
const SID = '11111111-2222-4333-8444-555555555555'

function row(overrides: Partial<StudentLessonRow> = {}): StudentLessonRow {
  return {
    id: 'l1',
    studentId: SID,
    studentName: 'An',
    startsAt: '2026-12-08T03:30:00Z', // Tuesday 10:30 in Ho Chi Minh City
    durationMinutes: 45,
    title: null,
    mode: 'ONLINE',
    meetingUrl: 'https://meet.example.com/abc',
    location: null,
    status: 'COMPLETED',
    summaryForStudent: null,
    noteExcerpt: null,
    ...overrides,
  }
}

describe('F3 defaults (design §9)', () => {
  const now = new Date('2026-12-10T05:00:00Z') // Thursday 12:00 local

  it('from the last lesson: its duration, mode and link, the next same weekday at its local time', () => {
    expect(scheduleDefaults(row(), ZONE, now)).toEqual({
      date: '2026-12-15',
      time: '10:30',
      duration: '45',
      mode: 'ONLINE',
      meetingUrl: 'https://meet.example.com/abc',
      location: '',
    })
  })

  it('the same weekday today when its time is still ahead, else next week', () => {
    const thursdayMorning = row({ startsAt: '2026-12-03T01:00:00Z' }) // Thursday 08:00
    const thursdayEvening = row({
      startsAt: '2026-12-03T12:00:00Z',
      mode: 'OFFLINE',
      meetingUrl: null,
      location: 'P.3',
    })
    expect(scheduleDefaults(thursdayMorning, ZONE, now).date).toBe('2026-12-17')
    expect(scheduleDefaults(thursdayEvening, ZONE, now)).toMatchObject({
      date: '2026-12-10',
      time: '19:00',
      mode: 'OFFLINE',
      location: 'P.3',
    })
  })

  it('without a last lesson: 60 minutes online at the next full hour (tomorrow after 23:00)', () => {
    expect(scheduleDefaults(null, ZONE, now)).toMatchObject({
      date: '2026-12-10',
      time: '13:00',
      duration: '60',
      mode: 'ONLINE',
    })
    expect(scheduleDefaults(null, ZONE, new Date('2026-12-10T16:30:00Z'))).toMatchObject({
      date: '2026-12-11',
      time: '00:00',
    })
  })

  it('the last lesson is the first history row that has started', () => {
    const future = row({ id: 'f', startsAt: '2026-12-20T03:00:00Z', status: 'CANCELLED' })
    expect(lastLesson([future, row()], now)?.id).toBe('l1')
    expect(lastLesson([future], now)).toBeNull()
  })
})

describe('transition availability (design §4)', () => {
  const now = new Date('2026-12-10T05:00:00Z')
  const lesson = (status: LessonView['status'], extra: Partial<LessonView> = {}) => ({
    status,
    reopenableUntil: null,
    deletable: false,
    ...extra,
  })

  it('SCHEDULED: complete, absent, cancel, reschedule, edit both groups; delete only when deletable', () => {
    expect(lessonActions(lesson('SCHEDULED'), now)).toEqual({
      complete: true,
      absent: true,
      cancel: true,
      reschedule: true,
      reopen: false,
      delete: false,
      edit: true,
      editSchedule: true,
    })
    expect(lessonActions(lesson('SCHEDULED', { deletable: true }), now).delete).toBe(true)
  })

  it.each(['COMPLETED', 'STUDENT_ABSENT', 'CANCELLED'] as const)('%s: reopen only until reopenableUntil', (status) => {
    const open = lessonActions(lesson(status, { reopenableUntil: '2026-12-11T00:00:00Z' }), now)
    expect(open).toMatchObject({
      reopen: true,
      complete: false,
      cancel: false,
      delete: false,
      edit: true,
      editSchedule: false,
    })
    expect(lessonActions(lesson(status, { reopenableUntil: '2026-12-10T04:59:00Z' }), now).reopen).toBe(false)
    expect(lessonActions(lesson(status), now).reopen).toBe(false)
  })

  it('RESCHEDULED: nothing', () => {
    expect(
      Object.values(lessonActions(lesson('RESCHEDULED', { reopenableUntil: '2027-01-01T00:00:00Z' }), now)),
    ).toEqual(Array(8).fill(false))
  })
})

describe('the lesson form', () => {
  const values = (extra: Partial<LessonFormValues> = {}): LessonFormValues => ({
    ...EMPTY_VALUES,
    studentId: SID,
    date: '2026-12-15',
    time: '09:00',
    ...extra,
  })

  it('stores the wall time of the account zone as its instant, with only the mode field', () => {
    expect(
      toCreateRequest(values({ meetingUrl: ' https://m.example.com/x ', location: 'ignored', note: ' ' }), ZONE, false),
    ).toEqual({
      studentId: SID,
      startsAt: '2026-12-15T02:00:00.000Z',
      durationMinutes: 60,
      mode: 'ONLINE',
      meetingUrl: 'https://m.example.com/x',
      location: undefined,
      title: undefined,
      note: undefined,
      allowOverlap: undefined,
    })
    expect(toCreateRequest(values(), 'Europe/London', true)).toMatchObject({
      startsAt: '2026-12-15T09:00:00.000Z',
      allowOverlap: true,
    })
  })

  it('validates the shown fields (durations 5–600, http/https links of online lessons only)', () => {
    const create = lessonSchema('create')
    const issues = (v: LessonFormValues) =>
      create.safeParse(v).error?.issues.map((i) => `${String(i.path[0])}:${i.message}`) ?? []
    expect(issues(values())).toEqual([])
    expect(issues(values({ studentId: '', date: '', time: '' }))).toEqual([
      'studentId:form.errors.REQUIRED',
      'date:form.errors.REQUIRED',
      'time:form.errors.REQUIRED',
    ])
    expect(issues(values({ duration: '4' }))).toEqual(['duration:form.errors.duration'])
    expect(issues(values({ duration: '601' }))).toEqual(['duration:form.errors.duration'])
    expect(issues(values({ duration: '600' }))).toEqual([])
    expect(issues(values({ meetingUrl: 'javascript:alert(1)' }))).toEqual(['meetingUrl:form.errors.meetingUrl'])
    expect(issues(values({ meetingUrl: 'ftp://x.example.com' }))).toEqual(['meetingUrl:form.errors.meetingUrl'])
    expect(issues(values({ mode: 'OFFLINE', meetingUrl: 'not a url' }))).toEqual([])
    expect(issues(values({ title: 'x'.repeat(201) }))).toEqual(['title:form.errors.TOO_LONG'])
    expect(lessonSchema('editRecord').safeParse(values({ studentId: '', date: '' })).success).toBe(true)
  })

  it('an edit sends the version and the changed fields only', () => {
    const lesson = {
      id: 'l1',
      studentId: SID,
      studentName: 'An',
      startsAt: '2026-12-15T02:00:00Z',
      durationMinutes: 60,
      mode: 'ONLINE',
      meetingUrl: 'https://m.example.com/a',
      location: null,
      title: 'Speaking',
      status: 'SCHEDULED',
      summaryForStudent: null,
      attendanceNote: null,
    } as LessonView
    const initial = toFormValues(lesson, ZONE)
    expect(initial).toMatchObject({ date: '2026-12-15', time: '09:00', duration: '60' })
    expect(toPatchRequest(initial, initial, 'editSchedule', ZONE, 3, false)).toBeNull()
    expect(toPatchRequest(initial, { ...initial, title: '', time: '10:00' }, 'editSchedule', ZONE, 3, true)).toEqual({
      version: 3,
      title: null,
      startsAt: '2026-12-15T03:00:00.000Z',
      allowOverlap: true,
    })
    expect(
      toPatchRequest(initial, { ...initial, mode: 'OFFLINE', location: 'P.3' }, 'editSchedule', ZONE, 3, false),
    ).toEqual({
      version: 3,
      mode: 'OFFLINE',
      location: 'P.3',
    })
  })

  it("maps the server's field errors to the shown fields; others to the summary", () => {
    expect(
      mapLessonErrors(
        [
          { field: 'startsAt', code: 'INVALID_VALUE' },
          { field: 'note', code: 'TOO_LONG' },
          { field: 'version', code: 'REQUIRED' },
        ],
        ['date', 'note'],
      ),
    ).toEqual({
      fields: [
        { path: 'date', message: 'form.errors.startsAtRange' },
        { path: 'note', message: 'form.errors.TOO_LONG' },
      ],
      unknown: ['form.errors.server'],
    })
  })
})

describe('the schedule URL (IA §5)', () => {
  it('reads valid values and drops invalid ones', () => {
    expect(parseScheduleView(new URLSearchParams(`view=month&date=2026-12-15&student=${SID}`))).toEqual({
      view: 'month',
      date: '2026-12-15',
      student: SID,
    })
    expect(parseScheduleView(new URLSearchParams('view=year&date=2026-02-30&student=x'))).toEqual({
      view: 'week',
      date: null,
      student: null,
    })
    expect(toScheduleParams({ view: 'week', date: '2026-12-15', student: null }).toString()).toBe('date=2026-12-15')
  })

  it('asks for the visible days in the account zone, half-open', () => {
    const week = visibleRange('week', '2026-12-17', ZONE)
    expect(week.days).toHaveLength(7)
    expect(week).toMatchObject({
      first: '2026-12-14',
      from: '2026-12-13T17:00:00.000Z',
      to: '2026-12-20T17:00:00.000Z',
    })
    const month = visibleRange('month', '2027-02-10', 'Europe/London')
    expect(month.days).toHaveLength(28)
    expect(month).toMatchObject({ from: '2027-02-01T00:00:00.000Z', to: '2027-03-01T00:00:00.000Z' })
  })
})

describe('the Join window (T-M3.4 UI rules)', () => {
  const lesson = row({ status: 'SCHEDULED', startsAt: '2026-12-08T03:30:00Z', durationMinutes: 45 })
  const at = (iso: string) => new Date(iso).getTime()

  it('opens 15 minutes before the start and closes at the end', () => {
    expect(joinOpen(lesson, at('2026-12-08T03:14:59Z'))).toBe(false)
    expect(joinOpen(lesson, at('2026-12-08T03:15:00Z'))).toBe(true)
    expect(joinOpen(lesson, at('2026-12-08T04:14:59Z'))).toBe(true) // in progress
    expect(joinOpen(lesson, at('2026-12-08T04:15:00Z'))).toBe(false)
  })

  it('only for a scheduled online lesson with a link', () => {
    const now = at('2026-12-08T03:30:00Z')
    expect(joinOpen({ ...lesson, mode: 'OFFLINE', meetingUrl: null }, now)).toBe(false)
    expect(joinOpen({ ...lesson, meetingUrl: null }, now)).toBe(false)
    for (const status of ['CANCELLED', 'COMPLETED', 'STUDENT_ABSENT', 'RESCHEDULED'] as const)
      expect(joinOpen({ ...lesson, status }, now)).toBe(false)
  })
})
