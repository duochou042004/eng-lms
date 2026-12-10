import { addDays, instantToZonedParts, todayIn, weekdayOf, zonedWallTimeToInstant } from '../../../lib/time/zoned'
import type { LessonMode, StudentLessonRow } from '../api/lessons'

export interface ScheduleDefaults {
  date: string
  time: string
  duration: string
  mode: LessonMode
  meetingUrl: string
  location: string
}

/** The last lesson (design §5.1): the first history row that has started (a cancelled lesson next week tops the history). */
export function lastLesson(history: readonly StudentLessonRow[], now: Date) {
  return history.find((row) => new Date(row.startsAt) < now) ?? null
}

/**
 * The F3 defaults (FR-LES-02, design §9) in the account's zone: from the last lesson its duration, mode and link or
 * location, and the next same weekday at its local time that is still ahead; without one, 60 minutes online at the next
 * full hour.
 */
export function scheduleDefaults(last: StudentLessonRow | null, zone: string, now: Date): ScheduleDefaults {
  const today = todayIn(zone, now)
  if (!last) {
    const { time } = instantToZonedParts(now, zone)
    const hour = Number(time.slice(0, 2)) + 1
    return {
      date: hour === 24 ? addDays(today, 1) : today,
      time: `${String(hour % 24).padStart(2, '0')}:00`,
      duration: '60',
      mode: 'ONLINE',
      meetingUrl: '',
      location: '',
    }
  }
  const { weekday, time } = instantToZonedParts(last.startsAt, zone)
  let date = addDays(today, (weekday - weekdayOf(today) + 7) % 7)
  if (zonedWallTimeToInstant(date, time, zone) <= now) date = addDays(date, 7)
  return {
    date,
    time,
    duration: String(last.durationMinutes),
    mode: last.mode,
    meetingUrl: last.meetingUrl ?? '',
    location: last.location ?? '',
  }
}
