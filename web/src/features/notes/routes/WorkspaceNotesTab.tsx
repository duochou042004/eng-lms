import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { useParams, useSearchParams } from 'react-router'
import { Button, DelayedSkeleton, InlineAlert, SegmentedControl, Skeleton } from '../../../ui'
import { useCreateNote, useStudentNotes, type NoteLink } from '../api/notes'
import { NotesList } from '../components/NotesList'
import { editButtonId } from '../model/ids'
import styles from '../components/Notes.module.css'
import '../i18n'

const NOTES_HEADING_ID = 'workspace-notes'
const ADD_ID = 'notes-add'
const LINKS: readonly NoteLink[] = ['all', 'lesson', 'none']

/**
 * `/tutor/students/:studentId/notes` (FR-NOTE-01..03, T-M3.5 scope 3): the student's private notes, pinned first, with
 * the link filter (`?link=lesson|none`, default all) and "Load more". `?new=1` (the header's Add note) opens the editor
 * and is then dropped from the URL.
 */
export function WorkspaceNotesTab() {
  const { t } = useTranslation('notes')
  const { studentId = '' } = useParams()
  const [params, setParams] = useSearchParams()
  const link = LINKS.find((l) => l === params.get('link')) ?? 'all'
  const notes = useStudentNotes(studentId, link)
  const create = useCreateNote({ studentId })
  // The new-note editor is open while the URL has `?new=1` (the header's Add note links there); closing it drops the
  // param in place, so Back never reopens it.
  const composing = params.get('new') !== null
  const setComposing = (open: boolean) => {
    // No navigation without a change: a same-URL navigation would move route focus to the h1.
    if (open === composing) return
    const next = new URLSearchParams(params)
    if (open) next.set('new', '1')
    else next.delete('new')
    setParams(next, { replace: !open })
  }
  const setLink = (value: NoteLink) => {
    const next = new URLSearchParams(params)
    if (value === 'all') next.delete('link')
    else next.set('link', value)
    setParams(next)
  }
  const items = notes.data?.pages.flatMap((page) => page.items) ?? []
  // "Load more" may go away with the last page: focus moves to the first new note's Edit (never to the body).
  const focusIndex = useRef<number | null>(null)
  useEffect(() => {
    const index = focusIndex.current
    const note = index === null ? undefined : items[index]
    if (!note) return
    focusIndex.current = null
    document.getElementById(editButtonId(note.id))?.focus()
  })

  return (
    <section aria-labelledby={NOTES_HEADING_ID} className={styles.section}>
      <h2 id={NOTES_HEADING_ID} tabIndex={-1} className={styles.sectionTitle}>
        {t('title')}
      </h2>
      <p className={styles.hint}>{t('privateHint')}</p>
      <SegmentedControl
        label={t('filterLabel')}
        options={LINKS.map((id) => ({ id, label: t(`filter.${id}`) }))}
        selected={link}
        onChange={setLink}
      />
      {notes.isError && !notes.data ? (
        <InlineAlert
          tone="danger"
          title={t('errorTitle')}
          action={
            <Button
              variant="secondary"
              onPress={() => {
                document.getElementById(NOTES_HEADING_ID)?.focus()
                void notes.refetch()
              }}
            >
              {t('retry')}
            </Button>
          }
        >
          {t('errorDescription')}
        </InlineAlert>
      ) : notes.isPending ? (
        <output aria-busy="true" aria-label={t('loading')} className={styles.skeleton}>
          <DelayedSkeleton>
            {Array.from({ length: 3 }, (_, i) => (
              <Skeleton key={i} shape="block" inlineSize="100%" blockSize="var(--size-control-lg)" />
            ))}
          </DelayedSkeleton>
        </output>
      ) : (
        <>
          <NotesList
            notes={items}
            addButtonId={ADD_ID}
            composing={composing}
            onComposingChange={setComposing}
            onCreate={(body) => create.mutateAsync(body)}
            onReload={() => notes.refetch()}
            linkLessons
            empty={link === 'all' ? 'student' : 'filtered'}
            onShowAll={() => setLink('all')}
          />
          {notes.hasNextPage ? (
            <div>
              <Button
                variant="secondary"
                isPending={notes.isFetchingNextPage}
                onPress={() => {
                  focusIndex.current = items.length
                  void notes.fetchNextPage()
                }}
              >
                {notes.isFetchingNextPage ? t('loadingMore') : t('loadMore')}
              </Button>
            </div>
          ) : null}
          {notes.isFetchNextPageError ? <InlineAlert tone="danger" title={t('errorTitle')} /> : null}
        </>
      )}
    </section>
  )
}
