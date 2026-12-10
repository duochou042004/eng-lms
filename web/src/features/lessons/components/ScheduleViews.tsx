import { MapPin, Video } from 'lucide-react'
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { formatDayHeading, instantToZonedParts, weekdayOf } from '../../../lib/time/zoned'
import { LESSON_STATUS, StatusBadge, useMinWidth } from '../../../ui'
import type { LessonRow } from '../api/lessons'
import { useTimeRange } from '../model/display'
import styles from './Lessons.module.css'

/** The lessons of each visible day (in the account's zone). */
function byDay(lessons: readonly LessonRow[], zone: string) {
  const days = new Map<string, LessonRow[]>()
  for (const lesson of lessons) {
    const { date } = instantToZonedParts(lesson.startsAt, zone)
    days.set(date, [...(days.get(date) ?? []), lesson])
  }
  return days
}

/** A mode as an icon with its name for assistive technology. */
export function ModeIcon({ mode }: { mode: LessonRow['mode'] }) {
  const { t } = useTranslation('lessons')
  const Icon = mode === 'ONLINE' ? Video : MapPin
  return (
    <>
      <Icon aria-hidden="true" className={styles.modeIcon} />
      <span className={styles.visuallyHidden}>{t(`mode.${mode}`)}</span>
    </>
  )
}

export function LessonStatusBadge({ status }: { status: LessonRow['status'] }) {
  const { t } = useTranslation()
  return <StatusBadge status={LESSON_STATUS[status]} label={t(LESSON_STATUS[status].labelKey)} />
}

/** One lesson of the agenda: a link to its detail (UI rules: time, student, topic, mode and status). */
function LessonRowLink({ lesson, zone }: { lesson: LessonRow; zone: string }) {
  const { t } = useTranslation('lessons')
  const timeRange = useTimeRange()
  return (
    <Link to={`/tutor/lessons/${lesson.id}`} className={styles.row}>
      <span className={styles.time}>{timeRange(lesson.startsAt, lesson.durationMinutes, zone)}</span>
      <bdi className={styles.student}>{lesson.studentName}</bdi>
      {lesson.title ? (
        <bdi className={styles.title}>{lesson.title}</bdi>
      ) : (
        <span className={`${styles.title} ${styles.muted}`}>{t('row.noTitle')}</span>
      )}
      <span className={styles.status}>
        <ModeIcon mode={lesson.mode} />
        <LessonStatusBadge status={lesson.status} />
      </span>
    </Link>
  )
}

export interface WeekAgendaProps {
  days: readonly string[]
  lessons: readonly LessonRow[]
  zone: string
  today: string
  /** A day whose heading takes focus once shown (arriving from a month cell). */
  focusDay: string | null
}

/** The week as a day-grouped agenda (design §9, DEC-023): an `h2` per day, then its lessons or "No lessons". */
export function WeekAgenda({ days, lessons, zone, today, focusDay }: WeekAgendaProps) {
  const { t, i18n } = useTranslation('lessons')
  const grouped = byDay(lessons, zone)
  useEffect(() => {
    if (!focusDay) return
    const heading = document.getElementById(`day-${focusDay}`)
    heading?.focus()
    void heading?.scrollIntoView?.({ block: 'start' })
  }, [focusDay])
  return (
    <div className={styles.agenda}>
      {days.map((day) => {
        const rows = grouped.get(day) ?? []
        return (
          <section key={day} aria-labelledby={`day-${day}`} className={styles.day}>
            <h2 id={`day-${day}`} tabIndex={-1} className={styles.dayHeading}>
              {formatDayHeading(day, i18n.language)}
              {/* The space keeps "… 10/12 Hôm nay" two words in the accessible name (UX-2). */}
              {day === today ? (
                <>
                  {' '}
                  <span className={styles.todayTag}>{t('schedule.today')}</span>
                </>
              ) : null}
            </h2>
            {rows.length > 0 ? (
              <ul className={styles.rows}>
                {rows.map((lesson) => (
                  <li key={lesson.id}>
                    <LessonRowLink lesson={lesson} zone={zone} />
                  </li>
                ))}
              </ul>
            ) : (
              <p className={styles.muted}>{t('schedule.noLessons')}</p>
            )}
          </section>
        )
      })}
    </div>
  )
}

export interface MonthOverviewProps {
  days: readonly string[]
  counts: ReadonlyMap<string, number>
  today: string
  /** The search of the week view at a day (keeps the student filter). */
  weekSearch: (day: string) => string
}

/** Weekday names Monday to Sunday in `locale` (2027-03-01 is a Monday). */
const weekdayNames = (locale: string) =>
  Array.from({ length: 7 }, (_, i) =>
    new Intl.DateTimeFormat(locale, { weekday: 'short', timeZone: 'UTC' }).format(Date.UTC(2027, 2, 1 + i, 12)),
  )

/**
 * The month (design §9): at ≥ 768 px a 7-column grid of the days with their counts; below, the days that have lessons.
 * A day opens the week view at that day.
 */
export function MonthOverview({ days, counts, today, weekSearch }: MonthOverviewProps) {
  const { t, i18n } = useTranslation('lessons')
  const wide = useMinWidth('md')
  const label = (day: string) => {
    const count = counts.get(day) ?? 0
    return t('schedule.dayLink', {
      day: formatDayHeading(day, i18n.language),
      count: count > 0 ? t('schedule.count', { count }) : t('schedule.noLessons'),
    })
  }
  const link = (day: string) => ({ pathname: '/tutor/schedule', search: weekSearch(day) })
  if (!wide) {
    return (
      <ul aria-label={t('schedule.monthList')} className={styles.rows}>
        {days
          .filter((day) => (counts.get(day) ?? 0) > 0)
          .map((day) => (
            <li key={day}>
              <Link
                to={link(day)}
                state={{ focusDay: day }}
                aria-current={day === today ? 'date' : undefined}
                className={styles.dayRow}
              >
                <span aria-hidden="true" className={styles.dayNumber}>
                  {formatDayHeading(day, i18n.language)}
                </span>
                <span aria-hidden="true" className={styles.count}>
                  {t('schedule.count', { count: counts.get(day) })}
                </span>
                <span className={styles.visuallyHidden}>{label(day)}</span>
              </Link>
            </li>
          ))}
      </ul>
    )
  }
  return (
    <div>
      <div aria-hidden="true" className={styles.weekdays}>
        {weekdayNames(i18n.language).map((name) => (
          <span key={name}>{name}</span>
        ))}
      </div>
      <ol aria-label={t('schedule.monthGrid')} className={styles.monthGrid}>
        {days.map((day, i) => {
          const count = counts.get(day) ?? 0
          return (
            // The first day sits in its weekday's column (CSSOM style: allowed by the CSP).
            <li key={day} style={i === 0 ? { gridColumnStart: weekdayOf(day) } : undefined}>
              <Link
                to={link(day)}
                state={{ focusDay: day }}
                aria-current={day === today ? 'date' : undefined}
                className={styles.cell}
              >
                <span aria-hidden="true" className={styles.dayNumber}>
                  {Number(day.slice(8))}
                </span>
                {count > 0 ? (
                  <span aria-hidden="true" className={styles.count}>
                    {t('schedule.count', { count })}
                  </span>
                ) : null}
                <span className={styles.visuallyHidden}>{label(day)}</span>
              </Link>
            </li>
          )
        })}
      </ol>
    </div>
  )
}
