import {DOCUMENT} from '@angular/common';
import {Component, inject} from '@angular/core';
import {RouterOutlet} from '@angular/router';
import {TuiDocMain} from '@taiga-ui/addon-doc';

interface ModelContextHost {
    readonly modelContext?: {readonly registerTool?: unknown};
}

function hasWebMcpToolApi(document: Document & ModelContextHost): boolean {
    const navigator: (Navigator & ModelContextHost) | undefined =
        document.defaultView?.navigator;
    const context = document.modelContext ?? navigator?.modelContext;

    // Match Angular's document-first compatibility check without registering a tool.
    return typeof context?.registerTool === 'function';
}

@Component({
    selector: 'app-root',
    imports: [RouterOutlet, TuiDocMain],
    template: `
        <tui-doc-main>
            <p
                ngProjectAs="tuiDocHeader"
                class="demo-meta"
                role="status"
                aria-label="Browser WebMCP"
            >
                @if (hasBrowserWebMcp) {
                    Browser tool API available. Available tools depend on the active page.
                } @else {
                    Browser tools unavailable. You can still use this demo manually.
                }
            </p>
            <router-outlet />
        </tui-doc-main>
    `,
})
export class AppComponent {
    protected readonly hasBrowserWebMcp = hasWebMcpToolApi(inject(DOCUMENT));
}
