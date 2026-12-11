import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { defineConfig, devices } from '@playwright/test'

// Guard (B) (T-M3.11): where evidenceShot records the shot names of this run; set once in the runner, inherited by the workers.
process.env.ENGLMS_SHOT_LOG ??= join(tmpdir(), `englms-shots-${process.pid}-${Date.now()}.tsv`)

/** Reference viewports (responsive-standards §2, NFR-RESP-01). PRs run the mandatory three (`pnpm test:pr`). */
export const VIEWPORTS = {
  'phone-small': { width: 360, height: 740 },
  phone: { width: 390, height: 844 },
  tablet: { width: 768, height: 1024 },
  'tablet-land': { width: 1024, height: 768 },
  laptop: { width: 1280, height: 800 },
  desktop: { width: 1440, height: 900 },
} as const

export const MANDATORY_PROJECTS = ['phone-small', 'tablet', 'laptop'] as const

export default defineConfig({
  testDir: './tests',
  // Signs in as the E2E tutor and stores the tutor and student sessions (T-M2.4; support/auth.ts).
  globalSetup: './support/global-setup.ts',
  // Guard (B), the -vi/-en pair check over the shot names of this run (T-M3.11, support/evidence.ts).
  globalTeardown: './support/global-teardown.ts',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  // Flaky policy (test-strategy §3): never silently retried.
  retries: 0,
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'playwright-report' }]],
  use: {
    // The packaged app (scripts/e2e-run.sh) serves the SPA and the API from one origin (ADR-0004).
    baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:8080',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    ...Object.entries(VIEWPORTS).map(([name, viewport]) => ({
      name,
      use: {
        ...devices['Desktop Chrome'],
        viewport,
        // Below the tablet-landscape width the devices are touch phones/tablets.
        isMobile: viewport.width < 1024,
        hasTouch: viewport.width < 1024,
      },
    })),
    // E2E_ENGINES=all (the `regression` workflow, T-M2.25; like qa/'s QA_ENGINES=all): WebKit smoke at the laptop viewport. Firefox was
    // dropped from the matrix (PO, 2026-11-18, T-M2.30): the tutor's users are on Chrome and Safari.
    ...(process.env.E2E_ENGINES === 'all'
      ? [
          { name: 'webkit-smoke', testMatch: 'smoke.spec.ts', use: { ...devices['Desktop Safari'], viewport: VIEWPORTS.laptop } },
        ]
      : []),
  ],
})
