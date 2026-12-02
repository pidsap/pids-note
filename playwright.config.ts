import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: './tests/ui',
  testMatch: '**/*.pw.ts',
  fullyParallel: true,
  workers: 3,
  timeout: 60000,
  use: { baseURL: 'http://127.0.0.1:4196', reducedMotion: 'reduce' },
  projects: [
    { name: 'chromium', use: { ...devices['Pixel 7'], browserName: 'chromium' } },
    { name: 'webkit', use: { ...devices['iPhone 13'], browserName: 'webkit' } },
  ],
  webServer: {
    command: 'npm run dev -- --host 127.0.0.1 --port 4196 --strictPort --bypass-lock',
    env: { VITE_DATA_MODE: 'local' },
    wait: { stdout: /Local:.*4196/ },
  },
})
