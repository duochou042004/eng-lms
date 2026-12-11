import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useParams } from 'react-router'
import { Button, ButtonLink, DelayedSkeleton, InlineAlert, Skeleton } from '../../../ui'
import { useStudentHistory, useStudentUpcoming } from '../api/lessons'
import { useAccountZone } from '../api/session'
import styles from '../components/Lessons.module.css'
import { LessonStatusBadge } from '../components/ScheduleViews'
import { JoinLink, LessonContent, LessonWhen } from '../components/WorkspaceLessons'
import { useLessonWhen, useMinuteClock } from '../model/display'
import '../i18n'

/**
 * `/tutor/students/:studentId` (IA §2 Overview, T-M3.5 scope 1): **Next lesson** (the first of `scope=upcoming`, with
 * Join and Open) and **Last lesson** (design §5.1: the first history row that has started, with its summary and private
 * note excerpt), so "what did we do last time?" is one click from the student's page.
 */
export function WorkspaceOverviewTab() {
  const { t } = useTranslation('lessons')
  const { studentId = '' } = useParams()
  const zone = useAccountZone()
  const now = useMinuteClock()
  const when = useLessonWhen()
  const upcoming = useStudentUpcoming(studentId)
  const history = useStudentHistory(studentId)
  const next = upcoming.data?.[0]
  // shortcut: page 1 only (design §5.1); upgrade to a server-side "last" query if a tutor reports it.
  const last = history.data?.find((lesson) => new Date(lesson.startsAt).getTime() < now)
  const name = (lesson: { startsAt: string; durationMinutes: number }) => {
    const { time, day } = when(lesson, zone)
    return `${time}, ${day}`
  }
  return (
    <>
      <section aria-labelledby="workspace-next" className={styles.section}>
        <h2 id="workspace-next" tabIndex={-1} className={styles.sectionTitle}>
          {t('workspace.nextHeading')}
        </h2>
        <Loaded query={upcoming} headingId="workspace-next">
          {next ? (
            <div className={styles.card}>
              <LessonWhen lesson={next} zone={zone} />
              <LessonContent lesson={next} />
              <div className={styles.cardActions}>
                <JoinLink lesson={next} now={now} name={t('workspace.joinName', { when: name(next) })} />
                <ButtonLink variant="secondary" to={`/tutor/lessons/${next.id}`}>
                  {t('workspace.open')}
                  <span className={styles.visuallyHidden}> {name(next)}</span>
                </ButtonLink>
              </div>
            </div>
          ) : (
            <p className={styles.muted}>{t('workspace.nextNone')}</p>
          )}
        </Loaded>
      </section>
      <section aria-labelledby="workspace-last" className={styles.section}>
        <h2 id="workspace-last" tabIndex={-1} className={styles.sectionTitle}>
          {t('workspace.lastHeading')}
        </h2>
        <Loaded query={history} headingId="workspace-last">
          {last ? (
            <div className={styles.card}>
              <span className={styles.when}>
                <LessonWhen lesson={last} zone={zone} />
                <LessonStatusBadge status={last.status} />
              </span>
              <LessonContent lesson={last} />
              <div className={styles.cardActions}>
                <ButtonLink variant="secondary" to={`/tutor/lessons/${last.id}`}>
                  {t('workspace.open')}
                  <span className={styles.visuallyHidden}> {name(last)}</span>
                </ButtonLink>
              </div>
            </div>
          ) : (
            <p className={styles.muted}>{t('workspace.lastNone')}</p>
          )}
        </Loaded>
      </section>
    </>
  )
}

interface LoadedProps {
  query: { isPending: boolean; isError: boolean; refetch: () => Promise<unknown> }
  /** The section heading: Try again unmounts with the alert, so focus goes there first. */
  headingId: string
  children: ReactNode
}

/** A card's loading (skeleton after 150 ms) and error (Try again) states; the content once loaded. */
export function Loaded({ query, headingId, children }: LoadedProps) {
  const { t } = useTranslation('lessons')
  if (query.isError)
    return (
      <InlineAlert
        tone="danger"
        title={t('workspace.errorTitle')}
        action={
          <Button
            variant="secondary"
            onPress={() => {
              document.getElementById(headingId)?.focus()
              void query.refetch()
            }}
          >
            {t('workspace.retry')}
          </Button>
        }
      >
        {t('workspace.errorDescription')}
      </InlineAlert>
    )
  if (query.isPending)
    return (
      <output aria-busy="true" aria-label={t('workspace.loading')} className={styles.skeleton}>
        <DelayedSkeleton>
          <Skeleton shape="block" inlineSize="100%" blockSize="var(--size-control-lg)" />
        </DelayedSkeleton>
      </output>
    )
  return <>{children}</>
}
