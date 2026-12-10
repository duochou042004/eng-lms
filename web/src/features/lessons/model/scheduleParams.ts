import { addDays, addMonths, isDate, startOfMonth, startOfWeek, zonedWallTimeToInstant } from '../../../lib/time/zoned'

/** The Schedule page's view in the URL (IA §5: `view=week|month&date=YYYY-MM-DD&student=:sid`); Back and Forward restore it. */
export interface ScheduleView {
  view: 'week' | 'month'
  /** A day in the account's zone; `null` = today. */
  date: string | null
  student: string | null
}

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Reads the view; an invalid value falls back to its default (week, today, every student). */
export function parseScheduleView(params: URLSearchParams): ScheduleView {
  const date = params.get('date')
  const student = params.get('student')
  return {
    view: params.get('view') === 'month' ? 'month' : 'week',
    date: date && isDate(date) ? date : null,
    student: student && UUID.test(student) ? student.toLowerCase() : null,
  }
}

export function toScheduleParams({ view, date, student }: ScheduleView) {
  const params = new URLSearchParams()
  if (view === 'month') params.set('view', 'month')
  if (date) params.set('date', date)
  if (student) params.set('student', student)
  return params
}

/** The visible days: a Monday-to-Sunday week or a calendar month, as days and as the API's half-open instant range. */
export function visibleRange(view: ScheduleView['view'], day: string, zone: string) {
  const first = view === 'week' ? startOfWeek(day) : startOfMonth(day)
  const end = view === 'week' ? addDays(first, 7) : addMonths(first, 1)
  const days: string[] = []
  for (let d = first; d < end; d = addDays(d, 1)) days.push(d)
  return {
    first,
    days,
    from: zonedWallTimeToInstant(first, '00:00', zone).toISOString(),
    to: zonedWallTimeToInstant(end, '00:00', zone).toISOString(),
  }
}
