import { useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { useParams } from 'react-router'
import { ApiError } from '../../../lib/api'
import { usePageTitle } from '../../../lib/i18n/pageTitle'
import {
  Button,
  ButtonLink,
  DelayedSkeleton,
  DescriptionList,
  InlineAlert,
  PageHeader,
  Skeleton,
  Stack,
  type DescriptionItem,
} from '../../../ui'
import { useMyLesson, type MyLesson } from '../api/studentLessons'
import { cachedAccountZone } from '../api/session'
import styles from '../components/Lessons.module.css'
import { LessonStatusBadge, ModeIcon } from '../components/ScheduleViews'
import { JoinLink } from '../components/WorkspaceLessons'
import {
  joinOpen,
  useFocusWhenLoaded,
  useLessonName,
  useLessonWhen,
  useMinuteClock,
  useZoneNote,
} from '../model/display'
import { UUID } from '../model/scheduleParams'
import '../i18n'

function PageTitle({ title }: { title: string }) {
  usePageTitle(title)
  return null
}

/**
 * `/student/lessons/:lessonId` (FR-LES-07, T-M3.7): the date, time, format, status, Join inside its window (15 minutes
 * before the start to the end, re-evaluated each minute) and the summary of a completed lesson. Another student's,
 * a rescheduled, an unknown or a malformed id shows the not-found view (never whether it exists).
 */
export function StudentLessonPage() {
  const { t } = useTranslation('lessons')
  const { lessonId = '' } = useParams()
  const valid = UUID.test(lessonId)
  const lesson = useMyLesson(lessonId, valid)
  const notFound = !valid || (lesson.error instanceof ApiError && lesson.error.status === 404)
  useFocusWhenLoaded(notFound || lesson.data !== undefined || lesson.isError)
  if (notFound)
    return (
      <div className={styles.column}>
        <PageTitle title={t('detail.notFoundTitle')} />
        <PageHeader title={t('detail.notFoundTitle')} description={t('detail.notFoundDescription')} />
        <div>
          <ButtonLink variant="secondary" to="/student/lessons">
            {t('student.back')}
          </ButtonLink>
        </div>
      </div>
    )
  if (lesson.data) return <MyLessonDetail lesson={lesson.data} />
  if (lesson.isError)
    return (
      <div className={styles.column}>
        <PageTitle title={t('detail.errorTitle')} />
        <PageHeader title={t('detail.errorTitle')} />
        <InlineAlert
          tone="danger"
          title={t('detail.errorTitle')}
          action={
            <Button variant="secondary" onPress={() => void lesson.refetch()}>
              {t('workspace.retry')}
            </Button>
          }
        >
          {t('workspace.errorDescription')}
        </InlineAlert>
      </div>
    )
  return (
    <div className={styles.column}>
      <output aria-busy="true" aria-label={t('detail.loading')} className={styles.skeleton}>
        <PageTitle title={t('detail.loading')} />
        <DelayedSkeleton>
          <Skeleton shape="block" inlineSize="60%" blockSize="var(--size-control-md)" />
          {Array.from({ length: 3 }, (_, i) => (
            <Skeleton key={i} shape="block" inlineSize="100%" blockSize="var(--size-control-lg)" />
          ))}
        </DelayedSkeleton>
      </output>
    </div>
  )
}

function MyLessonDetail({ lesson }: { lesson: MyLesson }) {
  const { t } = useTranslation('lessons')
  const zone = cachedAccountZone(useQueryClient())
  const zoneNote = useZoneNote(zone)
  const now = useMinuteClock()
  const name = useLessonName()(lesson, zone)
  const { day } = useLessonWhen()(lesson, zone)
  const heading = lesson.title || t('workspace.lessonsLabel', { when: day })
  usePageTitle(heading)
  // Join opens later: say when, so its absence is not a puzzle (an online, scheduled lesson with a link).
  const joinLater =
    lesson.mode === 'ONLINE' &&
    lesson.status === 'SCHEDULED' &&
    lesson.meetingUrl !== null &&
    now < new Date(lesson.startsAt).getTime() &&
    !joinOpen(lesson, now)
  const items: DescriptionItem[] = [
    { id: 'time', term: t('detail.time'), description: name },
    {
      id: 'mode',
      term: t('detail.mode'),
      description: (
        <Stack gap={1}>
          <span className={styles.statusLine}>
            <ModeIcon mode={lesson.mode} />
            <span aria-hidden="true">{t(`mode.${lesson.mode}`)}</span>
          </span>
          {joinLater ? <span className={styles.muted}>{t('student.joinLater')}</span> : null}
        </Stack>
      ),
    },
    ...(lesson.mode === 'OFFLINE'
      ? [
          {
            id: 'location',
            term: t('detail.location'),
            description: lesson.location ? <bdi className={styles.text}>{lesson.location}</bdi> : null,
          },
        ]
      : []),
    ...(lesson.status === 'COMPLETED' && lesson.summaryForStudent
      ? [
          {
            id: 'summary',
            term: t('student.summary'),
            description: <bdi className={styles.text}>{lesson.summaryForStudent}</bdi>,
          },
        ]
      : []),
  ]
  return (
    <div className={styles.column}>
      <PageHeader
        title={heading}
        meta={
          <Stack gap={2}>
            <span>
              <LessonStatusBadge status={lesson.status} />
            </span>
            {zoneNote ? <span>{zoneNote}</span> : null}
          </Stack>
        }
        actions={<JoinLink lesson={lesson} now={now} name={t('workspace.joinName', { when: name })} />}
      />
      <DescriptionList emptyLabel={t('detail.notAdded')} items={items} />
    </div>
  )
}
