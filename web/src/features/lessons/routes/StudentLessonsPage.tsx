import { useQueryClient } from '@tanstack/react-query'
import { CalendarDays } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { usePageTitle } from '../../../lib/i18n/pageTitle'
import { Button, EmptyState, InlineAlert, PageHeader } from '../../../ui'
import { useMyHistoryPages, useMyUpcoming } from '../api/studentLessons'
import { cachedAccountZone } from '../api/session'
import styles from '../components/Lessons.module.css'
import { MyLessonRow } from '../components/StudentLessons'
import { useMinuteClock, useZoneNote } from '../model/display'
import '../i18n'
import { Loaded } from './WorkspaceOverviewTab'

/**
 * `/student/lessons` (FR-LES-07, T-M3.7): **Upcoming** (design §5.1: the next 30 days; a lesson in progress stays until
 * its end, with Join) and **History** (newest first, "Load more"), one column within 40rem. Read-only (no booking).
 */
export function StudentLessonsPage() {
  const { t } = useTranslation('lessons')
  usePageTitle(t('student.title'))
  const zone = cachedAccountZone(useQueryClient())
  const zoneNote = useZoneNote(zone)
  const now = useMinuteClock()
  const upcoming = useMyUpcoming()
  const history = useMyHistoryPages()
  const past = history.data?.pages.flatMap((page) => page.items) ?? []
  const list = useRef<HTMLUListElement>(null)
  // "Load more" keeps focus while more pages remain; with the last page it goes away and focus moves to the first new row.
  const focusRow = useRef<number | null>(null)
  useEffect(() => {
    const row = focusRow.current
    if (row === null || past.length <= row) return
    focusRow.current = null
    if (!history.hasNextPage) list.current?.children[row]?.querySelector<HTMLElement>('a')?.focus()
  }, [past.length, history.hasNextPage])
  return (
    <div className={styles.column}>
      <PageHeader title={t('student.title')} meta={zoneNote} />
      <section aria-labelledby="my-upcoming" className={styles.section}>
        <h2 id="my-upcoming" tabIndex={-1} className={styles.sectionTitle}>
          {t('student.upcomingHeading')}
        </h2>
        <Loaded query={upcoming} headingId="my-upcoming">
          {upcoming.data && upcoming.data.length > 0 ? (
            <ul className={styles.timeline}>
              {upcoming.data.map((lesson) => (
                <MyLessonRow key={lesson.id} lesson={lesson} zone={zone} now={now} />
              ))}
            </ul>
          ) : (
            <p className={styles.muted}>{t('workspace.upcomingNone')}</p>
          )}
        </Loaded>
      </section>
      <section aria-labelledby="my-history" className={styles.section}>
        <h2 id="my-history" tabIndex={-1} className={styles.sectionTitle}>
          {t('student.historyHeading')}
        </h2>
        <Loaded query={history} headingId="my-history">
          {past.length > 0 ? (
            <>
              <ul ref={list} className={styles.timeline}>
                {past.map((lesson) => (
                  <MyLessonRow key={lesson.id} lesson={lesson} zone={zone} now={now} />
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
              description={t('student.historyEmptyDescription')}
            />
          )}
        </Loaded>
      </section>
    </div>
  )
}
