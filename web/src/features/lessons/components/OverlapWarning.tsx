import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import type { LessonOverlap } from '../../../lib/api'
import { formatDayHeading, instantToZonedParts } from '../../../lib/time/zoned'
import { Button, InlineAlert } from '../../../ui'
import styles from './Lessons.module.css'
import { useTimeRange } from '../model/display'

export interface OverlapWarningProps {
  overlaps: readonly LessonOverlap[]
  zone: string
  /** "Schedule anyway" (resends with `allowOverlap: true`). */
  anywayLabel: string
  onAnyway: () => void
  isPending: boolean
  /** "Change time" (back to the time field) or "Don't reopen". */
  otherLabel: string
  onOther: () => void
}

/**
 * The overlap warning (FR-LES-02, design §4: a warning, not a refusal): the overlapping lessons, then the two choices.
 * It takes focus when it appears (an assertive alert, UI rules), so its first button is the next Tab stop.
 */
export function OverlapWarning({
  overlaps,
  zone,
  anywayLabel,
  onAnyway,
  isPending,
  otherLabel,
  onOther,
}: OverlapWarningProps) {
  const { t, i18n } = useTranslation('lessons')
  const timeRange = useTimeRange()
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    ref.current?.focus()
  }, [])
  return (
    <div ref={ref} tabIndex={-1} className={styles.overlap}>
      <InlineAlert
        tone="warning"
        assertive
        title={t('overlap.title')}
        action={
          <div className={styles.actions}>
            <Button variant="primary" isPending={isPending} onPress={onAnyway}>
              {isPending ? t('form.saving') : anywayLabel}
            </Button>
            <Button variant="secondary" isDisabled={isPending} onPress={onOther}>
              {otherLabel}
            </Button>
          </div>
        }
      >
        <p>{t('overlap.description')}</p>
        <ul className={styles.overlapList}>
          {overlaps.map((overlap) => (
            <li key={overlap.id}>
              {t('overlap.item', {
                time: timeRange(overlap.startsAt, overlap.durationMinutes, zone),
                day: formatDayHeading(instantToZonedParts(overlap.startsAt, zone).date, i18n.language),
              })}{' '}
              · <bdi>{overlap.studentName}</bdi>
            </li>
          ))}
        </ul>
      </InlineAlert>
    </div>
  )
}
