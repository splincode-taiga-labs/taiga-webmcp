import {env} from 'node:process';
import {defineConfig} from '@playwright/test';

const executablePath = env.WEBMCP_CHROMIUM_PATH;

export default defineConfig({
    testDir: 'tests',
    forbidOnly: true,
    retries: 0,
    reporter: [['list'], ['html', {open: 'never'}]],
    use: {
        baseURL: 'http://127.0.0.1:4174',
        reducedMotion: 'reduce',
        trace: 'retain-on-failure',
    },
    projects: [
        {
            name: 'chromium-native',
            testMatch: '**/native.pw.ts',
            use: {
                browserName: 'chromium',
                launchOptions: {executablePath, args: ['--enable-features=WebMCP']},
            },
        },
        {
            name: 'chromium-ui-only',
            testMatch: '**/ui-only.pw.ts',
            use: {
                browserName: 'chromium',
                launchOptions: {executablePath, args: ['--disable-features=WebMCP']},
            },
        },
    ],
    webServer: {
        command: 'npm run serve',
        url: 'http://127.0.0.1:4174',
        reuseExistingServer: false,
    },
});
