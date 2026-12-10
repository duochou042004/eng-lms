import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { Controller, useForm, useWatch, type FieldErrors } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { ApiError, type LessonOverlap } from '../../../lib/api'
import {
  Button,
  ConfirmDialog,
  ErrorSummary,
  InlineAlert,
  SegmentedControl,
  TextArea,
  TextField,
  UnsavedChangesGuard,
  type ErrorSummaryItem,
} from '../../../ui'
import { ComboBox } from '../../../ui/ComboBox'
import { useStudentHistory, useStudentOptions } from '../api/lessons'
import { lastLesson, scheduleDefaults } from '../model/defaults'
import {
  DURATION_PRESETS,
  FIELDS,
  fieldId,
  LIMITS,
  lessonSchema,
  mapLessonErrors,
  type LessonField,
  type LessonFormKind,
  type LessonFormValues,
} from '../model/lessonForm'
import styles from './Lessons.module.css'
import { useSummaryFocus } from '../model/useSummaryFocus'
import { OverlapWarning } from './OverlapWarning'

export interface LessonFormProps {
  kind: LessonFormKind
  initial: LessonFormValues
  zone: string
  /** The form's accessible name. */
  label: string
  submitLabel: string
  /** The overlap warning's resend ("Schedule anyway", "Save anyway"). */
  anywayLabel: string
  /** Sends the values; resolves with what `onSaved` receives, `null` when there was nothing to send (an unchanged edit). */
  onSubmit: (values: LessonFormValues, allowOverlap: boolean) => Promise<unknown>
  onSaved: (result: unknown) => void
  /** A Cancel button (edit, reschedule); it asks first when something changed. */
  cancel?: { label: string; onCancel: () => void }
  /** 409 `STALE_VERSION`: the caller opens its reload-or-keep dialog. */
  onStale?: () => void
  /** 404 or 409 `INVALID_STATE_TRANSITION` on an existing lesson: the caller refetches and says why. */
  onGone?: (error: ApiError) => void
  /** The level of the error summary's title (`3` inside a section). */
  headingLevel?: 2 | 3
}

const LENGTH_LIMITED = ['title', 'location', 'meetingUrl', 'note', 'summaryForStudent', 'attendanceNote'] as const
const maxOf = (field: LessonField) =>
  (LENGTH_LIMITED as readonly string[]).includes(field) ? LIMITS[field as (typeof LENGTH_LIMITED)[number]] : undefined

/**
 * A lesson form (F3 and the detail's edit and reschedule; design §9): the fields of `kind` in the account's zone, the F3
 * defaults from the chosen student's last lesson (create: fields the tutor has not touched), the overlap warning, field
 * and summary errors (validation-rules "lessons"), no double submit and the unsaved changes guard.
 */
