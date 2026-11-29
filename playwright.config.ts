import { defineConfig, devices } from '@playwright/test'

const externalBaseUrl = process.env.PEERMAGE_E2E_BASE_URL
const baseURL = externalBaseUrl || 'http://127.0.0.1:3101'

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  retries: 0,
  reporter: 'list',
  use: {
    baseURL,
    ...devices['Desktop Chrome'],
    trace: 'retain-on-failure'
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: externalBaseUrl ? undefined : {
    command: 'npm run preview -- --host 127.0.0.1 --port 3101',
    url: baseURL,
    reuseExistingServer: false,
    timeout: 120_000
  }
})
