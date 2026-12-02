import { expect, it } from 'vitest'
import { eventDateTime } from './eventDate'

it.each([
  ['2026-12-10', '14:30', '2026년 12월 10일 (목) 오후 2시 30분'],
  ['2027-01-01', '00:01', '2027년 1월 1일 (금) 오전 12시 1분'],
  ['2027-01-01', '12:00', '2027년 1월 1일 (금) 오후 12시'],
])('경조사 일시 %s %s를 한국 달력과 시각으로 읽는다', (date, time, expected) => {
  expect(eventDateTime(date, time)).toBe(expected)
})
