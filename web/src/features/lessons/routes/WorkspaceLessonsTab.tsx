import { CalendarDays } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { useParams } from 'react-router'
import { Button, EmptyState, InlineAlert } from '../../../ui'
import { useStudentHistoryPages, useStudentUpcoming } from '../api/lessons'
import { useAccountZone } from '../api/session'
import styles from '../components/Lessons.module.css'
import { TimelineRow } from '../components/WorkspaceLessons'
import '../i18n'
import { Loaded } from './WorkspaceOverviewTab'

/**
 * `/tutor/students/:studentId/lessons` (FR-LES-08, T-M3.5 scope 2): Upcoming (design §5.1), then the history newest
 * first with status, summary and private-note excerpt, and "Load more".
 */
export function WorkspaceLessonsTab() {
  const { t } = useTranslation('lessons')
  const { studentId = '' } = useParams()
  const zone = useAccountZone()
  const upcoming = useStudentUpcoming(studentId)
  const history = useStudentHistoryPages(studentId)
  const past = history.data?.pages.flatMap((page) => page.items) ?? []
  const list = useRef<HTMLUListElement>(null)
  // "Load more" may go away with the last page: focus moves to the first new lesson's link (never to the body).
  const focusRow = useRef<number | null>(null)
  useEffect(() => {
    const row = focusRow.current
    if (row === null || past.length <= row) return
    focusRow.current = null
    list.current?.children[row]?.querySelector<HTMLElement>('a')?.focus()
  }, [past.length])
  return (
    <>
      <section aria-labelledby="workspace-upcoming" className={styles.section}>
        <h2 id="workspace-upcoming" tabIndex={-1} className={styles.sectionTitle}>
          {t('workspace.upcomingHeading')}
        </h2>
        <Loaded query={upcoming} headingId="workspace-upcoming">
          {upcoming.data && upcoming.data.length > 0 ? (
            <ul className={styles.timeline}>
              {upcoming.data.map((lesson) => (
                <TimelineRow key={lesson.id} lesson={lesson} zone={zone} />
              ))}
            </ul>
          ) : (
            <p className={styles.muted}>{t('workspace.upcomingNone')}</p>
          )}
        </Loaded>
      </section>
      <section aria-labelledby="workspace-history" className={styles.section}>
        <h2 id="workspace-history" tabIndex={-1} className={styles.sectionTitle}>
          {t('workspace.historyHeading')}
        </h2>
        <Loaded query={history} headingId="workspace-history">
          {past.length > 0 ? (
            <>
              <ul ref={list} className={styles.timeline}>
                {past.map((lesson) => (
                  <TimelineRow key={lesson.id} lesson={lesson} zone={zone} />
                ))}
              </ul>
              {history.hasNextPage ? (
                <div>
                  <Button
                    variant="secondary"
                    isPending={history.isFetchingNextPage}
                    onPress={() => {
                      focusRow.current = past.length
                      void history.fetchNextPage()
                    }}
                  >
                    {history.isFetchingNextPage ? t('workspace.loadingMore') : t('workspace.loadMore')}
                  </Button>
                </div>
              ) : null}
              {history.isFetchNextPageError ? <InlineAlert tone="danger" title={t('workspace.errorTitle')} /> : null}
            </>
          ) : (
            <EmptyState
              icon={<CalendarDays />}
              headingLevel={3}
              title={t('workspace.historyEmptyTitle')}
              description={t('workspace.historyEmptyDescription')}
            />
          )}
        </Loaded>
      </section>
    </>
  )
}
