import { DemoProvider } from './DemoProvider'
import { ServerProvider } from './ServerProvider'
import { demoMode } from '../lib/api'
export { useAppStore } from './context'
export type { Session } from './context'
export const AppStoreProvider = demoMode ? DemoProvider : ServerProvider
