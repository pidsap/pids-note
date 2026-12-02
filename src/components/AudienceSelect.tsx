import { useState } from 'react'
import { useAppStore } from '../store/context'

function cohortNumber(label?: string) {
  return Number(label?.match(/(?:^| )([1-9]\d{0,2})기$/)?.[1]) || 0
}

const cohortValue = (n: number) => `최고위과정 ${n}기`

export function AudienceSelect({ initial, staffOption = false }: { initial?: string; staffOption?: boolean }) {
  const { state, currentUser } = useAppStore()
  const current = cohortNumber(initial === '현재 기수' ? currentUser?.cohort : initial)
  const [value, setValue] = useState(current ? cohortValue(current) : initial === '관리자' ? '관리자' : '전체 원우')
  const known = state.audienceCohorts ?? state.members.map(member => member.cohort)
  const cohorts = [...new Set([1, 2, current, ...known.map(cohortNumber)].filter(Boolean))].sort((a,b) => a-b)

  return <>
    <label>공개 대상
      <select name={value === 'other' ? undefined : 'target'} value={value} onChange={e => setValue(e.target.value)}>
        <option value="전체 원우">전체 기수</option>
        {cohorts.map(n => <option key={n} value={cohortValue(n)}>{n}기</option>)}
        <option value="other">다른 기수 선택</option>
        {staffOption && <option value="관리자">교직원만</option>}
      </select>
    </label>
    {value === 'other' && <label>공개할 기수
      <select required name="target" defaultValue="">
        <option value="" disabled>기수를 선택하세요</option>
        {Array.from({ length: 999 }, (_, i) => i + 1).map(n => <option key={n} value={cohortValue(n)}>{n}기</option>)}
      </select>
    </label>}
  </>
}
