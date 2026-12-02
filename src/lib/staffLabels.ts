// Older notices keep their original author and audience values in storage.
export function staffLabel(author: string) {
  return author === '관리자' || author === '콘텐츠 관리자' ? '교직원' : author
}

export function audienceLabel(target: string) {
  return target === '관리자' ? '교직원만' : target
}
