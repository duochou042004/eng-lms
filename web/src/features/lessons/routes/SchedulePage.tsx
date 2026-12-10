import { CalendarPlus, SearchX } from 'lucide-react'
import { useEffect, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation, useSearchParams } from 'react-router'
import { usePageTitle } from '../../../lib/i18n/pageTitle'
import { addDays, addMonths, formatDayHeading, formatMonth, todayIn } from '../../../lib/time/zoned'
import {
  Button,
  ButtonLink,
  DelayedSkeleton,
  EmptyState,
  InlineAlert,
  PageHeader,
  ProgressLine,
  SegmentedControl,
  Skeleton,
  Stack,
  useDelayed,
} from '../../../ui'
import { ComboBox } from '../../../ui/ComboBox'
import { useLessonRange, useStudentOptions } from '../api/lessons'
import { useAccountZone } from '../api/session'
import styles from '../components/Lessons.module.css'
import { MonthOverview, WeekAgenda } from '../components/ScheduleViews'
import { countByDay, useZoneNote } from '../model/display'
import '../i18n'
import { parseScheduleView, toScheduleParams, visibleRange, type ScheduleView } from '../model/scheduleParams'

const FILTER_ID = 'schedule-student'
const ALL = 'all'
const focusHeading = () => document.querySelector<HTMLElement>('main h1')?.focus()

/**
 * `/tutor/schedule` (FR-LES-04, design §9): the week as a day-grouped agenda or the month as counts per day, in the
 * account's zone. The view, the day and the student filter live in the URL (IA §5), so Back, Forward and a shared link
 * restore them.
 */
export function SchedulePage() {
  const { t, i18n } = useTranslation('lessons')
  usePageTitle(t('schedule.title'))
  const zone = useAccountZone()
  const zoneNote = useZoneNote(zone)
  const location = useLocation()
  const [params, setParams] = useSearchParams()
  const view = parseScheduleView(params)
  const today = todayIn(zone)
  const day = view.date ?? today
  const range = visibleRange(view.view, day, zone)
  const lessons = useLessonRange(range.from, range.to, view.student)
  const students = useStudentOptions(view.student)
  const refetching = useDelayed(lessons.isFetching && !lessons.isPending)
  const show = (patch: Partial<ScheduleView>) => setParams(toScheduleParams({ ...view, ...patch }))
  const week = view.view === 'week'

  const options = useMemo(
    () => [
      { id: ALL, label: t('schedule.allStudents') },
      ...(students.data ?? []).map((s) => ({ id: s.id, label: s.fullName })),
    ],
    [students.data, t],
  )
  const studentName = students.data?.find((s) => s.id === view.student)?.fullName ?? t('schedule.thisStudent')
  const clearFilter = () => {
    show({ student: null })
    document.getElementById(FILTER_ID)?.focus()
  }
  const newLesson = `/tutor/lessons/new${view.student ? `?student=${view.student}` : ''}`

  const periodLabel = week
    ? t('schedule.weekRange', {
        from: formatDayHeading(range.days[0]!, i18n.language),
        to: formatDayHeading(range.days[6]!, i18n.language),
      })
    : formatMonth(range.first, i18n.language)
  const counts = countByDay(lessons.data ?? [], zone)
  const empty = lessons.data !== undefined && (week ? lessons.data.length === 0 : counts.size === 0)
  const focusDay = (location.state as { focusDay?: unknown } | null)?.focusDay
  // A month day that opens an empty week: its link is gone, so focus goes to the page heading (never to the body).
  const lostDay = typeof focusDay === 'string' && empty
  useEffect(() => {
    if (lostDay) focusHeading()
  }, [lostDay])

  return (
    <Stack gap={5}>
      <PageHeader
        title={t('schedule.title')}
        description={zoneNote}
        actions={
          <ButtonLink to={newLesson}>
            <CalendarPlus aria-hidden="true" className={styles.buttonIcon} />
            {t('schedule.add')}
          </ButtonLink>
        }
      />
      {refetching ? <ProgressLine /> : null}
      <div className={styles.controls}>
        <SegmentedControl
          label={t('schedule.viewLabel')}
          options={[
            { id: 'week', label: t('schedule.week') },
            { id: 'month', label: t('schedule.month') },
          ]}
          selected={view.view}
          onChange={(next) => show({ view: next })}
        />
        <div className={styles.filter}>
          <ComboBox
            id={FILTER_ID}
            label={t('schedule.studentFilter')}
            options={options}
            value={view.student ?? ALL}
            onChange={(id) => show({ student: id === ALL ? null : id })}
            emptyMessage={t('schedule.noStudentMatch')}
            buttonLabel={t('schedule.showStudents')}
            listLabel={t('schedule.studentList')}
          />
        </div>
      </div>
      <nav aria-label={t('schedule.periodLabel')} className={styles.period}>
        <Button variant="secondary" onPress={() => show({ date: week ? addDays(day, -7) : addMonths(day, -1) })}>
          {t(week ? 'schedule.previousWeek' : 'schedule.previousMonth')}
        </Button>
        <Button variant="secondary" onPress={() => show({ date: today })}>
          {t(week ? 'schedule.thisWeek' : 'schedule.thisMonth')}
        </Button>
        <Button variant="secondary" onPress={() => show({ date: week ? addDays(day, 7) : addMonths(day, 1) })}>
          {t(week ? 'schedule.nextWeek' : 'schedule.nextMonth')}
        </Button>
        <p aria-live="polite" className={styles.periodLabel}>
          {periodLabel}
        </p>
      </nav>
      {lessons.isError ? (
        <InlineAlert
          tone="danger"
          title={t('schedule.errorTitle')}
          action={
            <Button
              variant="secondary"
              onPress={() => {
                focusHeading()
                void lessons.refetch()
              }}
            >
              {t('schedule.retry')}
            </Button>
          }
        >
          {t('schedule.errorDescription')}
        </InlineAlert>
      ) : lessons.isPending ? (
        <output aria-busy="true" aria-label={t('schedule.loading')} className={styles.skeleton}>
          <DelayedSkeleton>
            {Array.from({ length: 5 }, (_, i) => (
              <Skeleton key={i} shape="block" inlineSize="100%" blockSize="var(--size-control-lg)" />
            ))}
          </DelayedSkeleton>
        </output>
      ) : empty ? (
        view.student ? (
          <EmptyState
            icon={<SearchX />}
            title={t(week ? 'schedule.filteredWeekTitle' : 'schedule.filteredMonthTitle', { name: studentName })}
            description={t('schedule.filteredDescription')}
            action={
              <Button variant="secondary" onPress={clearFilter}>
                {t('schedule.clearFilter')}
              </Button>
            }
          />
        ) : (
          <EmptyState
            icon={<CalendarPlus />}
            title={t(week ? 'schedule.emptyWeekTitle' : 'schedule.emptyMonthTitle')}
            description={t('schedule.emptyDescription')}
            action={<ButtonLink to={newLesson}>{t('schedule.add')}</ButtonLink>}
          />
        )
      ) : week ? (
        <div aria-busy={lessons.isFetching || undefined}>
          <WeekAgenda
            days={range.days}
            lessons={lessons.data}
            zone={zone}
            today={today}
            focusDay={typeof focusDay === 'string' ? focusDay : null}
          />
        </div>
      ) : (
        <div aria-busy={lessons.isFetching || undefined}>
          <MonthOverview
            days={range.days}
            counts={counts}
            today={today}
            weekSearch={(d) => `?${toScheduleParams({ view: 'week', date: d, student: view.student }).toString()}`}
          />
        </div>
      )}
    </Stack>
  )
}
