import type { QueryClient } from '@tanstack/react-query'
import {
  createBrowserRouter,
  createMemoryRouter,
  redirect,
  type LoaderFunctionArgs,
  type RouteObject,
} from 'react-router'
import { createGuards } from './guards'
import { RootLayout } from './RootLayout'
import { loadShell } from './routes/chunkError'
import { RouteError } from './routes/RouteError'
import { RouteLoading } from './routes/RouteLoading'

/**
 * Lazy route modules: the tutor and student shells are separate chunks, so a student never downloads tutor code
 * (frontend-architecture §3, NFR-PERF-03). `/dev/ui` exists in development builds only and is tree-shaken from production.
 * The root layout moves focus after client-side navigations; the pathless child's error boundary renders route errors
 * inside it, so focus also moves to the error page's `h1` when a navigation fails.
 *
 * Auth (T-M2.4): the root loader resolves the session before anything renders (DEC-092); the guards are loaders
 * (`app/guards.ts`), so protected UI never renders for the wrong visitor. `/` only redirects (no landing page).
 *
 * Shells (T-M2.11): `/tutor` and `/student` are layout routes (the shell renders an `<Outlet />`). The role guard sits on
 * the parent, so it runs before any child, unknown paths included: the shell's 404 (`*`) never shows to the wrong
 * visitor. Every child imports its shell's module, so each shell stays one lazy chunk; the Students pages (T-M2.5) are
 * their own chunks.
 */
/** Home's Next lesson card (T-M3.7), from the lessons feature (the router composes features into the shells). */
const loadNextLesson = async () => (await import('../features/lessons/components/StudentLessons')).StudentNextLesson

