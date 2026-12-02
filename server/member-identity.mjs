import { requireValue } from './db.mjs'
import { displayName } from '../src/lib/memberName.mjs'

export function parseCohort(value) {
  requireValue(typeof value === 'string')
  const cohort = value.trim().replace(/^최고위과정 /, 'AMP ')
  requireValue(/^AMP [1-9][0-9]{0,2}기$/.test(cohort), 400, '기수는 1부터 999까지 입력해 주세요.')
  return cohort
}
export function parseNameParts(body) {
  const parts = {}
  for (const key of ['familyName','givenName']) {
    requireValue(typeof body[key] === 'string')
    parts[key] = body[key].trim().normalize('NFC')
    requireValue(parts[key].length > 0 && !/[\p{Cc}]/u.test(parts[key]), 400, '성과 이름을 입력해 주세요.')
  }
  const name = displayName(parts.familyName, parts.givenName)
  requireValue(name.length <= 60, 400, '전체 성명은 60자 이내로 입력해 주세요.')
  return { name, parts }
}
