import { ArrowLeft, CalendarDays, CalendarPlus, IdCard, LayoutDashboard, NotebookPen } from 'lucide-react'
import { useEffect, useRef, useState, type ComponentType } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, Outlet, useLocation, useParams } from 'react-router'
import { ApiError } from '../../../lib/api'
import { usePageTitle } from '../../../lib/i18n/pageTitle'
import { hasClientNavigated } from '../../../lib/navigation'
import { Button, ButtonLink, DelayedSkeleton, InlineAlert, NavList, PageHeader, Skeleton, Stack } from '../../../ui'
import { useStudent, type Student } from '../api/students'
import { ContactValue } from '../components/ContactValue'
import { StudentNotFound } from '../components/StudentNotFound'
import { StudentStatusBadge } from '../components/StudentStatusBadge'
import styles from '../components/Students.module.css'
import '../i18n'
import { contactHref } from '../model/contactHref'
import type { WorkspaceContext } from './StudentProfileTab'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * `/tutor/students/:studentId/*` (IA §2; T-M2.5 scopes 6–7, T-M3.5 scope 1): the workspace layout. The header (name,
 * status, username, the next lesson with Join (`NextLesson`), Schedule lesson, Add note), the contact quick links, the
 * tab bar Overview · Lessons · Notes · Profile (a `NavList` of router links with `aria-current`; a tab switch focuses
 * the panel's heading) and the tab below (`Outlet`, given the student). A 404 or a `:studentId` that is not a UUID (no
 * request) shows the feature's not-found view inside the shell. Each student gets a fresh page state (keyed), so
 * nothing of one student's form, toast or reset card reaches another's.
 */
export function StudentWorkspacePage({ NextLesson }: { NextLesson?: NextLessonSlot }) {
  const { studentId = '' } = useParams()
  return <StudentWorkspace key={studentId} studentId={studentId} NextLesson={NextLesson} />
}

function StudentWorkspace({ studentId, NextLesson }: { studentId: string; NextLesson?: NextLessonSlot }) {
  const { t } = useTranslation('students')
  const valid = UUID.test(studentId)
  const student = useStudent(studentId, valid)
  // A write answered 404: the student is gone (the not-found view, as for the read).
  const [gone, setGone] = useState(false)
  const notFound = !valid || gone || (student.error instanceof ApiError && student.error.status === 404)
  usePageTitle(notFound ? t('workspace.notFoundTitle') : (student.data?.fullName ?? t('workspace.title')))
  useFocusWhenLoaded(student.data !== undefined || notFound || student.isError)
  // Try again unmounts with the error view: once the student, the not-found view or the error again shows, focus goes
  // to its h1 (T-M2.19 AC8, AC9 (a)).
  const retried = useRef(false)
  const shown = student.data !== undefined || notFound || (student.isError && !student.isFetching)
  useEffect(() => {
    if (!retried.current || !shown) return
    retried.current = false
    document.querySelector<HTMLElement>('main h1')?.focus()
    // The results too: a fast answer can batch the fetch and its result into one render, so `shown` never turns false.
  }, [shown, student.data, student.errorUpdatedAt])

  if (notFound) return <StudentNotFound />
  return (
    <Stack gap={5}>
      <BackLink />
      {student.data ? (
        <Workspace
          student={student.data}
          onRefetch={() => student.refetch()}
          onNotFound={() => setGone(true)}
          NextLesson={NextLesson}
        />
      ) : student.isError ? (
        <>
          <PageHeader title={t('workspace.title')} />
          <InlineAlert
            tone="danger"
            title={t('workspace.errorTitle')}
            action={
              <Button
                variant="secondary"
                onPress={() => {
                  retried.current = true
                  void student.refetch()
                }}
              >
                {t('workspace.retry')}
              </Button>
            }
          >
            {t('workspace.errorDescription')}
          </InlineAlert>
        </>
      ) : (
        <WorkspaceSkeleton />
      )}
    </Stack>
  )
}

/** "Back to students", with the list's search params it was opened from (a list row passes them as link state). */
function BackLink() {
  const { t } = useTranslation('students')
  const state: unknown = useLocation().state
  const raw = (state as { listSearch?: unknown } | null)?.listSearch
  // Re-serialised, so whatever the history entry holds can only become search params of the list.
  const search = typeof raw === 'string' ? new URLSearchParams(raw).toString() : ''
  return (
    <Link to={`/tutor/students${search ? `?${search}` : ''}`} className={styles.backLink}>
      <ArrowLeft aria-hidden="true" className={styles.icon} />
      {t('workspace.back')}
    </Link>
  )
}

