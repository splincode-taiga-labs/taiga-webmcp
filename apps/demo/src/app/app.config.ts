import {type ApplicationConfig, provideExperimentalWebMcpTools} from '@angular/core';
import {provideExperimentalWebMcpForms} from '@angular/forms/signals';
import {
    provideRouter,
    withAutoCleanupInjectors,
    withHashLocation,
    type Routes,
} from '@angular/router';
import {
    TUI_DOC_DEFAULT_TABS,
    TUI_DOC_LOGO,
    TUI_DOC_PAGES,
    TUI_DOC_TITLE,
} from '@taiga-ui/addon-doc';
import {provideTaiga} from '@taiga-ui/core';
import {provideHighlightOptions} from 'ngx-highlightjs';

import {DemoState} from './demo-state';
import {
    FILTER_TOOL,
    MULTI_SELECTION_TOOL,
    PAGINATION_TOOL,
    READ_TEAM_OPTIONS_TOOL,
    READ_TOOL,
    SELECT_TOOL,
    SORT_TOOL,
} from './demo-tools';
import {DOC_PAGES} from './docs-navigation';

const routes: Routes = [
    {path: '', pathMatch: 'full', redirectTo: 'webmcp'},
    {
        path: 'webmcp',
        data: {title: 'WebMCP'},
        loadComponent: () => import('./webmcp.page').then((m) => m.WebMcpPage),
        children: [
            {
                path: 'API',
                loadComponent: () =>
                    import('./webmcp-tab.component').then((m) => m.WebMcpTab),
            },
            {
                path: 'Setup',
                loadComponent: () =>
                    import('./webmcp-tab.component').then((m) => m.WebMcpTab),
            },
        ],
    },
    {
        path: 'table-tools',
        data: {title: 'Table tools'},
        loadComponent: () => import('./table-tools.page').then((m) => m.TableToolsPage),
    },
    {
        path: 'multi-select',
        data: {title: 'MultiSelect'},
        providers: [
            DemoState,
            provideExperimentalWebMcpTools([MULTI_SELECTION_TOOL]),
            provideExperimentalWebMcpTools([READ_TEAM_OPTIONS_TOOL]),
        ],
        loadComponent: () => import('./multi-select.page').then((m) => m.MultiSelectPage),
    },
    {
        path: 'signal-forms',
        data: {title: 'Signal Forms'},
        loadComponent: () => import('./signal-forms.page').then((m) => m.SignalFormsPage),
    },
];

export const appConfig: ApplicationConfig = {
    providers: [
        provideRouter(routes, withHashLocation(), withAutoCleanupInjectors()),
        provideTaiga(),
        provideExperimentalWebMcpForms(),
        // Keep descriptors in separate providers for precise JSON Schema inference.
        provideExperimentalWebMcpTools([FILTER_TOOL]),
        provideExperimentalWebMcpTools([SELECT_TOOL]),
        provideExperimentalWebMcpTools([READ_TOOL]),
        provideExperimentalWebMcpTools([SORT_TOOL]),
        provideExperimentalWebMcpTools([PAGINATION_TOOL]),
        {
            provide: TUI_DOC_PAGES,
            useValue: DOC_PAGES,
        },
        {provide: TUI_DOC_TITLE, useValue: 'Taiga WebMCP · '},
        {provide: TUI_DOC_LOGO, useValue: 'assets/webmcp-logo.svg'},
        {provide: TUI_DOC_DEFAULT_TABS, useValue: ['Examples', 'API', 'Setup']},
        provideHighlightOptions({
            coreLibraryLoader: () => import('highlight.js/lib/core'),
            languages: {
                typescript: () => import('highlight.js/lib/languages/typescript'),
                html: () => import('highlight.js/lib/languages/xml'),
            },
        }),
    ],
};
