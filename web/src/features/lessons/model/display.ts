import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { formatDayHeading, formatTime, instantToZonedParts, sameZone } from '../../../lib/time/zoned'
import type { LessonRow } from '../api/lessons'

const MINUTE_MS = 60_000

/** "Times are in Asia/Ho_Chi_Minh." when the account's zone is not the browser's (UI rules: shown once), else nothing. */
export function useZoneNote(zone: string) {
  const { t } = useTranslation('lessons')
  const browser = Intl.DateTimeFormat().resolvedOptions().timeZone
  return sameZone(zone, browser) ? undefined : t('schedule.zone', { zone })
}

/** "09:00–10:00" in the account's zone. */
export function useTimeRange() {
  const { t } = useTranslation('lessons')
  return (startsAt: string, durationMinutes: number, zone: string) =>
    t('row.time', {
      start: formatTime(startsAt, zone),
      end: formatTime(new Date(new Date(startsAt).getTime() + durationMinutes * MINUTE_MS), zone),
    })
}

/** "09:00–10:00, Thứ Ba, 15/12/2026" in the account's zone: the lesson pages' one format (T-M3.5 AC9). */
export function useLessonWhen() {
  const { i18n } = useTranslation('lessons')
  const timeRange = useTimeRange()
  return (lesson: Pick<LessonRow, 'startsAt' | 'durationMinutes'>, zone: string, withYear = true) => ({
    time: timeRange(lesson.startsAt, lesson.durationMinutes, zone),
    day: formatDayHeading(instantToZonedParts(lesson.startsAt, zone).date, i18n.language, withYear),
  })
}

/** The lessons of each visible day (in the account's zone), in their order. */
export function byDay<T extends { startsAt: string }>(lessons: readonly T[], zone: string) {
  const days = new Map<string, T[]>()
  for (const lesson of lessons) {
    const { date } = instantToZonedParts(lesson.startsAt, zone)
    days.set(date, [...(days.get(date) ?? []), lesson])
  }
  return days
}

/** The statuses a month counts (design §9): every status but RESCHEDULED and CANCELLED. */
export function countByDay(lessons: readonly LessonRow[], zone: string) {
  const counts = new Map<string, number>()
  for (const lesson of lessons) {
    if (lesson.status === 'RESCHEDULED' || lesson.status === 'CANCELLED') continue
    const { date } = instantToZonedParts(lesson.startsAt, zone)
    counts.set(date, (counts.get(date) ?? 0) + 1)
  }
  return counts
}

/** How long before the start Join appears (UI rules T-M3.4). */
const JOIN_LEAD_MS = 15 * MINUTE_MS

/**
 * Whether Join shows (T-M3.4 UI rules): an ONLINE, SCHEDULED lesson with a link, from 15 minutes before its start to its
 * end, on the client clock `now` (ms).
 */
export function joinOpen(
  lesson: Pick<LessonRow, 'mode' | 'status' | 'startsAt' | 'durationMinutes' | 'meetingUrl'>,
  now: number,
) {
  const start = new Date(lesson.startsAt).getTime()
  return (
    lesson.mode === 'ONLINE' &&
    lesson.status === 'SCHEDULED' &&
    lesson.meetingUrl !== null &&
    now >= start - JOIN_LEAD_MS &&
    now < start + lesson.durationMinutes * MINUTE_MS
  )
}

/** The client clock, updated at each minute boundary (Join's window is re-evaluated every minute). */
export function useMinuteClock() {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setTimeout(() => setNow(Date.now()), MINUTE_MS - (Date.now() % MINUTE_MS))
    return () => clearTimeout(timer)
  }, [now])
  return now
}