export function LessonForm({
  kind,
  initial,
  zone,
  label,
  submitLabel,
  anywayLabel,
  onSubmit,
  onSaved,
  cancel,
  onStale,
  onGone,
  headingLevel = 2,
}: LessonFormProps) {
  const { t } = useTranslation('lessons')
  const shown = FIELDS[kind]
  const has = (field: LessonField) => shown.includes(field)
  const inFlight = useRef(false)
  const [pending, setPending] = useState(false)
  const [done, setDone] = useState(false)
  const [overlaps, setOverlaps] = useState<readonly LessonOverlap[] | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  const [unknownErrors, setUnknownErrors] = useState<string[]>([])
  const [summaryShown, setSummaryShown] = useState(false)
  const [askDiscard, setAskDiscard] = useState(false)
  const summaryRef = useRef<HTMLDivElement>(null)
  const {
    control,
    handleSubmit,
    setError,
    setValue,
    getFieldState,
    formState: { errors, isDirty },
  } = useForm<LessonFormValues>({
    resolver: zodResolver(lessonSchema(kind)),
    defaultValues: initial,
    mode: 'onSubmit',
    reValidateMode: 'onChange',
  })
  const mode = useWatch({ control, name: 'mode' })
  const studentId = useWatch({ control, name: 'studentId' })

  // F3 defaults (design §9): once per chosen student, into the fields the tutor has not changed.
  const history = useStudentHistory(kind === 'create' && studentId ? studentId : null)
  const appliedFor = useRef<string | null>(null)
  useEffect(() => {
    if (kind !== 'create' || !studentId || !history.data || appliedFor.current === studentId) return
    appliedFor.current = studentId
    const now = new Date()
    const defaults = scheduleDefaults(lastLesson(history.data, now), zone, now)
    for (const [field, value] of Object.entries(defaults) as Array<[keyof typeof defaults, string]>)
      if (!getFieldState(field).isDirty) setValue(field, value)
  }, [kind, studentId, history.data, zone, getFieldState, setValue])

  const summaryItems: ErrorSummaryItem[] = summaryShown
    ? [
        ...shown.flatMap((field) => {
          const message = (errors as FieldErrors<LessonFormValues>)[field]?.message
          return message ? [{ fieldId: fieldId(field), message: t(message, { max: maxOf(field) }) }] : []
        }),
        ...unknownErrors.map((message) => ({ message: t(message) })),
      ]
    : []
  // Once per failed submit, after the summary rendered (handoff gotcha: never before the errors reach the form state).
  const requestSummaryFocus = useSummaryFocus(summaryRef, summaryItems.length > 0)
  const showSummary = () => {
    setSummaryShown(true)
    requestSummaryFocus()
  }

  const submit = (allowOverlap: boolean) =>
    handleSubmit(async (values) => {
      setFormError(null)
      setUnknownErrors([])
      try {
        const result = await onSubmit(values, allowOverlap)
        flushSync(() => setDone(true))
        onSaved(result)
      } catch (error) {
        if (!(error instanceof ApiError) || error.status === 0) setFormError(t('form.networkError'))
        else if (error.status === 409 && error.code === 'LESSON_OVERLAP') setOverlaps(error.overlaps)
        else if (error.status === 409 && error.code === 'STALE_VERSION' && onStale) onStale()
        else if ((error.status === 404 || error.code === 'INVALID_STATE_TRANSITION') && onGone) onGone(error)
        else if (error.status === 404 && has('studentId')) {
          setError('studentId', { type: 'server', message: 'form.errors.studentNotFound' })
          showSummary()
        } else if (error.status === 422) {
          const mapped = mapLessonErrors(error.fieldErrors, shown)
          for (const { path, message } of mapped.fields) setError(path, { type: 'server', message })
          setUnknownErrors(mapped.unknown)
          showSummary()
        } else setFormError(t('form.serverError'))
      }
    }, showSummary)

  // No double submit: a second press or Enter waits for the first to settle.
  const send = (allowOverlap: boolean) => {
    if (inFlight.current) return
    inFlight.current = true
    setPending(true)
    void submit(allowOverlap)().finally(() => {
      inFlight.current = false
      setPending(false)
    })
  }

  const students = useStudentOptions(initial.studentId || null)
  const studentOptions = useMemo(
    () =>
      (students.data ?? [])
        .filter((s) => s.status !== 'ARCHIVED' || s.id === initial.studentId)
        .map((s) => ({ id: s.id, label: s.fullName })),
    [students.data, initial.studentId],
  )
  const message = (field: LessonField) => {
    const key = (errors as FieldErrors<LessonFormValues>)[field]?.message
    return key ? t(key, { max: maxOf(field) }) : undefined
  }
  const text = (field: 'title' | 'location' | 'meetingUrl', props: { label: string; hint?: string; type?: string }) => (
    <Controller
      control={control}
      name={field}
      render={({ field: f }) => (
        <TextField
          id={fieldId(field)}
          {...props}
          value={f.value}
          onChange={(value) => {
            f.onChange(value)
            setSummaryShown(false)
          }}
          onBlur={f.onBlur}
          isInvalid={!!errors[field]}
          errorMessage={message(field)}
        />
      )}
    />
  )
  const area = (field: 'note' | 'summaryForStudent' | 'attendanceNote', props: { label: string; hint: string }) => (
    <Controller
      control={control}
      name={field}
      render={({ field: f }) => (
        <TextArea
          id={fieldId(field)}
          {...props}
          maxLength={LIMITS[field]}
          value={f.value}
          onChange={f.onChange}
          onBlur={f.onBlur}
          isInvalid={!!errors[field]}
          errorMessage={message(field)}
        />
      )}
    />
  )

  return (
    <>
      <form
        noValidate
        aria-label={label}
        className={styles.form}
        onSubmit={(event) => {
          event.preventDefault()
          send(false)
        }}
      >
        <ErrorSummary
          ref={summaryRef}
          headingLevel={headingLevel}
          title={t('form.summaryTitle')}
          errors={summaryItems}
        />
        {has('studentId') ? (
          <Controller
            control={control}
            name="studentId"
            render={({ field: f }) => (
              <ComboBox
                id={fieldId('studentId')}
                label={t('form.student')}
                description={
                  students.isPending
                    ? t('form.studentsLoading')
                    : students.isError
                      ? t('form.studentsError')
                      : undefined
                }
                options={studentOptions}
                value={f.value}
                onChange={f.onChange}
                emptyMessage={t('schedule.noStudentMatch')}
                buttonLabel={t('schedule.showStudents')}
                listLabel={t('schedule.studentList')}
                isInvalid={!!errors.studentId}
                errorMessage={message('studentId')}
              />
            )}
          />
        ) : null}
        {has('date') ? (
          <>
            <Controller
              control={control}
              name="date"
              render={({ field: f }) => (
                <TextField
                  id={fieldId('date')}
                  type="date"
                  label={t('form.date')}
                  value={f.value}
                  onChange={f.onChange}
                  onBlur={f.onBlur}
                  isInvalid={!!errors.date}
                  errorMessage={message('date')}
                />
              )}
            />
            <Controller
              control={control}
              name="time"
              render={({ field: f }) => (
                <TextField
                  id={fieldId('time')}
                  type="time"
                  label={t('form.time')}
                  value={f.value}
                  onChange={f.onChange}
                  onBlur={f.onBlur}
                  isInvalid={!!errors.time}
                  errorMessage={message('time')}
                />
              )}
            />
            <Controller
              control={control}
              name="duration"
              render={({ field: f }) => (
                <div className={styles.durationRow}>
                  <TextField
                    id={fieldId('duration')}
                    inputMode="numeric"
                    label={t('form.duration')}
                    hint={t('form.durationHint')}
                    value={f.value}
                    onChange={f.onChange}
                    onBlur={f.onBlur}
                    isInvalid={!!errors.duration}
                    errorMessage={message('duration')}
                  />
                  <SegmentedControl
                    label={t('form.durationPresets')}
                    options={DURATION_PRESETS.map((id) => ({ id, label: t('form.minutes', { count: Number(id) }) }))}
                    selected={f.value.trim()}
                    onChange={(value) => f.onChange(value)}
                  />
                </div>
              )}
            />
            <Controller
              control={control}
              name="mode"
              render={({ field: f }) => (
                <SegmentedControl
                  label={t('form.mode')}
                  labelVisible
                  options={[
                    { id: 'ONLINE', label: t('mode.ONLINE') },
                    { id: 'OFFLINE', label: t('mode.OFFLINE') },
                  ]}
                  selected={f.value}
                  onChange={f.onChange}
                />
              )}
            />
            {mode === 'ONLINE'
              ? text('meetingUrl', { label: t('form.meetingUrl'), hint: t('form.meetingUrlHint'), type: 'url' })
              : text('location', { label: t('form.location') })}
          </>
        ) : null}
        {has('title') ? text('title', { label: t('form.title') }) : null}
        {has('note') ? area('note', { label: t('form.note'), hint: t('form.noteHint') }) : null}
        {has('summaryForStudent')
          ? area('summaryForStudent', { label: t('form.summaryForStudent'), hint: t('form.summaryHint') })
          : null}
        {has('attendanceNote')
          ? area('attendanceNote', { label: t('form.attendanceNote'), hint: t('form.attendanceHint') })
          : null}
        {overlaps ? (
          <OverlapWarning
            overlaps={overlaps}
            zone={zone}
            anywayLabel={anywayLabel}
            isPending={pending}
            onAnyway={() => send(true)}
            otherLabel={t('overlap.change')}
            onOther={() => {
              setOverlaps(null)
              document.getElementById(fieldId('time'))?.focus()
            }}
          />
        ) : null}
        {formError ? <InlineAlert tone="danger" title={formError} /> : null}
        {overlaps ? null : (
          <div className={styles.actions}>
            <Button type="submit" isPending={pending}>
              {pending ? t('form.saving') : submitLabel}
            </Button>
            {cancel ? (
              <Button
                variant="quiet"
                isDisabled={pending}
                onPress={() => (isDirty ? setAskDiscard(true) : cancel.onCancel())}
              >
                {cancel.label}
              </Button>
            ) : null}
          </div>
        )}
      </form>
      <UnsavedChangesGuard
        isDirty={isDirty && !done}
        title={t('form.discardTitle')}
        description={t('form.discardDescription')}
        confirmLabel={t('form.discard')}
        cancelLabel={t('form.keepEditing')}
      />
      <ConfirmDialog
        isOpen={askDiscard}
        title={t('form.discardTitle')}
        description={t('form.discardDescription')}
        confirmLabel={t('form.discard')}
        cancelLabel={t('form.keepEditing')}
        onConfirm={() => {
          setAskDiscard(false)
          cancel?.onCancel()
        }}
        onCancel={() => setAskDiscard(false)}
      />
    </>
  )
}
