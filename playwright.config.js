import { randomUUID } from 'node:crypto'
import { existsSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig } from '@playwright/test'

const port = Number(process.env.E2E_PORT || 4174)
const baseURL = `http://127.0.0.1:${port}`
const workspace = fileURLToPath(new URL('.', import.meta.url))
const dataFile = join(workspace, 'data', `e2e-${randomUUID()}.json`)
const chrome = join(process.env.ProgramFiles || 'C:/Program Files', 'Google/Chrome/Application/chrome.exe')
const channel = process.env.PLAYWRIGHT_CHANNEL
  || (process.platform === 'win32' && existsSync(chrome) ? 'chrome' : undefined)

process.once('exit', () => rmSync(dataFile, { force: true }))

export default defineConfig({
  testDir: './e2e',
  outputDir: join(workspace, 'test-results', `port-${port}`),
  timeout: 75_000,
  workers: 1,
  reporter: 'list',
  expect: { timeout: 10_000 },
  use: {
    browserName: 'chromium',
    channel,
    baseURL,
    actionTimeout: 12_000,
    navigationTimeout: 20_000,
    reducedMotion: 'reduce',
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'desktop', use: { viewport: { width: 1366, height: 900 } } },
    { name: 'mobile', use: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true } },
  ],
  webServer: {
    command: 'npm run build && node server/index.js',
    url: `${baseURL}/api/health`,
    timeout: 120_000,
    reuseExistingServer: false,
    env: {
      APP_URL: baseURL,
      APP_ORIGINS: '',
      PORT: String(port),
      NODE_ENV: 'production',
      SECURE_COOKIES: 'false',
      MONGODB_URI: '',
      GEMINI_API_KEY: '',
      SMTP_URL: '',
      DOUVOYAGE_DATA_FILE: dataFile,
      VITE_ROUTING_API_URL: '',
    },
  },
})