/** The tab bar's rows (IA §2: a tab appears when its module ships; no dead tabs). `focusId`: the tab's panel heading. */
const TABS = [
  { id: 'overview', path: '', focusId: 'workspace-next', icon: <LayoutDashboard /> },
  { id: 'lessons', path: '/lessons', focusId: 'workspace-upcoming', icon: <CalendarDays /> },
  { id: 'notes', path: '/notes', focusId: 'workspace-notes', icon: <NotebookPen /> },
  { id: 'profile', path: '/profile', focusId: 'workspace-personal', icon: <IdCard /> },
] as const
/** The notes editor's field (the Notes tab's new note): Add note's focus target. */
const NEW_NOTE_ID = 'note-new-body'

/** The header's next lesson, composed in by the router from the lessons feature (features do not import each other). */
export type NextLessonSlot = ComponentType<{ studentId: string }>

interface WorkspaceProps {
  student: Student
  onRefetch: () => Promise<unknown>
  onNotFound: () => void
  NextLesson?: NextLessonSlot
}

function Workspace({ student, onRefetch, onNotFound, NextLesson }: WorkspaceProps) {
  const { t } = useTranslation('students')
  const base = `/tutor/students/${student.id}`
  const contacts = [
    ...(student.phone ? [{ kind: 'phone' as const, value: student.phone, label: t('workspace.phone') }] : []),
    ...(student.email ? [{ kind: 'email' as const, value: student.email, label: t('workspace.email') }] : []),
    ...student.contactHandles.flatMap((h) =>
      h.value ? [{ kind: 'handle' as const, value: h.value, label: h.label ?? '' }] : [],
    ),
  ]
  const quickLinks = contacts.filter((c) => contactHref(c.kind, c.value) !== null)
  const context: WorkspaceContext = { student, onRefetch, onNotFound }
  return (
    <>
      <PageHeader
        title={student.fullName}
        meta={
          <>
            <StudentStatusBadge status={student.status} />
            <span className={styles.value}>@{student.username}</span>
            {NextLesson ? <NextLesson studentId={student.id} /> : null}
          </>
        }
        actions={
          <>
            <ButtonLink to={`/tutor/lessons/new?student=${student.id}`}>
              <CalendarPlus aria-hidden="true" className={styles.icon} />
              {t('workspace.schedule')}
            </ButtonLink>
            <ButtonLink variant="secondary" to={`${base}/notes?new=1`} state={{ focusId: NEW_NOTE_ID }}>
              <NotebookPen aria-hidden="true" className={styles.icon} />
              {t('workspace.addNote')}
            </ButtonLink>
          </>
        }
      />
      {quickLinks.length > 0 ? (
        <nav aria-label={t('workspace.quickLinks')}>
          <ul className={styles.quickLinks}>
            {quickLinks.map((c, index) => (
              <li key={`${c.kind}-${index}`}>
                <ContactValue {...c} withIcon />
              </li>
            ))}
          </ul>
        </nav>
      ) : null}
      <NavList
        label={t('workspace.tabsLabel')}
        orientation="tabs"
        items={TABS.map((tab) => ({
          id: tab.id,
          label: t(`workspace.tabs.${tab.id}`),
          icon: tab.icon,
          to: `${base}${tab.path}`,
          end: tab.path === '',
          state: { focusId: tab.focusId },
        }))}
      />
      <Outlet context={context} />
    </>
  )
}

/** The header and the first rows' shape (after 150 ms); the region is busy and labelled at once. */
function WorkspaceSkeleton() {
  const { t } = useTranslation('students')
  return (
    <output aria-busy="true" aria-label={t('workspace.loading')} className={styles.skeletonRows}>
      <DelayedSkeleton>
        <Skeleton shape="block" inlineSize="60%" blockSize="var(--size-control-md)" />
        <Skeleton inlineSize="12em" />
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} shape="block" inlineSize="100%" blockSize="var(--size-control-lg)" />
        ))}
      </DelayedSkeleton>
    </output>
  )
}

/**
 * Route focus moves to `main h1` right after a navigation, but this page's `h1` arrives with its data. When the data (or
 * the not-found or error view) arrives after a client-side navigation and focus was lost to the body meanwhile, it moves
 * to the new `h1` (never on a first load: focus stays on the body there).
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
