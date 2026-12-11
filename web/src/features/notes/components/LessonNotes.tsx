import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useCreateNote, type NoteView } from '../api/notes'
import '../i18n'
import styles from './Notes.module.css'
import { NotesList } from './NotesList'

export interface LessonNotesProps {
  lessonId: string
  /** The lesson's notes (`LessonView.notes`: pinned first, then newest). */
  notes: readonly NoteView[]
  onReload: () => Promise<unknown>
  onEditingChange?: (editing: boolean) => void
  /** Show the notes without actions (a rescheduled lesson). */
  readOnly?: boolean
}

/**
 * The lesson detail's private notes (FR-NOTE-01, 02; T-M3.5 scope 3): the notes linked to the lesson, and Add note
 * linked to it (`POST /tutor/lessons/{lid}/notes`). Composed into the lesson page by the router (features do not import
 * each other).
 */
export function LessonNotes({ lessonId, notes, onReload, onEditingChange, readOnly = false }: LessonNotesProps) {
  const { t } = useTranslation('notes')
  const create = useCreateNote({ lessonId })
  const [composing, setComposing] = useState(false)
  return (
    <section aria-labelledby="lesson-notes" className={styles.section}>
      <h2 id="lesson-notes" className={styles.sectionTitle}>
        {t('title')}
      </h2>
      <p className={styles.hint}>{t('privateHint')}</p>
      <NotesList
        notes={notes}
        addButtonId="lesson-notes-add"
        composing={composing}
        onComposingChange={setComposing}
        onCreate={(body) => create.mutateAsync(body)}
        onReload={onReload}
        onEditingChange={onEditingChange}
        empty="lesson"
        readOnly={readOnly}
      />
    </section>
  )
}
