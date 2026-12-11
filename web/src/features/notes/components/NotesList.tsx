import { NotebookPen, Pencil, Pin, PinOff, Plus, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { flushSync } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { ApiError } from '../../../lib/api'
import { Markdown } from '../../../lib/markdown'
import { formatZonedDateTime } from '../../../lib/time/zoned'
import { Button, ConfirmDialog, EmptyState, InlineAlert, TextArea, toast, UnsavedChangesGuard } from '../../../ui'
import { useDeleteNote, useUpdateNote, type NoteView } from '../api/notes'
import { useAccountZone } from '../api/session'
import '../i18n'
import { editButtonId, NEW_NOTE_ID, NOTE_MAX, pinButtonId } from '../model/ids'
import styles from './Notes.module.css'

export interface NotesListProps {
  notes: readonly NoteView[]
  /** The id of the Add note button (rendered here): a focus target. */
  addButtonId: string
  /** The new-note editor is open (controlled: the Notes tab keeps it in the URL, `?new=1`). */
  composing: boolean
  onComposingChange: (composing: boolean) => void
  onCreate: (body: string) => Promise<unknown>
  /** Refetch the notes (after a conflict or a note deleted elsewhere). */
  onReload: () => Promise<unknown>
  /** Each note links its lesson (the Notes tab; not on the lesson's own page). */
  linkLessons?: boolean
  /** An editor is open (the page locks its own forms meanwhile: one form at a time). */
  onEditingChange?: (editing: boolean) => void
  /** The empty state: a student's first use, a lesson's one line, or a filter that matches nothing. */
  empty: 'student' | 'lesson' | 'filtered'
  onShowAll?: () => void
  /** The notes without Add note and the note actions (a rescheduled lesson's). */
  readOnly?: boolean
}

interface PendingFocus {
  id: string
  /** Whether the list shows the change yet (a pinned note moves and a deleted one goes after the refetch). */
  ready: (notes: readonly NoteView[]) => boolean
}

/**
 * A student's or a lesson's private notes (FR-NOTE-01..03, T-M3.5 UI rules): pinned first, a separator before the rest;
 * each note shows its date, a pin marker, the rendered Markdown body and Edit / Pin / Delete. One editor at a time
 * (the new note or one note's edit), guarded against leaving with unsaved text. Focus: after a delete to the next note's
 * Edit, else the previous one's, else Add note; after saving an edit to the note's Edit; after a pin to its Pin button
 * (where the note moved); after adding or cancelling, Add note.
 */
export function NotesList({
  notes,
  addButtonId,
  composing,
  onComposingChange,
  onCreate,
  onReload,
  linkLessons = false,
  onEditingChange,
  empty,
  onShowAll,
  readOnly = false,
}: NotesListProps) {
  const { t, i18n } = useTranslation('notes')
  const zone = useAccountZone()
  const update = useUpdateNote()
  const remove = useDeleteNote()
  const [editId, setEditId] = useState<string | null>(null)
  const [dirty, setDirty] = useState(false)
  const [deleting, setDeleting] = useState<NoteView | null>(null)
  const [dialogError, setDialogError] = useState<string | null>(null)
  const [notice, setNotice] = useState<{ tone: 'warning' | 'danger'; text: string } | null>(null)
  const [conflict, setConflict] = useState(false)
  const [pinning, setPinning] = useState<string | null>(null)
  const pendingFocus = useRef<PendingFocus | null>(null)
  // The composer shows only while no note is being edited (one editor at a time).
  const composerOpen = composing && editId === null
  const editing = composerOpen || editId !== null

  useEffect(() => {
    onEditingChange?.(editing)
  }, [editing, onEditingChange])

  /** Focuses the pending target once the list (`list`, the rendered notes) shows the change. */
  const focusPending = (list: readonly NoteView[]) => {
    const pending = pendingFocus.current
    if (pending === null || !pending.ready(list)) return
    const target = document.getElementById(pending.id)
    if (!target) return
    pendingFocus.current = null
    target.focus()
  }
  useEffect(() => {
    focusPending(notes)
  })

  const when = (note: NoteView) => formatZonedDateTime(note.createdAt, zone, i18n.language)
  // Notes written in the same minute need their opening words to tell their actions apart (T-M3.5 UX-1).
  const start = (note: NoteView) => {
    const plain = note.body
      .replace(/[*_[\]()#>`]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
    return plain.length > 40 ? `${plain.slice(0, 40).trimEnd()}…` : plain
  }

  const closeEditor = (focusId: string) => {
    // The target may come back only with the next render (Add note returns once the URL drops `?new=1`).
    pendingFocus.current = { id: focusId, ready: () => true }
    flushSync(() => {
      setEditId(null)
      onComposingChange(false)
      setDirty(false)
    })
    focusPending(notes)
  }

  /** A refused write: stale → reload-or-keep; gone → say so and refetch; else the message to show. */
  const fail = (error: unknown): string | null => {
    if (error instanceof ApiError && error.status === 409 && error.code === 'STALE_VERSION') {
      setConflict(true)
      return null
    }
    if (error instanceof ApiError && error.status === 404) {
      setNotice({ tone: 'warning', text: t('errors.gone') })
      void onReload()
      return null
    }
    return t('errors.actionFailed')
  }

  const togglePin = async (note: NoteView) => {
    setNotice(null)
    setPinning(note.id)
    try {
      await update.mutateAsync({ id: note.id, version: note.version, pinned: !note.pinned })
      toast.success(t(note.pinned ? 'toast.unpinned' : 'toast.pinned'))
      const pinned = !note.pinned
      pendingFocus.current = {
        id: pinButtonId(note.id),
        ready: (list) => list.find((n) => n.id === note.id)?.pinned === pinned,
      }
    } catch (error) {
      const text = fail(error)
      if (text) setNotice({ tone: 'danger', text })
    } finally {
      setPinning(null)
    }
  }

  const pinned = notes.filter((n) => n.pinned)
  const others = notes.filter((n) => !n.pinned)
  const ordered = [...pinned, ...others]
  const locked = editing || pinning !== null

  const confirmDelete = async () => {
    const note = deleting
    if (!note) return
    // The focus target, chosen before the list changes: the next note, else the previous one, else Add note.
    const index = ordered.findIndex((n) => n.id === note.id)
    const neighbour = ordered[index + 1] ?? ordered[index - 1]
    const focusAfter: PendingFocus = {
      id: neighbour ? editButtonId(neighbour.id) : addButtonId,
      ready: (list) => !list.some((n) => n.id === note.id),
    }
    try {
      await remove.mutateAsync({ id: note.id, version: note.version })
      pendingFocus.current = focusAfter
      flushSync(() => {
        setDeleting(null)
        setDialogError(null)
      })
      toast.success(t('toast.deleted'))
    } catch (error) {
      if (!(error instanceof ApiError) || error.status === 0 || error.status >= 500) {
        setDialogError(t('errors.actionFailed'))
        return
      }
      if (error.status === 404) pendingFocus.current = focusAfter
      flushSync(() => setDeleting(null))
      fail(error)
    }
  }

  const renderNote = (note: NoteView) => {
    const created = when(note)
    const name = <span className={styles.visuallyHidden}> {t('noteName', { when: created, start: start(note) })}</span>
    return (
      <li key={note.id} className={styles.note}>
        <div className={styles.meta}>
          {note.pinned ? (
            <span className={styles.pinMarker}>
              <Pin aria-hidden="true" className={styles.icon} />
              {t('pinned')}
            </span>
          ) : null}
          <span>{t('created', { when: created })}</span>
          {linkLessons && note.lessonId ? (
            <Link to={`/tutor/lessons/${note.lessonId}`} className={styles.target}>
              {t('openLesson')}
            </Link>
          ) : null}
        </div>
        {editId === note.id ? (
          <NoteEditor
            label={t('editLabel')}
            initial={note.body}
            onDirtyChange={setDirty}
            onSubmit={async (body) => {
              await update.mutateAsync({ id: note.id, version: note.version, body })
              toast.success(t('toast.saved'))
            }}
            onFail={fail}
            onClose={() => closeEditor(editButtonId(note.id))}
          />
        ) : (
          <>
            <Markdown text={note.body} newTabLabel={t('newTab')} />
            {readOnly ? null : (
              <div className={styles.actions}>
                <Button
                  id={editButtonId(note.id)}
                  variant="quiet"
                  isDisabled={locked}
                  onPress={() => setEditId(note.id)}
                >
                  <Pencil aria-hidden="true" className={styles.icon} />
                  {t('edit')}
                  {name}
                </Button>
                <Button
                  id={pinButtonId(note.id)}
                  variant="quiet"
                  isDisabled={locked && pinning !== note.id}
                  isPending={pinning === note.id}
                  onPress={() => void togglePin(note)}
                >
                  {note.pinned ? (
                    <PinOff aria-hidden="true" className={styles.icon} />
                  ) : (
                    <Pin aria-hidden="true" className={styles.icon} />
                  )}
                  {note.pinned ? t('unpin') : t('pin')}
                  {name}
                </Button>
                <Button variant="quiet" isDisabled={locked} onPress={() => setDeleting(note)}>
                  <Trash2 aria-hidden="true" className={styles.icon} />
                  {t('delete')}
                  {name}
                </Button>
              </div>
            )}
          </>
        )}
      </li>
    )
  }

  return (
    <>
      {notice ? <InlineAlert tone={notice.tone} title={notice.text} /> : null}
      {composerOpen ? (
        <NoteEditor
          id={NEW_NOTE_ID}
          label={t('newLabel')}
          initial=""
          onDirtyChange={setDirty}
          onSubmit={async (body) => {
            await onCreate(body)
            toast.success(t('toast.created'))
          }}
          onFail={fail}
          onClose={() => closeEditor(addButtonId)}
        />
      ) : readOnly ? null : (
        <div>
          <Button
            id={addButtonId}
            variant="secondary"
            isDisabled={locked}
            onPress={() => {
              setNotice(null)
              onComposingChange(true)
            }}
          >
            <Plus aria-hidden="true" className={styles.icon} />
            {t('add')}
          </Button>
        </div>
      )}
      {ordered.length === 0 && !composerOpen ? (
        empty === 'lesson' ? (
          <p className={styles.muted}>{t('emptyLesson')}</p>
        ) : empty === 'filtered' ? (
          <EmptyState
            icon={<NotebookPen />}
            headingLevel={3}
            title={t('filteredTitle')}
            description={t('filteredDescription')}
            action={
              onShowAll ? (
                <Button variant="secondary" onPress={onShowAll}>
                  {t('showAll')}
                </Button>
              ) : undefined
            }
          />
        ) : (
          <EmptyState
            icon={<NotebookPen />}
            headingLevel={3}
            title={t('emptyTitle')}
            description={t('emptyDescription')}
          />
        )
      ) : null}
      {pinned.length > 0 ? <ul className={styles.list}>{pinned.map(renderNote)}</ul> : null}
      {pinned.length > 0 && others.length > 0 ? <h3 className={styles.groupTitle}>{t('others')}</h3> : null}
      {others.length > 0 ? <ul className={styles.list}>{others.map(renderNote)}</ul> : null}
      <UnsavedChangesGuard
        isDirty={dirty}
        title={t('discardTitle')}
        description={t('discardDescription')}
        confirmLabel={t('discard')}
        cancelLabel={t('keepEditing')}
      />
      <ConfirmDialog
        isOpen={deleting !== null}
        title={deleting ? t('deleteDialog.title', { when: when(deleting), start: start(deleting) }) : ''}
        description={t('deleteDialog.description')}
        confirmLabel={t('deleteDialog.confirm')}
        cancelLabel={t('deleteDialog.keep')}
        isPending={remove.isPending}
        pendingLabel={t('deleteDialog.pending')}
        onConfirm={() => void confirmDelete()}
        onCancel={() => {
          setDeleting(null)
          setDialogError(null)
        }}
      >
        {dialogError ? <InlineAlert tone="danger" title={dialogError} /> : null}
      </ConfirmDialog>
      <ConfirmDialog
        isOpen={conflict}
        title={t('conflict.title')}
        description={t('conflict.description')}
        confirmLabel={t('conflict.reload')}
        confirmVariant="primary"
        cancelLabel={t('conflict.keep')}
        onConfirm={() => {
          const target = editId ?? null
          flushSync(() => setConflict(false))
          void onReload().finally(() =>
            closeEditor(target && notes.some((n) => n.id === target) ? editButtonId(target) : addButtonId),
          )
        }}
        onCancel={() => setConflict(false)}
      />
    </>
  )
}

interface NoteEditorProps {
  id?: string
  label: string
  initial: string
  onDirtyChange: (dirty: boolean) => void
  /** Saves the trimmed body; throws on failure. */
  onSubmit: (body: string) => Promise<void>
  /** A refused save: the message to show, or `null` when it was handled (conflict, gone). */
  onFail: (error: unknown) => string | null
  onClose: () => void
}

/** The note body (`TextArea` with its counter, 1–10,000) with Save and Cancel; one submit at a time. */
function NoteEditor({ id, label, initial, onDirtyChange, onSubmit, onFail, onClose }: NoteEditorProps) {
  const { t } = useTranslation('notes')
  const [body, setBody] = useState(initial)
  const [fieldError, setFieldError] = useState<string | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const field = useRef<HTMLDivElement>(null)
  const focusField = () => field.current?.querySelector('textarea')?.focus()
  // The editor replaces the button that opened it (Add note, or the note's body and Edit): focus goes into the field.
  useEffect(() => {
    field.current?.querySelector('textarea')?.focus()
  }, [])

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (pending) return
    setFormError(null)
    const trimmed = body.trim()
    const error =
      trimmed === ''
        ? t('errors.REQUIRED')
        : [...trimmed].length > NOTE_MAX
          ? t('errors.TOO_LONG', { max: NOTE_MAX })
          : null
    setFieldError(error)
    if (error) {
      focusField()
      return
    }
    if (trimmed === initial.trim()) {
      onClose()
      return
    }
    setPending(true)
    try {
      await onSubmit(trimmed)
      onClose()
    } catch (failure) {
      setPending(false)
      const server = failure instanceof ApiError ? failure.fieldErrors.find((e) => e.field === 'body') : undefined
      if (server) {
        setFieldError(t(`errors.${server.code}`, { max: NOTE_MAX, defaultValue: t('errors.failed') }))
        focusField()
        return
      }
      if (onFail(failure)) setFormError(t('errors.failed'))
    }
  }

  return (
    <form noValidate onSubmit={(event) => void submit(event)} className={styles.editor} aria-label={label}>
      <div ref={field}>
        <TextArea
          id={id}
          label={label}
          hint={t('bodyHint')}
          maxLength={NOTE_MAX}
          value={body}
          onChange={(value) => {
            setBody(value)
            onDirtyChange(value !== initial)
          }}
          isInvalid={fieldError !== null}
          errorMessage={fieldError ?? undefined}
        />
      </div>
      {formError ? <InlineAlert tone="danger" title={formError} /> : null}
      <div className={styles.editorActions}>
        <Button type="submit" isPending={pending}>
          {pending ? t('saving') : t('save')}
        </Button>
        <Button variant="secondary" isDisabled={pending} onPress={onClose}>
          {t('cancel')}
        </Button>
      </div>
    </form>
  )
}
