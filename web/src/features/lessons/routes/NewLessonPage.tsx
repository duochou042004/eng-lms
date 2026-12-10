import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useSearchParams } from 'react-router'
import { usePageTitle } from '../../../lib/i18n/pageTitle'
import { PageHeader, Stack, toast } from '../../../ui'
import { useCreateLesson, type LessonView } from '../api/lessons'
import { useAccountZone } from '../api/session'
import { LessonForm } from '../components/LessonForm'
import { useZoneNote } from '../model/display'
import '../i18n'
import { scheduleDefaults } from '../model/defaults'
import { EMPTY_VALUES, toCreateRequest, type LessonFormValues } from '../model/lessonForm'
import { UUID } from '../model/scheduleParams'

/**
 * `/tutor/lessons/new?student=:sid` (FR-LES-02, ux-flows F3 ≤ 5 steps): the student (prefilled from the URL), then the
 * defaults of design §9 from that student's last lesson. Success: a toast and the new lesson's detail.
 */
export function NewLessonPage() {
  const { t } = useTranslation('lessons')
  usePageTitle(t('new.title'))
  const zone = useAccountZone()
  const zoneNote = useZoneNote(zone)
  const [params] = useSearchParams()
  const param = params.get('student')
  const student = param && UUID.test(param) ? param.toLowerCase() : ''
  return (
    <Stack gap={6}>
      <PageHeader title={t('new.title')} description={zoneNote} />
      {/* A new `?student=` (the same page) starts a fresh form for that student. */}
      <NewLessonForm key={student} student={student} zone={zone} />
    </Stack>
  )
}

function NewLessonForm({ student, zone }: { student: string; zone: string }) {
  const { t } = useTranslation('lessons')
  const navigate = useNavigate()
  const create = useCreateLesson()
  const [initial] = useState<LessonFormValues>(() => {
    const { date, time } = scheduleDefaults(null, zone, new Date())
    return { ...EMPTY_VALUES, studentId: student, date, time }
  })
  return (
    <LessonForm
      kind="create"
      initial={initial}
      zone={zone}
      label={t('form.label')}
      submitLabel={t('form.schedule')}
      anywayLabel={t('overlap.anyway')}
      onSubmit={(values, allowOverlap) => create.mutateAsync(toCreateRequest(values, zone, allowOverlap))}
      onSaved={(lesson) => {
        toast.success(t('toast.created'))
        void navigate(`/tutor/lessons/${(lesson as LessonView).id}`)
      }}
    />
  )
}
