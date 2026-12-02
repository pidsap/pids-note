// Older accounts stored a single display name. Keep it until the member edits it.
export function nameParts(name, profile = {}) {
  if (profile.familyName && profile.givenName) return { familyName: profile.familyName, givenName: profile.givenName }
  const full = name.trim().normalize('NFC')
  const space = full.indexOf(' ')
  if (space > 0) return { familyName: full.slice(0, space), givenName: full.slice(space + 1).trim() }
  if (/^[가-힣]{2,}$/.test(full)) {
    const familyLength = /^(남궁|황보|제갈|선우|사공|독고|서문|동방)/.test(full) && full.length > 2 ? 2 : 1
    return { familyName: full.slice(0, familyLength), givenName: full.slice(familyLength) }
  }
  return { familyName: '', givenName: full }
}

export function displayName(familyName, givenName) {
  return /^[가-힣]+$/u.test(familyName) && /^[가-힣]+$/u.test(givenName)
    ? familyName + givenName : [familyName, givenName].filter(Boolean).join(' ')
}

export function avatarText(givenName) {
  return Array.from(givenName).slice(0, 3).join('')
}
