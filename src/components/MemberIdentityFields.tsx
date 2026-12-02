import { useId } from 'react'
import { nameParts } from '../lib/memberName.mjs'
import type { Member } from '../types'

export function MemberIdentityFields({ member, staff = false }: { member?: Member; staff?: boolean }) {
  const id = useId()
  const { familyName, givenName } = nameParts(member?.name ?? '', member ?? {})
  const cohort = member?.cohort.match(/(\d+)기$/)?.[1] ?? ''
  return <>
    <div className="access-field"><label htmlFor={id + '-family'}>성</label>
      <input id={id + '-family'} name="familyName" autoComplete="family-name" maxLength={60}
        required={!member || Boolean(familyName)} defaultValue={familyName} placeholder="예: 서" /></div>
    <div className="access-field"><label htmlFor={id + '-given'}>이름</label>
      <input id={id + '-given'} name="givenName" autoComplete="given-name" maxLength={60}
        required defaultValue={givenName} placeholder="예: 정은" /></div>
    {(!staff || member) && <div className="access-field"><label htmlFor={id + '-cohort'}>{staff ? '담당 기수 (선택)' : '기수'}</label>
      <div className="access-cohort"><input id={id + '-cohort'} name="cohort" type="text" inputMode="numeric"
        pattern="[1-9][0-9]{0,2}" maxLength={3} required={!staff} defaultValue={cohort} placeholder="예: 42" title="1부터 999까지 숫자로 입력해 주세요" />
        <span aria-hidden="true">기</span></div></div>}
  </>
}
