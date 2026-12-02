import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { addMonths, eachDayOfInterval, endOfMonth, endOfWeek, format, isSameMonth, parseISO, startOfMonth, startOfWeek } from 'date-fns'
import { ko } from 'date-fns/locale'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useAppStore } from '../store/context'
import { api } from '../lib/api'
import type { ClassSession } from '../types'
import { Modal, StatusBadge } from './UI'

type CalendarEntry = Pick<ClassSession, 'id' | 'date' | 'title' | 'startsAt' | 'endsAt' | 'place' | 'status'>
const weekdays = ['일', '월', '화', '수', '목', '금', '토']

export function ClassCalendar() {
  const { state, mode } = useAppStore()
  const [params, setParams] = useSearchParams()
  const month = params.get('month') ?? ''
  const monthKey = /^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(month) ? month : format(new Date(), 'yyyy-MM')
  const firstDay = parseISO(monthKey + '-01')
  const selected = params.get('day') ?? ''
  const dayOpen = selected.startsWith(monthKey + '-') && /^\d{4}-\d\d-\d\d$/.test(selected) && Number.isFinite(parseISO(selected).getTime())
  const [remote, setRemote] = useState<{month: string; entries: CalendarEntry[]} | null>(null)
  const [failed, setFailed] = useState('')
  const [retry, setRetry] = useState(0)
  useEffect(() => {
    if (mode !== 'server') return
    let current = true
    setFailed('')
    api<CalendarEntry[]>('class-calendar?month=' + monthKey)
      .then(entries => { if (current) setRemote({month: monthKey, entries}) })
      .catch(() => { if (current) setFailed(monthKey) })
    return () => { current = false }
  }, [monthKey, mode, state.classes, retry])

  const entries = mode === 'local' ? state.classes : remote?.month === monthKey ? remote.entries : undefined
  const groups = useMemo(() => {
    const grouped = new Map<string, CalendarEntry[]>()
    for (const entry of [...(entries ?? [])].sort((a,b) => a.date.localeCompare(b.date) ||
      a.startsAt.localeCompare(b.startsAt) || a.endsAt.localeCompare(b.endsAt) ||
      a.title.localeCompare(b.title,'ko') || a.id.localeCompare(b.id))) {
      const day = grouped.get(entry.date)
      if (day) day.push(entry)
      else grouped.set(entry.date,[entry])
    }
    return grouped
  }, [entries])
  const days = eachDayOfInterval({start:startOfWeek(firstDay), end:endOfWeek(endOfMonth(firstDay))})
  const monthEntries = [...groups.entries()].filter(([date]) => date.startsWith(monthKey)).flatMap(([,sessions])=>sessions)
  const select = (nextMonth: string, day?: string) => setParams({view:'calendar', month: nextMonth, ...(day ? {day} : {})}, {replace:true})
  const unavailable = failed === monthKey
    ? <div role="alert">수업 일정을 불러오지 못했습니다. <button className="subtle-button" onClick={() => setRetry(n=>n+1)}>다시 시도</button></div>
    : !entries && <p role="status">수업 일정을 불러오는 중입니다.</p>
  const rows = (sessions: CalendarEntry[], showDate: boolean) => sessions.map(s =>
    <Link key={s.id} to={'/app/classes/'+s.id} state={{fromCalendar: params.toString()}}>
      <div><small>{showDate && format(parseISO(s.date), 'M월 d일 · ')}{s.startsAt} – {s.endsAt}</small>
        <strong>{s.title}</strong>{s.place && <span>{s.place}</span>}
        {s.status !== 'scheduled' && <StatusBadge status={s.status} />}
      </div><ChevronRight aria-hidden="true" />
    </Link>)
  return <section className="calendar-card card">
    <header>
      <button aria-label="이전 달" onClick={() => select(format(addMonths(firstDay,-1),'yyyy-MM'))}><ChevronLeft /></button>
      <h2>{format(firstDay,'yyyy년 M월')}</h2>
      <button aria-label="다음 달" onClick={() => select(format(addMonths(firstDay,1),'yyyy-MM'))}><ChevronRight /></button>
    </header>
    <div className="calendar-grid">
      {weekdays.map(day => <strong key={day}>{day}</strong>)}
      {days.map(day => {
        const date = format(day,'yyyy-MM-dd')
        const count = groups.get(date)?.length ?? 0
        return <div key={date} className={[!isSameMonth(day,firstDay) && 'outside',count > 0 && 'has-session'].filter(Boolean).join(' ')}>
          {count ? <button type="button" aria-haspopup="dialog" aria-description={format(day,'yyyy년 M월 d일')+' 수업 목록 열기'}
            onClick={() => select(date.slice(0,7),date)}><span>{day.getDate()}</span><small>{count}개</small></button> : <span>{day.getDate()}</span>}
        </div>
      })}
    </div>
    <div className="calendar-month-list calendar-sessions"><h3>이번 달 수업</h3>
      {unavailable || (monthEntries.length ? rows(monthEntries,true) : <p>등록된 수업이 없습니다.</p>)}
    </div>
    {dayOpen && <Modal title={format(parseISO(selected),'M월 d일 EEEE 수업',{locale:ko})} onClose={() => select(monthKey)}>
      <div className="calendar-sessions">
        {unavailable || (groups.get(selected)?.length ? rows(groups.get(selected)!,false) : <p>이날 등록된 수업이 없습니다.</p>)}
      </div>
    </Modal>}
  </section>
}
