import { Lock } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Markdown } from '../../../lib/markdown'
import { ButtonLink } from '../../../ui'
import { useStudentUpcoming, type StudentLessonRow } from '../api/lessons'
import { useAccountZone } from '../api/session'
import { joinOpen, useLessonWhen, useMinuteClock } from '../model/display'
import '../i18n'
import styles from './Lessons.module.css'
import { LessonStatusBadge } from './ScheduleViews'

type When = Pick<StudentLessonRow, 'startsAt' | 'durationMinutes'>

/** The date and time, each never broken inside (UI rules); a link to `to` (the lesson's detail) when given. */
export function LessonWhen({ lesson, zone, to }: { lesson: When; zone: string; to?: string }) {
  const when = useLessonWhen()(lesson, zone)
  const text = (
    <>
      <span className={styles.nowrap}>{when.time},</span> <span className={styles.nowrap}>{when.day}</span>
    </>
  )
  return to ? (
    <Link to={to} className={styles.whenLink}>
      <span>{text}</span>
    </Link>
  ) : (
    <span className={styles.time}>{text}</span>
  )
}

/** Join (inside its window, T-M3.4 rules; kept while focused) for an online lesson; `name` completes its accessible name. */
export function JoinLink({ lesson, now, name }: { lesson: Parameters<typeof joinOpen>[0]; now: number; name: string }) {
  const { t } = useTranslation('lessons')
  const [focused, setFocused] = useState(false)
  if (!joinOpen(lesson, now) && !focused) return null
  return (
    <span className={styles.contents} onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}>
      <ButtonLink to={lesson.meetingUrl!} target="_blank" rel="noopener noreferrer">
        {t('workspace.join')}
        <span className={styles.visuallyHidden}> {name}</span>
      </ButtonLink>
    </span>
  )
}

/** The topic, the summary (three lines) and the private note's excerpt in the tutor-only style (UI rules). */
export function LessonContent({ lesson }: { lesson: StudentLessonRow }) {
  const { t } = useTranslation('lessons')
  return (
    <>
      {lesson.title ? (
        <bdi className={styles.text}>{lesson.title}</bdi>
      ) : (
        <span className={styles.muted}>{t('row.noTitle')}</span>
      )}
      {lesson.summaryForStudent ? (
        <div>
          <span className={styles.fieldLabel}>{t('workspace.summary')}</span>
          <p className={styles.clamp}>
            <bdi>{lesson.summaryForStudent}</bdi>
          </p>
        </div>
      ) : null}
      {lesson.noteExcerpt ? (
        <div className={styles.private}>
          <span className={styles.privateLabel}>
            <Lock aria-hidden="true" className={styles.modeIcon} />
            {t('workspace.privateNote')}
          </span>
          {/* The excerpt in the notes' Markdown subset, as the note itself (the safe renderer, security.md §6). */}
          <Markdown text={lesson.noteExcerpt} newTabLabel={t('detail.newTab')} />
        </div>
      ) : null}
    </>
  )
}

/** One lesson of the workspace lists: date and time (the link to the detail), status, topic, summary, note excerpt. */
export function TimelineRow({ lesson, zone }: { lesson: StudentLessonRow; zone: string }) {
  return (
    <li className={styles.card}>
      <span className={styles.when}>
        <LessonWhen lesson={lesson} zone={zone} to={`/tutor/lessons/${lesson.id}`} />
        <LessonStatusBadge status={lesson.status} />
      </span>
      <LessonContent lesson={lesson} />
    </li>
  )
}

/**
 * The workspace header's next lesson (IA §2, T-M3.5 scope 1): the first upcoming lesson (design §5.1) with Join inside
 * its window; nothing while loading or on an error (the Overview shows those). Composed into the students feature's
 * header by the router.
 */
export function WorkspaceNextLesson({ studentId }: { studentId: string }) {
  const { t } = useTranslation('lessons')
  const zone = useAccountZone()
  const upcoming = useStudentUpcoming(studentId)
  const now = useMinuteClock()
  const when = useLessonWhen()
  if (!upcoming.data) return null
  const next = upcoming.data[0]
  if (!next) return <span className={styles.muted}>{t('workspace.headerNone')}</span>
  const { time, day } = when(next, zone, false)
  return (
    <span className={styles.headerNext}>
      <Link to={`/tutor/lessons/${next.id}`} className={styles.target}>
        {t('workspace.headerNext')} <span className={styles.nowrap}>{time},</span>{' '}
        <span className={styles.nowrap}>{day}</span>
      </Link>
      <JoinLink lesson={next} now={now} name={t('workspace.joinName', { when: `${time}, ${day}` })} />
    </span>
  )
}
