/*
 * Wall-clock math in a time zone (T-M3.3 scope 4, m3-schedule-design §3): the tutor enters and reads lesson times in
 * the account's zone, never the browser's. Its own module, so a student's first visit (`lib/time` greets) never
 * downloads it (NFR-PERF-03). Dates are calendar days `YYYY-MM-DD` in that zone, times `HH:mm`; instants are
 * `Date`s. Intl-based: correct for every IANA zone the engine knows.
 */
const MINUTE_MS = 60_000
const DAY_MS = 86_400_000
const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/
const TIME_PATTERN = /^(\d{2}):(\d{2})$/
const pad = (n: number, width = 2) => String(n).padStart(width, '0')

const wallFormats = new Map<string, Intl.DateTimeFormat>()
function wallFormat(zone: string) {
  let format = wallFormats.get(zone)
  if (!format) {
    format = new Intl.DateTimeFormat('en-US', {
      timeZone: zone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    })
    wallFormats.set(zone, format)
  }
  return format
}

/** The wall clock of instant `ms` in `zone`, as the UTC milliseconds of that wall time (whole minutes). */
function wallMs(ms: number, zone: string) {
  const p: Record<string, number> = {}
  for (const part of wallFormat(zone).formatToParts(ms)) if (part.type !== 'literal') p[part.type] = Number(part.value)
  return Date.UTC(p.year!, p.month! - 1, p.day!, p.hour!, p.minute!)
}

const floorMinute = (ms: number) => Math.floor(ms / MINUTE_MS) * MINUTE_MS
/** The zone's UTC offset at instant `ms`, in milliseconds. */
const offsetAt = (ms: number, zone: string) => wallMs(ms, zone) - floorMinute(ms)

function parseDate(date: string) {
  const m = DATE_PATTERN.exec(date)
  if (!m) return null
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])]
  const ms = Date.UTC(y, mo - 1, d)
  const check = new Date(ms)
  return check.getUTCFullYear() === y && check.getUTCMonth() === mo - 1 && check.getUTCDate() === d ? ms : null
}

/** Whether `date` is a real calendar day `YYYY-MM-DD`. */
export const isDate = (date: string) => parseDate(date) !== null
/** Whether `time` is `HH:mm` on a 24-hour clock. */
export const isTime = (time: string) => {
  const m = TIME_PATTERN.exec(time)
  return m !== null && Number(m[1]) < 24 && Number(m[2]) < 60
}

