import { useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { useMyUpcoming, type MyLesson } from '../api/studentLessons'
import { cachedAccountZone } from '../api/session'
import { useLessonName, useMinuteClock } from '../model/display'
import { Loaded } from '../routes/WorkspaceOverviewTab'
import '../i18n'
import styles from './Lessons.module.css'
import { LessonStatusBadge, ModeIcon } from './ScheduleViews'
import { JoinLink, LessonWhen } from './WorkspaceLessons'

/**
 * One of the student's lessons (UI rules): the date and time (the link to the detail, never wrapping), the status, the
 * topic (breaking at spaces), the format and Join inside its window. Only `StudentLessonResponse` fields (ADR-0016).
 */
export function MyLessonRow({ lesson, zone, now }: { lesson: MyLesson; zone: string; now: number }) {
  const { t } = useTranslation('lessons')
  const name = useLessonName()
  return (
    <li className={styles.card}>
      <span className={styles.when}>
        <LessonWhen lesson={lesson} zone={zone} to={`/student/lessons/${lesson.id}`} />
        <LessonStatusBadge status={lesson.status} />
      </span>
      {lesson.title ? (
        <bdi className={styles.text}>{lesson.title}</bdi>
      ) : (
        <span className={styles.muted}>{t('row.noTitle')}</span>
      )}
      <span className={styles.statusLine}>
        <span className={styles.joinRow}>
          <ModeIcon mode={lesson.mode} />
          <span aria-hidden="true">{t(`mode.${lesson.mode}`)}</span>
        </span>
        <JoinLink lesson={lesson} now={now} name={t('workspace.joinName', { when: name(lesson, zone) })} />
      </span>
    </li>
  )
}

/**
 * Home's **Next lesson** (FR-DASH-03 M3 part, design §9): the first of `scope=upcoming` with Join inside its window, or
 * its empty line. Offline the query pauses (no request, no alert): the last answer or the loading line stays.
 * Composed into the shell's Home by the router (the shell chunk loads no lessons code, NFR-PERF-03).
 */
export function StudentNextLesson() {
  const { t } = useTranslation('lessons')
  const zone = cachedAccountZone(useQueryClient())
  const now = useMinuteClock()
  const upcoming = useMyUpcoming()
  const next = upcoming.data?.[0]
  return (
    <section aria-labelledby="home-next" className={styles.section}>
      <h2 id="home-next" tabIndex={-1} className={styles.sectionTitle}>
        {t('workspace.nextHeading')}
      </h2>
      <Loaded query={upcoming} headingId="home-next">
        {next ? (
          <ul className={styles.timeline}>
            <MyLessonRow lesson={next} zone={zone} now={now} />
          </ul>
        ) : (
          <p className={styles.muted}>{t('workspace.nextNone')}</p>
        )}
      </Loaded>
    </section>
  )
}
