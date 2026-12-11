import { useEffect, useRef, useState, type ComponentType } from 'react'
import { flushSync } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, useParams } from 'react-router'
import { ApiError, type LessonOverlap } from '../../../lib/api'
import { usePageTitle } from '../../../lib/i18n/pageTitle'
import { hasClientNavigated } from '../../../lib/navigation'
import { formatDayHeading, formatZonedDateTime, instantToZonedParts } from '../../../lib/time/zoned'
import {
  Button,
  ButtonLink,
  ConfirmDialog,
  DelayedSkeleton,
  DescriptionList,
  InlineAlert,
  PageHeader,
  Sheet,
  Skeleton,
  Stack,
  TextArea,
  toast,
  useMinWidth,
  type DescriptionItem,
} from '../../../ui'
import {
  useDeleteLesson,
  useLesson,
  useReschedule,
  useTransition,
  useUpdateLesson,
  type LessonView,
  type Transition,
} from '../api/lessons'
import { useAccountZone } from '../api/session'
import { LessonForm } from '../components/LessonForm'
import styles from '../components/Lessons.module.css'
import { OverlapWarning } from '../components/OverlapWarning'
import { LessonStatusBadge, ModeIcon } from '../components/ScheduleViews'
import { useTimeRange, useZoneNote } from '../model/display'
import '../i18n'
import { lessonActions } from '../model/actions'
import { LIMITS, toFormValues, toPatchRequest, toRescheduleRequest } from '../model/lessonForm'
import { UUID } from '../model/scheduleParams'

const focusHeading = () => document.querySelector<HTMLElement>('main h1')?.focus()
const EDIT_BUTTON_ID = 'lesson-edit'

/** The notes section the router composes into the page (T-M3.5: the notes feature's `LessonNotes`). */
export interface LessonNotesSlotProps {
  lessonId: string
  notes: LessonView['notes']
  onReload: () => Promise<unknown>
  onEditingChange: (editing: boolean) => void
  /** A rescheduled lesson is a closed record (it offers no action): its notes show without Add, Edit, Pin, Delete. */
  readOnly: boolean
}

/**
 * `/tutor/lessons/:lessonId` (FR-LES-05, FR-LES-03; design §4, §9): the lesson in the account's zone, edit in place and
 * the legal transitions, and the lesson's private notes (`Notes`, T-M3.5). A malformed or unknown id shows the
 * not-found view (never whether it exists).
 */
export function LessonDetailPage({ Notes }: { Notes?: ComponentType<LessonNotesSlotProps> }) {
  const { t } = useTranslation('lessons')
  const { lessonId = '' } = useParams()
  const valid = UUID.test(lessonId)
  const lesson = useLesson(lessonId, valid)
  const notFound = !valid || (lesson.error instanceof ApiError && lesson.error.status === 404)
  useFocusWhenLoaded(notFound || lesson.data !== undefined || lesson.isError)
  if (notFound) return <LessonNotFound />
  if (lesson.data)
    return <LessonDetail key={lesson.data.id} lesson={lesson.data} refetch={lesson.refetch} Notes={Notes} />
  if (lesson.isError)
    return (
      <Stack gap={5}>
        <PageTitle title={t('detail.errorTitle')} />
        <PageHeader title={t('detail.errorTitle')} />
        <InlineAlert
          tone="danger"
          title={t('detail.errorTitle')}
          action={
            <Button variant="secondary" onPress={() => void lesson.refetch()}>
              {t('schedule.retry')}
            </Button>
          }
        >
          {t('schedule.errorDescription')}
        </InlineAlert>
      </Stack>
    )
  return (
    <output aria-busy="true" aria-label={t('detail.loading')} className={styles.skeleton}>
      <PageTitle title={t('detail.loading')} />
      <DelayedSkeleton>
        <Skeleton shape="block" inlineSize="60%" blockSize="var(--size-control-md)" />
        {Array.from({ length: 5 }, (_, i) => (
          <Skeleton key={i} shape="block" inlineSize="100%" blockSize="var(--size-control-lg)" />
        ))}
      </DelayedSkeleton>
    </output>
  )
}

function PageTitle({ title }: { title: string }) {
  usePageTitle(title)
  return null
}

