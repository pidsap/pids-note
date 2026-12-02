interface InstallPrompt extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{outcome:'accepted'|'dismissed'}>
}

let prompt: InstallPrompt | null = null
export function listenForInstall() {
  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault()
    prompt=event as InstallPrompt
    window.dispatchEvent(new Event('installavailability'))
  })
  window.addEventListener('appinstalled', () => {
    prompt=null
    window.dispatchEvent(new Event('installavailability'))
  })
}
export const canInstall = () => Boolean(prompt)
export async function requestInstallation() {
  const current=prompt
  prompt=null
  window.dispatchEvent(new Event('installavailability'))
  if(!current)return
  await current.prompt()
  return (await current.userChoice).outcome
}
