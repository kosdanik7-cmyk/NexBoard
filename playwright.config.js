import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './tests/browser',
  timeout: 30_000,
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: { baseURL: 'http://127.0.0.1:4173', trace: 'retain-on-failure' },
  webServer: {
    // Browser and Web Vitals checks run against the optimized output rather
    // than Vite's on-demand development transformer.
    command: 'npm run build && npm run preview -- --host 127.0.0.1 --port 4173',
    url: 'http://127.0.0.1:4173',
    reuseExistingServer: false,
    timeout: 120_000,
    env: {
      ...process.env,
      VITE_BACKEND_PROVIDER: 'nexboard',
      VITE_ENABLE_NEW_AUTH: 'true',
      VITE_ENABLE_BASE44_FALLBACK: 'false',
      VITE_SUPABASE_URL: 'http://127.0.0.1:54321',
      VITE_SUPABASE_PUBLISHABLE_KEY: 'browser-test-publishable-key',
      VITE_API_URL: 'http://127.0.0.1:4173/api',
    },
  },
  projects: [
    { name: 'desktop-chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile-portrait', use: { ...devices['iPhone 13'] } },
    { name: 'mobile-landscape', use: { ...devices['iPhone 13 landscape'] } },
  ],
});