function LessonNotFound() {
  const { t } = useTranslation('lessons')
  return (
    <Stack gap={5}>
      <PageTitle title={t('detail.notFoundTitle')} />
      <PageHeader title={t('detail.notFoundTitle')} description={t('detail.notFoundDescription')} />
      <div>
        <ButtonLink variant="secondary" to="/tutor/schedule">
          {t('detail.back')}
        </ButtonLink>
      </div>
    </Stack>
  )
}

type Panel = 'view' | 'edit' | 'reschedule'

interface LessonDetailProps {
  lesson: LessonView
  refetch: () => Promise<unknown>
  Notes?: ComponentType<LessonNotesSlotProps>
}

function LessonDetail({ lesson, refetch, Notes }: LessonDetailProps) {
  const { t, i18n } = useTranslation('lessons')
  const zone = useAccountZone()
  const zoneNote = useZoneNote(zone)
  const timeRange = useTimeRange()
  const navigate = useNavigate()
  const wide = useMinWidth('md')
  const heading = lesson.title || t('detail.heading', { name: lesson.studentName })
  usePageTitle(heading)
  const actions = lessonActions(lesson, new Date())
  const transition = useTransition(lesson.id)
  const update = useUpdateLesson(lesson.id)
  const reschedule = useReschedule(lesson.id)
  const remove = useDeleteLesson(lesson.id)
  const [panel, setPanel] = useState<Panel>('view')
  // The edit panel replaces the row that held the Edit button: focus its heading, or it falls to the body (QA-2).
  useEffect(() => {
    if (panel === 'edit') document.getElementById('lesson-edit-title')?.focus()
  }, [panel])
  const [confirm, setConfirm] = useState<'cancel' | 'delete' | null>(null)
  const [reason, setReason] = useState('')
  const [dialogError, setDialogError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [reopenOverlaps, setReopenOverlaps] = useState<readonly LessonOverlap[] | null>(null)
  const [conflict, setConflict] = useState<'form' | 'action' | null>(null)
  // A note editor open below: the lesson's own forms wait (one form at a time, a single unsaved-changes guard).
  const [noteEditing, setNoteEditing] = useState(false)
  const busy = transition.isPending || remove.isPending
  const pendingAction = transition.isPending ? transition.variables?.action : null

  const { date } = instantToZonedParts(lesson.startsAt, zone)
  // One date format per locale on the page (T-M3.5 AC9): every date goes through the day-heading format.
  const when = formatZonedDateTime(lesson.startsAt, zone, i18n.language, false)

  /** A refused or failed command (design §4): stale → reload-or-keep; gone or illegal now → refetch and say why. */
  const fail = (error: unknown) => {
    if (error instanceof ApiError && error.status === 409 && error.code === 'STALE_VERSION') setConflict('action')
    else if (error instanceof ApiError && (error.status === 404 || error.code === 'INVALID_STATE_TRANSITION')) {
      setNotice(t('action.invalidState'))
      void refetch()
    } else if (error instanceof ApiError && error.code === 'IN_USE') {
      setNotice(t('action.inUse'))
      void refetch()
    } else setActionError(t('action.failed'))
  }
  const closeDialogThen = (after: () => void) => {
    flushSync(() => {
      setConfirm(null)
      setDialogError(null)
    })
    after()
  }

  const run = async (command: Transition) => {
    setNotice(null)
    setActionError(null)
    try {
      await transition.mutateAsync(command)
      flushSync(() => setReopenOverlaps(null))
      toast.success(t(`toast.${command.action}`))
      // After a transition the focus stays on the page heading (UI rules); the pressed button may be gone.
      if (confirm) closeDialogThen(focusHeading)
      else focusHeading()
    } catch (error) {
      if (error instanceof ApiError && error.code === 'LESSON_OVERLAP') setReopenOverlaps(error.overlaps)
      else if (confirm && (!(error instanceof ApiError) || error.status === 0 || error.status >= 500))
        setDialogError(t('action.failed'))
      else if (confirm) closeDialogThen(() => fail(error))
      else fail(error)
    }
  }

  const deleteLesson = async () => {
    setNotice(null)
    setActionError(null)
    try {
      await remove.mutateAsync(lesson.version)
      toast.success(t('toast.deleted'))
      flushSync(() => setConfirm(null))
      // To the lesson's week; route focus moves to the Schedule's h1.
      void navigate(`/tutor/schedule?date=${date}`)
    } catch (error) {
      if (!(error instanceof ApiError) || error.status === 0 || error.status >= 500) setDialogError(t('action.failed'))
      else if (error.status === 404) {
        flushSync(() => setConfirm(null))
        void navigate(`/tutor/schedule?date=${date}`)
      } else closeDialogThen(() => fail(error))
    }
  }

  const closePanel = (focusId?: string) => {
    flushSync(() => setPanel('view'))
    if (focusId) document.getElementById(focusId)?.focus()
    else focusHeading()
  }

  const formGone = (error: ApiError) => {
    flushSync(() => setPanel('view'))
    fail(error)
    focusHeading()
  }

  const items: DescriptionItem[] = [
    {
      id: 'student',
      term: t('detail.student'),
      description: (
        <Link to={`/tutor/students/${lesson.studentId}`} className={styles.link}>
          <bdi>{lesson.studentName}</bdi>
        </Link>
      ),
    },
    {
      id: 'time',
      term: t('detail.time'),
      description: t('detail.timeValue', {
        time: timeRange(lesson.startsAt, lesson.durationMinutes, zone),
        day: formatDayHeading(date, i18n.language, true),
      }),
    },
    {
      id: 'duration',
      term: t('detail.duration'),
      description: t('detail.durationValue', { count: lesson.durationMinutes }),
    },
    {
      id: 'mode',
      term: t('detail.mode'),
      description: (
        <span className={styles.statusLine}>
          <ModeIcon mode={lesson.mode} />
          <span aria-hidden="true">{t(`mode.${lesson.mode}`)}</span>
        </span>
      ),
    },
    lesson.mode === 'ONLINE'
      ? {
          id: 'meetingUrl',
          term: t('detail.meetingUrl'),
          description: lesson.meetingUrl ? (
            <span className={styles.joinRow}>
              <bdi className={styles.link}>{lesson.meetingUrl}</bdi>
              {lesson.status === 'SCHEDULED' ? (
                <ButtonLink variant="secondary" to={lesson.meetingUrl} target="_blank" rel="noopener noreferrer">
                  {t('detail.join')}
                  <span className={styles.visuallyHidden}> {t('detail.newTab')}</span>
                </ButtonLink>
              ) : null}
            </span>
          ) : null,
        }
      : {
          id: 'location',
          term: t('detail.location'),
          description: lesson.location ? <bdi className={styles.text}>{lesson.location}</bdi> : null,
        },
    {
      id: 'title',
      term: t('detail.title'),
      description: lesson.title ? <bdi className={styles.text}>{lesson.title}</bdi> : null,
    },
    {
      id: 'summary',
      term: t('detail.summaryForStudent'),
      description: lesson.summaryForStudent ? <bdi className={styles.text}>{lesson.summaryForStudent}</bdi> : null,
    },
    {
      id: 'attendance',
      term: t('detail.attendanceNote'),
      description: lesson.attendanceNote ? <bdi className={styles.text}>{lesson.attendanceNote}</bdi> : null,
    },
    ...(lesson.status === 'CANCELLED'
      ? [
          {
            id: 'cancelReason',
            term: t('detail.cancelReason'),
            description: lesson.cancelReason ? <bdi className={styles.text}>{lesson.cancelReason}</bdi> : null,
          },
        ]
      : []),
    ...(lesson.rescheduledToId
      ? [
          {
            id: 'to',
            term: t('detail.rescheduledTo'),
            description: <Link to={`/tutor/lessons/${lesson.rescheduledToId}`}>{t('detail.openNew')}</Link>,
          },
        ]
      : []),
    ...(lesson.rescheduledFromId
      ? [
          {
            id: 'from',
            term: t('detail.rescheduledFrom'),
            description: <Link to={`/tutor/lessons/${lesson.rescheduledFromId}`}>{t('detail.openEarlier')}</Link>,
          },
        ]
      : []),
  ]

  const rescheduleForm = (
    <LessonForm
      kind="reschedule"
      initial={toFormValues(lesson, zone)}
      zone={zone}
      label={t('form.rescheduleLabel')}
      submitLabel={t('form.reschedule')}
      anywayLabel={t('overlap.anyway')}
      headingLevel={3}
      onSubmit={(values, allowOverlap) =>
        reschedule.mutateAsync(toRescheduleRequest(values, zone, lesson.version, allowOverlap))
      }
      onSaved={(next) => {
        toast.success(t('toast.rescheduled'))
        flushSync(() => setPanel('view'))
        void navigate(`/tutor/lessons/${(next as LessonView).id}`)
      }}
      cancel={{ label: t('form.cancelReschedule'), onCancel: () => closePanel('lesson-reschedule') }}
      onStale={() => setConflict('form')}
      onGone={formGone}
    />
  )

  return (
    <Stack gap={5}>
      <PageHeader
        title={heading}
        description={zoneNote}
        meta={
          <span className={styles.statusLine}>
            <LessonStatusBadge status={lesson.status} />
            <span className={styles.muted}>{when}</span>
          </span>
        }
      />
      {notice ? <InlineAlert tone="warning" title={notice} /> : null}
      {actionError ? <InlineAlert tone="danger" title={actionError} /> : null}
      {panel === 'edit' ? (
        <section aria-labelledby="lesson-edit-title" className={styles.section}>
          <h2 id="lesson-edit-title" tabIndex={-1} className={styles.sectionTitle}>
            {t('form.editLabel')}
          </h2>
          <LessonForm
            kind={actions.editSchedule ? 'editSchedule' : 'editRecord'}
            initial={toFormValues(lesson, zone)}
            zone={zone}
            label={t('form.editLabel')}
            submitLabel={t('form.save')}
            anywayLabel={t('overlap.saveAnyway')}
            headingLevel={3}
            onSubmit={async (values, allowOverlap) => {
              const body = toPatchRequest(
                toFormValues(lesson, zone),
                values,
                actions.editSchedule ? 'editSchedule' : 'editRecord',
                zone,
                lesson.version,
                allowOverlap,
              )
              return body ? update.mutateAsync(body) : null
            }}
            onSaved={(saved) => {
              if (saved) toast.success(t('toast.saved'))
              closePanel(EDIT_BUTTON_ID)
            }}
            cancel={{ label: t('form.cancelEdit'), onCancel: () => closePanel(EDIT_BUTTON_ID) }}
            onStale={() => setConflict('form')}
            onGone={formGone}
          />
        </section>
      ) : (
        <>
          {reopenOverlaps ? (
            <OverlapWarning
              overlaps={reopenOverlaps}
              zone={zone}
              anywayLabel={t('overlap.reopenAnyway')}
              isPending={transition.isPending}
              onAnyway={() => void run({ action: 'reopen', version: lesson.version, allowOverlap: true })}
              otherLabel={t('overlap.keep')}
              onOther={() => {
                flushSync(() => setReopenOverlaps(null))
                document.getElementById('lesson-reopen')?.focus()
              }}
            />
          ) : null}
          <div className={styles.actions}>
            {actions.complete ? (
              <Button
                isPending={pendingAction === 'complete'}
                isDisabled={busy && pendingAction !== 'complete'}
                onPress={() => void run({ action: 'complete', version: lesson.version })}
              >
                {pendingAction === 'complete' ? t('detail.pending') : t('detail.complete')}
              </Button>
            ) : null}
            {actions.reopen ? (
              <Button
                id="lesson-reopen"
                isPending={pendingAction === 'reopen'}
                isDisabled={busy && pendingAction !== 'reopen'}
                onPress={() => void run({ action: 'reopen', version: lesson.version })}
              >
                {pendingAction === 'reopen' ? t('detail.pending') : t('detail.reopen')}
              </Button>
            ) : null}
            {actions.absent ? (
              <Button
                variant="secondary"
                isPending={pendingAction === 'absent'}
                isDisabled={busy && pendingAction !== 'absent'}
                onPress={() => void run({ action: 'absent', version: lesson.version })}
              >
                {pendingAction === 'absent' ? t('detail.pending') : t('detail.absent')}
              </Button>
            ) : null}
            {actions.reschedule ? (
              <Button
                id="lesson-reschedule"
                variant="secondary"
                isDisabled={busy || noteEditing}
                onPress={() => setPanel('reschedule')}
                aria-expanded={panel === 'reschedule'}
              >
                {t('detail.reschedule')}
              </Button>
            ) : null}
            {actions.edit ? (
              <Button
                id={EDIT_BUTTON_ID}
                variant="secondary"
                isDisabled={busy || noteEditing}
                onPress={() => setPanel('edit')}
              >
                {t('detail.edit')}
              </Button>
            ) : null}
            {actions.cancel ? (
              <Button
                variant="secondary"
                isDisabled={busy}
                onPress={() => {
                  setReason('')
                  setConfirm('cancel')
                }}
              >
                {t('detail.cancel')}
              </Button>
            ) : null}
          </div>
          {actions.reopen && lesson.reopenableUntil ? (
            <p className={styles.muted}>
              {t('detail.reopenUntil', { time: formatZonedDateTime(lesson.reopenableUntil, zone, i18n.language) })}
            </p>
          ) : null}
          {panel === 'reschedule' && wide ? (
            <section aria-labelledby="lesson-reschedule-title" className={styles.section}>
              <h2 id="lesson-reschedule-title" className={styles.sectionTitle}>
                {t('detail.rescheduleTitle')}
              </h2>
              {rescheduleForm}
            </section>
          ) : null}
          <DescriptionList emptyLabel={t('detail.notAdded')} items={items} />
          {Notes && panel === 'view' ? (
            <Notes
              lessonId={lesson.id}
              notes={lesson.notes}
              onReload={refetch}
              onEditingChange={setNoteEditing}
              readOnly={lesson.status === 'RESCHEDULED'}
            />
          ) : null}
          {actions.delete ? (
            <div className={styles.dangerZone}>
              <Button variant="danger" isDisabled={busy} onPress={() => setConfirm('delete')}>
                {t('detail.delete')}
              </Button>
            </div>
          ) : null}
        </>
      )}
      {/* Below 768 px the reschedule form opens as a sheet (UI rules: layering). */}
      {!wide ? (
        <Sheet
          placement="bottom"
          isOpen={panel === 'reschedule'}
          onOpenChange={(open) => (open ? undefined : setPanel('view'))}
          title={t('detail.rescheduleTitle')}
          closeLabel={t('detail.close')}
        >
          {rescheduleForm}
        </Sheet>
      ) : null}
      <ConfirmDialog
        isOpen={confirm === 'cancel'}
        title={t('cancelDialog.title', { when })}
        description={t('cancelDialog.description')}
        confirmLabel={t('cancelDialog.confirm')}
        cancelLabel={t('cancelDialog.keep')}
        isPending={pendingAction === 'cancel'}
        pendingLabel={t('cancelDialog.pending')}
        onConfirm={() =>
          void run({ action: 'cancel', version: lesson.version, cancelReason: reason.trim() || undefined })
        }
        onCancel={() => {
          setConfirm(null)
          setDialogError(null)
        }}
      >
        <TextArea
          label={t('cancelDialog.reason')}
          hint={t('cancelDialog.reasonHint')}
          maxLength={LIMITS.cancelReason}
          value={reason}
          onChange={setReason}
          isInvalid={[...reason.trim()].length > LIMITS.cancelReason}
          errorMessage={t('form.errors.TOO_LONG', { max: LIMITS.cancelReason })}
        />
        {dialogError ? <InlineAlert tone="danger" title={dialogError} /> : null}
      </ConfirmDialog>
      <ConfirmDialog
        isOpen={confirm === 'delete'}
        title={t('deleteDialog.title', { when })}
        description={t('deleteDialog.description')}
        confirmLabel={t('deleteDialog.confirm')}
        cancelLabel={t('deleteDialog.keep')}
        isPending={remove.isPending}
        pendingLabel={t('deleteDialog.pending')}
        onConfirm={() => void deleteLesson()}
        onCancel={() => {
          setConfirm(null)
          setDialogError(null)
        }}
      >
        {dialogError ? <InlineAlert tone="danger" title={dialogError} /> : null}
      </ConfirmDialog>
      <ConfirmDialog
        isOpen={conflict !== null}
        title={t('conflict.title')}
        description={t('conflict.description')}
        confirmLabel={t('conflict.reload')}
        confirmVariant="primary"
        cancelLabel={t('conflict.keep')}
        onConfirm={() => {
          const wasForm = conflict === 'form'
          flushSync(() => setConflict(null))
          void refetch().finally(() => (wasForm ? closePanel() : focusHeading()))
        }}
        onCancel={() => setConflict(null)}
      />
    </Stack>
  )
}

/**
 * Route focus moves to `main h1` right after a navigation, but this page's `h1` arrives with its data: when it arrives
 * after a client-side navigation and focus was lost to the body meanwhile, it moves there (as the student workspace).
 */
function useFocusWhenLoaded(loaded: boolean) {
  const done = useRef(false)
  useEffect(() => {
    if (!loaded || done.current) return
    done.current = true
    if (hasClientNavigated() && document.activeElement === document.body)
      document.querySelector<HTMLElement>('main h1')?.focus()
  }, [loaded])
}