export function createRoutes(queryClient: QueryClient): RouteObject[] {
  const guard = createGuards(queryClient)
  // React Router runs the parent's and the child's loaders in parallel: the index redirect waits for the role guard, so
  // the guard's redirect (e.g. `/login?next=%2Ftutor`) always wins over the redirect to the role home.
  const indexOf = (role: 'TUTOR' | 'STUDENT', home: string) => async (args: LoaderFunctionArgs) => {
    await guard.requireRole(role)(args)
    return redirect(home)
  }
  return [
    {
      Component: RootLayout,
      errorElement: <RouteError />,
      hydrateFallbackElement: <RouteLoading />,
      loader: guard.root,
      children: [
        {
          errorElement: <RouteError />,
          children: [
            { index: true, loader: guard.home },
            {
              path: 'login',
              loader: guard.login,
              // A revalidation (another tab's message, a 403 reaction) never re-runs the must-change logout (DEC-116 (4)).
              shouldRevalidate: ({ currentUrl, nextUrl, defaultShouldRevalidate }) =>
                currentUrl.href === nextUrl.href ? false : defaultShouldRevalidate,
              lazy: async () => ({ Component: (await import('./routes/LoginPage')).LoginPage }),
            },
            {
              path: 'change-password',
              loader: guard.changePassword,
              lazy: async () => ({ Component: (await import('./routes/ChangePasswordPage')).ChangePasswordPage }),
            },
            { path: 'forbidden', lazy: async () => ({ Component: (await import('./routes/Forbidden')).Forbidden }) },
            {
              path: 'tutor',
              loader: guard.requireRole('TUTOR'),
              lazy: async () => ({ Component: (await loadShell(() => import('./shells/TutorShell'))).TutorShell }),
              children: [
                { index: true, loader: indexOf('TUTOR', '/tutor/today') },
                {
                  path: 'today',
                  // T-M3.4: the start page, a chunk of the lessons feature; loaded like a shell (its failure needs a full load).
                  lazy: async () => ({
                    Component: (await loadShell(() => import('../features/lessons/routes/TodayPage'))).TodayPage,
                  }),
                },
                // T-M2.5: each Students page is its own chunk, imported from the feature (not through the shell), so
                // its form libraries stay out of the tutor's first visit and never reach a student (NFR-PERF-03).
                {
                  path: 'students',
                  lazy: async () => ({
                    Component: (await import('../features/students/routes/StudentsListPage')).StudentsListPage,
                  }),
                },
                {
                  path: 'students/new',
                  lazy: async () => ({
                    Component: (await import('../features/students/routes/AddStudentPage')).AddStudentPage,
                  }),
                },
                // T-M3.5: the workspace layout (students) with its tabs, each a chunk of its feature; the router composes
                // the lessons feature's header line in (features do not import each other).
                {
                  path: 'students/:studentId',
                  lazy: async () => {
                    const [{ StudentWorkspacePage }, { WorkspaceNextLesson }] = await Promise.all([
                      import('../features/students/routes/StudentWorkspacePage'),
                      import('../features/lessons/components/WorkspaceLessons'),
                    ])
                    return { Component: () => <StudentWorkspacePage NextLesson={WorkspaceNextLesson} /> }
                  },
                  children: [
                    {
                      index: true,
                      lazy: async () => ({
                        Component: (await import('../features/lessons/routes/WorkspaceOverviewTab'))
                          .WorkspaceOverviewTab,
                      }),
                    },
                    {
                      path: 'lessons',
                      lazy: async () => ({
                        Component: (await import('../features/lessons/routes/WorkspaceLessonsTab')).WorkspaceLessonsTab,
                      }),
                    },
                    {
                      path: 'notes',
                      lazy: async () => ({
                        Component: (await import('../features/notes/routes/WorkspaceNotesTab')).WorkspaceNotesTab,
                      }),
                    },
                    {
                      path: 'profile',
                      lazy: async () => ({
                        Component: (await import('../features/students/routes/StudentProfileTab')).StudentProfileTab,
                      }),
                    },
                  ],
                },
                // T-M3.3: the Schedule and the lesson pages, each its own chunk from the lessons feature.
                {
                  path: 'schedule',
                  lazy: async () => ({
                    Component: (await import('../features/lessons/routes/SchedulePage')).SchedulePage,
                  }),
                },
                {
                  path: 'lessons/new',
                  lazy: async () => ({
                    Component: (await import('../features/lessons/routes/NewLessonPage')).NewLessonPage,
                  }),
                },
                {
                  path: 'lessons/:lessonId',
                  // T-M3.5: the lesson's private notes (the notes feature) composed into the page.
                  lazy: async () => {
                    const [{ LessonDetailPage }, { LessonNotes }] = await Promise.all([
                      import('../features/lessons/routes/LessonDetailPage'),
                      import('../features/notes/components/LessonNotes'),
                    ])
                    return { Component: () => <LessonDetailPage Notes={LessonNotes} /> }
                  },
                },
                // T-M2.6: Settings, a layout with tabs (Workspace, Account, T-M2.35); the index redirects to Workspace.
                {
                  path: 'settings',
                  lazy: async () => ({
                    Component: (await import('./routes/settings/SettingsLayout')).SettingsLayout,
                  }),
                  children: [
                    { index: true, loader: indexOf('TUTOR', '/tutor/settings/workspace') },
                    {
                      path: 'workspace',
                      lazy: async () => ({
                        Component: (await import('./routes/settings/WorkspaceSettingsPage')).WorkspaceSettingsPage,
                      }),
                    },
                    {
                      path: 'account',
                      lazy: async () => ({
                        Component: (await import('./routes/settings/AccountSettingsPage')).AccountSettingsPage,
                      }),
                    },
                  ],
                },
                {
                  path: '*',
                  lazy: async () => ({
                    Component: (await loadShell(() => import('./shells/TutorShell'))).ShellNotFound,
                  }),
                },
              ],
            },
            {
              path: 'student',
              loader: guard.requireRole('STUDENT'),
              lazy: async () => ({ Component: (await loadShell(() => import('./shells/StudentShell'))).StudentShell }),
              children: [
                { index: true, loader: indexOf('STUDENT', '/student/home') },
                {
                  path: 'home',
                  // T-M3.7: Home stays in the shell chunk (it renders offline after any student page); the lessons
                  // feature's Next lesson card is a chunk of its own that Home loads while online.
                  lazy: async () => {
                    const { StudentHome } = await loadShell(() => import('./shells/StudentShell'))
                    return { Component: () => <StudentHome loadNextLesson={loadNextLesson} /> }
                  },
                },
                // T-M3.7: the student's lessons, each its own chunk of the lessons feature.
                {
                  path: 'lessons',
                  lazy: async () => ({
                    Component: (await import('../features/lessons/routes/StudentLessonsPage')).StudentLessonsPage,
                  }),
                },
                {
                  path: 'lessons/:lessonId',
                  lazy: async () => ({
                    Component: (await import('../features/lessons/routes/StudentLessonPage')).StudentLessonPage,
                  }),
                },
                // T-M2.7: its own chunk (the shared account form and the ComboBox stay out of the first visit); it
                // imports `routes/account`, never the tutor's `routes/settings` (NFR-PERF-03).
                {
                  path: 'account',
                  lazy: async () => ({
                    Component: (await import('./routes/account/StudentAccountPage')).StudentAccountPage,
                  }),
                },
                {
                  path: '*',
                  lazy: async () => ({
                    Component: (await loadShell(() => import('./shells/StudentShell'))).ShellNotFound,
                  }),
                },
              ],
            },
            ...(import.meta.env.DEV
              ? [{ path: 'dev/ui', lazy: async () => ({ Component: (await import('../dev/DevUiPage')).DevUiPage }) }]
              : []),
            { path: '*', lazy: async () => ({ Component: (await import('./routes/NotFound')).NotFound }) },
          ],
        },
      ],
    },
  ]
}

export function createAppRouter(queryClient: QueryClient) {
  return createBrowserRouter(createRoutes(queryClient))
}

/** For tests. */
export function createTestRouter(queryClient: QueryClient, initialPath: string | string[], initialIndex?: number) {
  return createMemoryRouter(createRoutes(queryClient), {
    initialEntries: Array.isArray(initialPath) ? initialPath : [initialPath],
    initialIndex,
  })
}
