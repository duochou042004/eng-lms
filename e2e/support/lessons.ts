// Helpers of the lessons specs (T-M3.3): unique days for the lessons a test creates, API set-up, the vi day headings.
import type { Locator, Page, TestInfo } from '@playwright/test'
import { VIEWPORTS } from '../playwright.config'
import { apiCall } from './auth'
import { expect } from './fixtures'
import { apiStudent, token } from './students'

/** The E2E tutor's account zone (global-setup resets it); fixed UTC+7, so wall times map to `+07:00`. */
export const ZONE = 'Asia/Ho_Chi_Minh'
const DAY_MS = 86_400_000

/** Today in the account's zone. */
export function today(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: ZONE }).format(now)
}

export function addDays(date: string, days: number) {
  return new Date(Date.parse(`${date}T12:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10)
}

/** ISO weekday (1 = Monday). */
export const weekday = (date: string) => ((new Date(`${date}T12:00:00Z`).getUTCDay() + 6) % 7) + 1
export const monday = (date: string) => addDays(date, 1 - weekday(date))

/**
 * A day no other test run uses (the overlap check spans every student, and the suite runs in parallel: projects ×
 * `--repeat-each`): 20–310 days ahead (a new lesson must start within a year), one per (slot, repeat, project).
 * `slot` 0–15 picks the test's own day. The neighbouring days belong to other runs: a test never moves a lesson onto them.
 */
export function slotDay(testInfo: TestInfo, slot: number) {
  const project = Math.max(0, Object.keys(VIEWPORTS).indexOf(testInfo.project.name))
  if (slot < 0 || slot > 15) throw new Error(`slotDay: slot ${slot} outside 0–15`)
  return addDays(today(), 20 + (slot * 3 + (testInfo.repeatEachIndex % 3)) * 6 + project)
}

/** A run index 0–17 (project × repeat), for per-run wall times on a shared day. */
export function runIndex(testInfo: TestInfo) {
  return Math.max(0, Object.keys(VIEWPORTS).indexOf(testInfo.project.name)) * 3 + (testInfo.repeatEachIndex % 3)
}

/** The instant of a wall time in the account's zone. */
export const at = (date: string, time: string) => `${date}T${time}:00+07:00`

export interface Lesson {
  id: string
  studentId: string
  startsAt: string
  durationMinutes: number
  status: string
  version: number
  title: string | null
  meetingUrl: string | null
  notes: unknown[]
  rescheduledToId: string | null
  rescheduledFromId: string | null
}

/** A lesson created through the API (`allowOverlap`: set-up never trips the warning). */
export async function apiLesson(page: Page, body: Record<string, unknown>) {
  const created = await apiCall<Lesson>(page, 'POST', '/api/v1/tutor/lessons', {
    durationMinutes: 60,
    mode: 'ONLINE',
    allowOverlap: true,
    ...body,
  })
  expect(created.status, `create lesson ${JSON.stringify(body)}`).toBe(201)
  return created.body
}

export async function getLesson(page: Page, id: string) {
  const read = await apiCall<Lesson>(page, 'GET', `/api/v1/tutor/lessons/${id}`)
  expect(read.status).toBe(200)
  return read.body
}

/** A fresh student (unique name) for a test's lessons; the page must be on the app's origin. */
export async function lessonStudent(page: Page, label: string, fullName?: string) {
  if (page.url() === 'about:blank') await page.goto('/tutor/today')
  const t = token()
  const created = await apiStudent(page, { fullName: fullName ?? `${label} ${t}`, username: `e2e-ls-${t}-${token()}` })
  return created.student
}

/** "Thứ Hai, 15/12" (the vi day heading of lib/time). */
export function dayHeading(date: string, withYear = false) {
  const name = new Intl.DateTimeFormat('vi', { weekday: 'long', timeZone: 'UTC' }).format(new Date(`${date}T12:00:00Z`))
  const head = `${name.charAt(0).toLocaleUpperCase('vi')}${name.slice(1)}, ${date.slice(8)}/${date.slice(5, 7)}`
  return withYear ? `${head}/${date.slice(0, 4)}` : head
}

/** "Monday 15 Dec" (the en day heading of lib/time; T-M3.11). */
export function dayHeadingEn(date: string, withYear = false) {
  const at = new Date(`${date}T12:00:00Z`)
  const part = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en', { ...options, timeZone: 'UTC' }).format(at)
  return `${part({ weekday: 'long' })} ${Number(date.slice(8))} ${part({ month: 'short' })}${withYear ? ` ${date.slice(0, 4)}` : ''}`
}

/** Presses Tab until `target` has focus (at most `max` presses): a keyboard-only path to it. */
export async function tabTo(page: Page, target: Locator, max = 40) {
  for (let i = 0; i < max; i++) {
    if (await target.evaluate((el) => el === document.activeElement)) return
    await page.keyboard.press('Tab')
  }
  await expect(target, 'reached by Tab').toBeFocused()
}

/** Picks a student in a lesson ComboBox: types the (unique) name, then the one matching option (Arrow Down, Enter). */
export async function pickStudent(page: Page, combobox: Locator, name: string) {
  await combobox.fill(name)
  await expect(page.getByRole('option', { name, exact: true })).toBeVisible()
  await combobox.press('ArrowDown')
  await combobox.press('Enter')
  await expect(combobox).toHaveValue(name)
}
