import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e',
  timeout: 45_000,
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: 'http://127.0.0.1:4173',
    trace: 'retain-on-failure',
    headless: true,
  },
  projects: [
    {
      name: 'desktop-chromium',
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1280, height: 800 },
      },
    },
    {
      name: 'mobile-chromium',
      use: {
        ...devices['Pixel 7'],
      },
    },
  ],
  webServer: [
    {
      command: 'node ../backend/tests/e2e/startE2eServer.js',
      url: 'http://127.0.0.1:5099/api/v1/public/services',
      reuseExistingServer: false,
      timeout: 60_000,
      env: {
        ...process.env,
        NODE_ENV: 'test',
        PORT: '5099',
        MONGODB_URI: 'mongodb://127.0.0.1:27017/dvld_e2e_placeholder',
        CORS_ORIGINS: 'http://127.0.0.1:4173,http://localhost:4173',
        JWT_ACCESS_SECRET:
          process.env.JWT_ACCESS_SECRET || 'dvld_e2e_test_access_secret_at_least_32_chars_long',
      },
    },
    {
      command: 'npx vite preview --outDir .tmp-e2e-dist --host 127.0.0.1 --port 4173',
      url: 'http://127.0.0.1:4173',
      reuseExistingServer: false,
      timeout: 60_000,
    },
  ],
});
