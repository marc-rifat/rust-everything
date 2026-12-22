import { defineConfig, devices } from '@playwright/test';

const LOCAL_URL = 'http://localhost:4201';
const useLocalStack = !process.env['BASE_URL'];

export const BASE_URL = process.env['BASE_URL'] ?? LOCAL_URL;

export default defineConfig({
  webServer: useLocalStack
    ? [
        {
          command: './gradlew bootRun',
          cwd: '../server',
          url: 'http://localhost:8081/api/config',
          reuseExistingServer: false,
          timeout: 300_000,
          env: {
            PORT: '8081',
            SPRING_DATASOURCE_URL: 'jdbc:h2:mem:e2e;DB_CLOSE_DELAY=-1',
            SPRING_DATASOURCE_USERNAME: 'sa',
            SPRING_DATASOURCE_PASSWORD: '',
            SPRING_JPA_HIBERNATE_DDL_AUTO: 'create-drop',
          },
        },
        {
          command: 'npx ng serve --port 4201 --proxy-config proxy.e2e.conf.json',
          cwd: '../client',
          url: LOCAL_URL,
          reuseExistingServer: false,
          timeout: 300_000,
        },
      ]
    : undefined,
  testDir: './tests',
  fullyParallel: true,
  forbidOnly: !!process.env['CI'],
  retries: process.env['CI'] ? 1 : 0,
  workers: process.env['CI'] ? undefined : 4,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: BASE_URL,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
    {
      name: 'firefox',
      use: { ...devices['Desktop Firefox'] },
    },
    {
      name: 'webkit',
      use: { ...devices['Desktop Safari'] },
    },
    // Mobile / tablet profiles. These are viewport + user-agent + touch
    // emulation running on the Chromium/WebKit engines above — not real
    // hardware. Popular devices, one phone and one tablet per engine.
    {
      name: 'mobile-chrome',
      use: { ...devices['Pixel 7'] },
    },
    {
      name: 'mobile-safari',
      use: { ...devices['iPhone 15'] },
    },
    {
      name: 'tablet-chrome',
      use: { ...devices['Galaxy Tab S4'] },
    },
    {
      name: 'tablet-safari',
      use: { ...devices['iPad Pro 11'] },
    },
  ],
});
