import { useQueryClient } from '@tanstack/react-query'
import { CalendarCheck, CalendarPlus, UserPlus } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { usePageTitle } from '../../../lib/i18n/pageTitle'
import { formatDayHeading, todayIn } from '../../../lib/time/zoned'
import { Button, ButtonLink, DelayedSkeleton, EmptyState, InlineAlert, PageHeader, Skeleton, Stack } from '../../../ui'
import { useToday, type TodayLesson } from '../api/lessons'
import { cachedAccountZone } from '../api/session'
import styles from '../components/Lessons.module.css'
import { LessonStatusBadge, ModeIcon } from '../components/ScheduleViews'
import { byDay, joinOpen, useMinuteClock, useTimeRange, useZoneNote } from '../model/display'
import '../i18n'

const focusHeading = () => document.querySelector<HTMLElement>('main h1')?.focus()

/** One lesson: the agenda row's cells, then Join (inside its window) and Open, both links (UI rules). */
function TodayRow({ lesson, zone, now }: { lesson: TodayLesson; zone: string; now: number }) {
  const { t } = useTranslation('lessons')
  const timeRange = useTimeRange()
  const time = timeRange(lesson.startsAt, lesson.durationMinutes, zone)
  // A focused Join stays until it loses focus, so its window ending never drops focus to the page (UI rules; QA UX-2).
  const [joinFocused, setJoinFocused] = useState(false)
  return (
    <div className={styles.todayRow}>
      <span className={styles.time}>{time}</span>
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
      <span className={styles.rowActions}>
        {joinOpen(lesson, now) || joinFocused ? (
          <span className={styles.contents} onFocus={() => setJoinFocused(true)} onBlur={() => setJoinFocused(false)}>
            <ButtonLink to={lesson.meetingUrl!} target="_blank" rel="noopener noreferrer">
              {t('today.join')}
              <span className={styles.visuallyHidden}> {t('today.joinName', { name: lesson.studentName })}</span>
            </ButtonLink>
          </span>
        ) : null}
        <ButtonLink variant="secondary" to={`/tutor/lessons/${lesson.id}`}>
          {t('today.open')}
          <span className={styles.visuallyHidden}> {t('today.openName', { time, name: lesson.studentName })}</span>
        </ButtonLink>
      </span>
    </div>
  )
}

function Rows({ lessons, zone, now }: { lessons: readonly TodayLesson[]; zone: string; now: number }) {
  return (
    <ul className={`${styles.rows} ${styles.todayRows}`}>
      {lessons.map((lesson) => (
        <li key={lesson.id}>
          <TodayRow lesson={lesson} zone={zone} now={now} />
        </li>
      ))}
    </ul>
  )
}

/**
 * `/tutor/today` (FR-DASH-01 M3 part, design §8): the date in the account's zone, the summary line, today's lessons and
 * the next 7 days, with Add student and Schedule lesson. M5/M7 sections are not rendered (no dead sections).
 */
export function TodayPage() {
  const { t, i18n } = useTranslation('lessons')
  usePageTitle(t('today.title'))
  const today = useToday()
  const queryClient = useQueryClient()
  // The answer's zone is the one its day was cut in (the session's until it arrives).
  const zone = today.data?.timeZone ?? cachedAccountZone(queryClient)
  const zoneNote = useZoneNote(zone)
  const now = useMinuteClock()
  const date = today.data?.date ?? todayIn(zone)
  // Past midnight in the account's zone the answer is yesterday's: read the new day once (the clock ticks each minute).
  const { refetch } = today
  const dayChanged = today.data !== undefined && todayIn(zone, new Date(now)) !== today.data.date
  useEffect(() => {
    if (dayChanged) void refetch()
  }, [dayChanged, refetch])
  // The UI rules' greeting "Hôm nay, Thứ Hai 15/12": the day heading without its comma.
  const heading = t('today.heading', { date: formatDayHeading(date, i18n.language).replace(', ', ' ') })
  const summary = today.data
    ? t('today.summary', {
        students: t('today.students', { count: today.data.summary.activeStudents }),
        lessons: t('today.lessons', { count: today.data.summary.lessonsToday }),
      })
    : undefined
  const upcoming = byDay(today.data?.upcoming ?? [], zone)

  return (
    <Stack gap={6}>
      <PageHeader
        title={heading}
        description={summary}
        meta={zoneNote}
        actions={
          <>
            <ButtonLink variant="secondary" to="/tutor/students/new">
              <UserPlus aria-hidden="true" className={styles.buttonIcon} />
              {t('today.addStudent')}
            </ButtonLink>
            <ButtonLink to="/tutor/lessons/new">
              <CalendarPlus aria-hidden="true" className={styles.buttonIcon} />
              {t('today.schedule')}
            </ButtonLink>
          </>
        }
      />
      {today.isError ? (
        <InlineAlert
          tone="danger"
          title={t('today.errorTitle')}
          action={
            <Button
              variant="secondary"
              onPress={() => {
                focusHeading()
                void today.refetch()
              }}
            >
              {t('today.retry')}
            </Button>
          }
        >
          {t('today.errorDescription')}
        </InlineAlert>
      ) : today.isPending ? (
        <output aria-busy="true" aria-label={t('today.loading')} className={styles.skeleton}>
          <DelayedSkeleton>
            {Array.from({ length: 4 }, (_, i) => (
              <Skeleton key={i} shape="block" inlineSize="100%" blockSize="var(--size-control-lg)" />
            ))}
          </DelayedSkeleton>
        </output>
      ) : (
        <>
          <section aria-labelledby="today-lessons" className={styles.section}>
            <h2 id="today-lessons" className={styles.sectionTitle}>
              {t('today.todayHeading')}
            </h2>
            {today.data.todayLessons.length > 0 ? (
              <Rows lessons={today.data.todayLessons} zone={zone} now={now} />
            ) : (
              <EmptyState
                icon={<CalendarCheck />}
                headingLevel={3}
                title={t('today.emptyTitle')}
                description={t('today.emptyDescription')}
              />
            )}
          </section>
          <section aria-labelledby="today-upcoming" className={styles.section}>
            <h2 id="today-upcoming" className={styles.sectionTitle}>
              {t('today.upcomingHeading')}
            </h2>
            {upcoming.size > 0 ? (
              [...upcoming].map(([day, lessons]) => (
                <section key={day} aria-labelledby={`upcoming-${day}`} className={styles.day}>
                  <h3 id={`upcoming-${day}`} className={styles.dayHeading}>
                    {formatDayHeading(day, i18n.language)}
                  </h3>
                  <Rows lessons={lessons} zone={zone} now={now} />
                </section>
              ))
            ) : (
              <p className={styles.muted}>{t('today.upcomingEmpty')}</p>
            )}
          </section>
        </>
      )}
    </Stack>
  )
}
