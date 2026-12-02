// The event form stores a Korean calendar date and local clock time separately.
const dateFormat = new Intl.DateTimeFormat('ko-KR', {
  year: 'numeric', month: 'long', day: 'numeric', timeZone: 'Asia/Seoul',
})
const weekdayFormat = new Intl.DateTimeFormat('ko-KR', { weekday: 'short', timeZone: 'Asia/Seoul' })

export function eventDateTime(date: string, time: string) {
  const instant = new Date(date + 'T' + time + ':00+09:00')
  const [hour, minute] = time.split(':').map(Number)
  const clock = (hour < 12 ? '오전' : '오후') + ' ' + (hour % 12 || 12) + '시' + (minute ? ' ' + minute + '분' : '')
  return dateFormat.format(instant) + ' (' + weekdayFormat.format(instant) + ') ' + clock
}
