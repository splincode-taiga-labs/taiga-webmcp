import {defineConfig, devices} from '@playwright/test';

import base from './playwright.config';

export default defineConfig({
    ...base,
    testDir: './tests/browser-compat',
    webServer: {
        command: 'npm run serve:demo',
        url: 'http://127.0.0.1:4173',
        reuseExistingServer: false,
        timeout: 30_000,
    },
    projects: [
        {
            name: 'firefox-native',
            testMatch: '**/native.pw.ts',
            use: {
                ...devices['Desktop Firefox'],
                launchOptions: {
                    firefoxUserPrefs: {
                        'dom.modelcontext.enabled': true,
                        'dom.modelcontext.testing.enabled': true,
                    },
                },
            },
        },
        {
            name: 'webkit-ui',
            testMatch: '**/ui.pw.ts',
            use: devices['Desktop Safari'],
        },
    ],
});