const dateOf = (ms: number) => {
  const d = new Date(ms)
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`
}

export interface ZonedParts {
  /** `YYYY-MM-DD` in the zone. */
  date: string
  /** `HH:mm` in the zone. */
  time: string
  /** ISO weekday: 1 = Monday … 7 = Sunday. */
  weekday: number
}

/** An instant's calendar day, wall time and weekday in `zone`. */
export function instantToZonedParts(instant: string | Date, zone: string): ZonedParts {
  const wall = wallMs(new Date(instant).getTime(), zone)
  const d = new Date(wall)
  return {
    date: dateOf(wall),
    time: `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`,
    weekday: weekdayOf(dateOf(wall)),
  }
}

/**
 * The instant of wall time `time` on `date` in `zone`. A wall time that does not exist (the DST gap) moves forward to
 * the next valid minute (the gap's end); an ambiguous one (the DST overlap) takes the earlier offset (the first time).
 */
export function zonedWallTimeToInstant(date: string, time: string, zone: string): Date {
  const day = parseDate(date)
  if (day === null || !isTime(time)) throw new RangeError(`not a date and time: ${date} ${time}`)
  const wall = day + Number(time.slice(0, 2)) * 3_600_000 + Number(time.slice(3)) * MINUTE_MS
  const before = offsetAt(wall - DAY_MS, zone)
  const after = offsetAt(wall + DAY_MS, zone)
  const valid = [wall - before, wall - after].filter((ms) => wallMs(ms, zone) === wall)
  if (valid.length > 0) return new Date(Math.min(...valid))
  // The gap: the first minute whose wall time is past `wall` is the transition (between the two candidates).
  let lo = Math.min(wall - before, wall - after)
  let hi = Math.max(wall - before, wall - after)
  while (hi - lo > MINUTE_MS) {
    const mid = floorMinute((lo + hi) / 2)
    if (wallMs(mid, zone) > wall) hi = mid
    else lo = mid
  }
  return new Date(hi)
}

/** ISO weekday of a calendar day: 1 = Monday … 7 = Sunday. */
export function weekdayOf(date: string) {
  return ((new Date(parseDate(date)!).getUTCDay() + 6) % 7) + 1
}

/** The calendar day `days` after `date` (negative: before). */
export const addDays = (date: string, days: number) => dateOf(parseDate(date)! + days * DAY_MS)

/** The Monday of the week holding `date` (a day in the account's zone; weeks start on Monday). */
export const startOfWeek = (date: string) => addDays(date, 1 - weekdayOf(date))

/** The first day of the month holding `date` (a day in the account's zone). */
export const startOfMonth = (date: string) => `${date.slice(0, 8)}01`

/** The first day of the month `months` after the month holding `date`. */
export function addMonths(date: string, months: number) {
  const d = new Date(parseDate(startOfMonth(date))!)
  d.setUTCMonth(d.getUTCMonth() + months)
  return dateOf(d.getTime())
}

/** Today's date in `zone`. */
export const todayIn = (zone: string, now: Date = new Date()) => instantToZonedParts(now, zone).date

/** Whether two zone names are the same zone for the engine (Chromium lists `Asia/Saigon` for `Asia/Ho_Chi_Minh`). */
export function sameZone(a: string, b: string) {
  const canonical = (zone: string) => new Intl.DateTimeFormat('en', { timeZone: zone }).resolvedOptions().timeZone
  return a === b || canonical(a) === canonical(b)
}

/** "09:00": an instant's wall time in `zone`. */
export const formatTime = (instant: string | Date, zone: string) => instantToZonedParts(instant, zone).time

/** A calendar day's parts in `locale` (the day is a date, not an instant: formatted at noon UTC). */
function dayParts(date: string, locale: string, options: Intl.DateTimeFormatOptions) {
  const values: Record<string, string> = {}
  for (const part of new Intl.DateTimeFormat(locale, { ...options, timeZone: 'UTC' }).formatToParts(
    parseDate(date)! + DAY_MS / 2,
  ))
    values[part.type] = part.value
  return values
}

/** A day heading: "Thứ Hai, 15/12" (vi), "Monday 15 Dec" (en); with the year "Thứ Hai, 15/12/2026", "Monday 15 Dec 2026". */
export function formatDayHeading(date: string, locale: string, withYear = false) {
  const p = dayParts(date, locale, { weekday: 'long', day: '2-digit', month: 'short' })
  const weekday = p.weekday!.charAt(0).toLocaleUpperCase(locale) + p.weekday!.slice(1)
  const year = date.slice(0, 4)
  return locale.startsWith('vi')
    ? `${weekday}, ${date.slice(8)}/${date.slice(5, 7)}${withYear ? `/${year}` : ''}`
    : `${weekday} ${Number(date.slice(8))} ${p.month}${withYear ? ` ${year}` : ''}`
}

/**
 * An instant in the account's zone as the lesson pages show it, one format per locale (T-M3.5 AC9): "14:34, Thứ Năm,
 * 17/12/2026" (vi), "14:34, Thursday 17 Dec 2026" (en); `withYear` false drops the year as the day headings do.
 */
export function formatZonedDateTime(instant: string, zone: string, locale: string, withYear = true) {
  const { date, time } = instantToZonedParts(instant, zone)
  return `${time}, ${formatDayHeading(date, locale, withYear)}`
}

/** "tháng 12 năm 2026" (vi, capitalised: "Tháng 12 năm 2026"), "December 2026" (en). */
export function formatMonth(date: string, locale: string) {
  const text = new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
    parseDate(date)! + DAY_MS / 2,
  )
  return text.charAt(0).toLocaleUpperCase(locale) + text.slice(1)
}

/** "15/12/2026" for a calendar day. */
export const formatDay = (date: string) => `${date.slice(8)}/${date.slice(5, 7)}/${date.slice(0, 4)}`
