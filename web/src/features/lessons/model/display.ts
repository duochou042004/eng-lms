import { useTranslation } from 'react-i18next'
import { formatTime, instantToZonedParts, sameZone } from '../../../lib/time/zoned'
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
