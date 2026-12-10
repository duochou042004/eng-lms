import { describe, expect, it } from 'vitest'
import {
  addDays,
  addMonths,
  formatDayHeading,
  formatMonth,
  instantToZonedParts,
  isDate,
  sameZone,
  startOfMonth,
  startOfWeek,
  todayIn,
  zonedWallTimeToInstant,
} from './zoned'

const iso = (date: Date) => date.toISOString()

// T-M3.3 AC7 (m3-schedule-design §3): wall times in the account's zone ↔ instants, DST gap and overlap included.
describe('lib/time zoned wall times', () => {
  it('Asia/Ho_Chi_Minh (UTC+7, no DST)', () => {
    expect(iso(zonedWallTimeToInstant('2026-12-15', '09:00', 'Asia/Ho_Chi_Minh'))).toBe('2026-12-15T02:00:00.000Z')
    expect(iso(zonedWallTimeToInstant('2026-12-15', '00:00', 'Asia/Ho_Chi_Minh'))).toBe('2026-12-14T17:00:00.000Z')
    expect(instantToZonedParts('2026-12-14T17:30:00Z', 'Asia/Ho_Chi_Minh')).toEqual({
      date: '2026-12-15',
      time: '00:30',
      weekday: 2,
    })
  })

  it('Europe/London: winter, summer, the spring gap (next valid minute) and the autumn overlap (earlier offset)', () => {
    expect(iso(zonedWallTimeToInstant('2027-01-10', '09:00', 'Europe/London'))).toBe('2027-01-10T09:00:00.000Z')
    expect(iso(zonedWallTimeToInstant('2027-07-10', '09:00', 'Europe/London'))).toBe('2027-07-10T08:00:00.000Z')
    // 28 March 2027: 01:00 GMT jumps to 02:00 BST; 01:00–01:59 do not exist.
    expect(iso(zonedWallTimeToInstant('2027-03-28', '01:30', 'Europe/London'))).toBe('2027-03-28T01:00:00.000Z')
    expect(iso(zonedWallTimeToInstant('2027-03-28', '01:00', 'Europe/London'))).toBe('2027-03-28T01:00:00.000Z')
    expect(iso(zonedWallTimeToInstant('2027-03-28', '00:59', 'Europe/London'))).toBe('2027-03-28T00:59:00.000Z')
    expect(iso(zonedWallTimeToInstant('2027-03-28', '02:00', 'Europe/London'))).toBe('2027-03-28T01:00:00.000Z')
    // 31 October 2027: 02:00 BST falls back to 01:00 GMT; 01:00–01:59 happen twice: the first (BST) is taken.
    expect(iso(zonedWallTimeToInstant('2027-10-31', '01:30', 'Europe/London'))).toBe('2027-10-31T00:30:00.000Z')
    expect(iso(zonedWallTimeToInstant('2027-10-31', '02:00', 'Europe/London'))).toBe('2027-10-31T02:00:00.000Z')
    expect(instantToZonedParts('2027-10-31T00:30:00Z', 'Europe/London').time).toBe('01:30')
    expect(instantToZonedParts('2027-10-31T01:30:00Z', 'Europe/London').time).toBe('01:30')
    expect(instantToZonedParts('2027-03-28T01:00:00Z', 'Europe/London').time).toBe('02:00')
  })

  it('America/New_York: both DST changes', () => {
    expect(iso(zonedWallTimeToInstant('2026-12-15', '09:00', 'America/New_York'))).toBe('2026-12-15T14:00:00.000Z')
    // 14 March 2027: 02:00 EST jumps to 03:00 EDT.
    expect(iso(zonedWallTimeToInstant('2027-03-14', '02:30', 'America/New_York'))).toBe('2027-03-14T07:00:00.000Z')
    // 7 November 2027: 01:00–01:59 twice; EDT (the first) is taken.
    expect(iso(zonedWallTimeToInstant('2027-11-07', '01:30', 'America/New_York'))).toBe('2027-11-07T05:30:00.000Z')
    expect(instantToZonedParts('2027-11-07T06:30:00Z', 'America/New_York')).toEqual({
      date: '2027-11-07',
      time: '01:30',
      weekday: 7,
    })
  })

  it('round-trips every 30 minutes of a DST week in London (outside the gap)', () => {
    for (let ms = Date.UTC(2027, 2, 26); ms < Date.UTC(2027, 3, 2); ms += 30 * 60_000) {
      const { date, time } = instantToZonedParts(new Date(ms), 'Europe/London')
      const back = zonedWallTimeToInstant(date, time, 'Europe/London').getTime()
      // The second 01:xx of an autumn overlap maps to the first; spring has no repeated wall time.
      expect(back).toBe(ms)
    }
  })

  it('refuses malformed dates and times', () => {
    expect(() => zonedWallTimeToInstant('2026-02-30', '09:00', 'Europe/London')).toThrow(RangeError)
    expect(() => zonedWallTimeToInstant('2026-02-03', '24:00', 'Europe/London')).toThrow(RangeError)
    expect(isDate('2028-02-29')).toBe(true)
    expect(isDate('2027-02-29')).toBe(false)
  })
})

describe('lib/time calendar days', () => {
  it('weeks start on Monday; months on the 1st', () => {
    expect(startOfWeek('2026-12-15')).toBe('2026-12-14')
    expect(startOfWeek('2026-12-14')).toBe('2026-12-14')
    expect(startOfWeek('2026-12-20')).toBe('2026-12-14')
    expect(startOfWeek('2027-01-01')).toBe('2026-12-28')
    expect(startOfMonth('2026-12-15')).toBe('2026-12-01')
    expect(addMonths('2026-12-15', 1)).toBe('2027-01-01')
    expect(addMonths('2026-03-31', -1)).toBe('2026-02-01')
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDays('2027-03-29', -7)).toBe('2027-03-22')
  })

  it("today is the account zone's day", () => {
    const now = new Date('2026-12-14T18:00:00Z')
    expect(todayIn('Asia/Ho_Chi_Minh', now)).toBe('2026-12-15')
    expect(todayIn('America/New_York', now)).toBe('2026-12-14')
  })

  it('formats day headings and months in both languages', () => {
    expect(formatDayHeading('2026-12-14', 'vi')).toBe('Thứ Hai, 14/12')
    expect(formatDayHeading('2026-12-15', 'en')).toBe('Tuesday 15 Dec')
    expect(formatDayHeading('2026-12-15', 'vi', true)).toBe('Thứ Ba, 15/12/2026')
    expect(formatDayHeading('2026-12-15', 'en', true)).toBe('Tuesday 15 Dec 2026')
    expect(formatMonth('2026-12-01', 'en')).toBe('December 2026')
    expect(formatMonth('2026-12-01', 'vi')).toBe('Tháng 12 năm 2026')
  })

  it('treats engine aliases as the same zone', () => {
    expect(sameZone('Asia/Ho_Chi_Minh', 'Asia/Saigon')).toBe(true)
    expect(sameZone('Asia/Ho_Chi_Minh', 'Asia/Bangkok')).toBe(false)
  })
})
