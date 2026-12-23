import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  testMatch: '**/*.spec.ts',
  use: { baseURL: 'http://localhost:48741', reducedMotion: 'reduce' },
  webServer: {
    command: 'pnpm preview',
    url: 'http://localhost:48741',
    reuseExistingServer: !process.env.CI
  }
});
