import {
    Component,
    inject,
    EnvironmentInjector,
    runInInjectionContext,
    signal,
} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {TuiTable, TuiTablePagination} from '@taiga-ui/addon-table';
import {TuiButton, TuiInput} from '@taiga-ui/core';

import {DemoState} from './demo-state';
import {
    FILTER_TOOL,
    PAGINATION_TOOL,
    READ_TOOL,
    SELECT_TOOL,
    SORT_TOOL,
} from './demo-tools';
import {profileEmployeeSnapshot} from './table-profiling';

@Component({
    selector: 'app-webmcp-playground',
    imports: [FormsModule, TuiButton, TuiInput, TuiTable, TuiTablePagination],
    templateUrl: './playground.component.html',
})
export class WebMcpPlayground {
    private readonly injector = inject(EnvironmentInjector);
    protected readonly state = inject(DemoState);
    protected readonly filterInput = signal('Ada');
    protected readonly selectionInput = signal('emp-101');
    protected readonly sortColumn = signal('name');
    protected readonly sortDirection = signal<'asc' | 'desc'>('asc');
    protected readonly pageInput = signal(0);
    protected readonly sizeInput = signal(2);
    protected readonly pageSizes = [2, 4];
    protected readonly result = signal('Run a tool to see its response.');

    protected async filter(): Promise<void> {
        const response = await runInInjectionContext(this.injector, () =>
            FILTER_TOOL.execute({query: this.filterInput()}),
        );
        this.result.set(response.content[0]?.text ?? '');
    }

    protected async select(): Promise<void> {
        const response = await runInInjectionContext(this.injector, () =>
            SELECT_TOOL.execute({id: this.selectionInput()}),
        );
        this.result.set(response.content[0]?.text ?? '');
    }

    protected async sort(): Promise<void> {
        const response = await runInInjectionContext(this.injector, () =>
            SORT_TOOL.execute({
                column: this.sortColumn(),
                direction: this.sortDirection(),
            }),
        );
        this.result.set(response.content[0]?.text ?? '');
    }

    protected async paginate(): Promise<void> {
        const response = await runInInjectionContext(this.injector, () =>
            PAGINATION_TOOL.execute({page: this.pageInput(), size: this.sizeInput()}),
        );
        this.result.set(response.content[0]?.text ?? '');
    }

    protected profile(): void {
        this.result.set(profileEmployeeSnapshot(this.state));
    }

    protected async read(): Promise<void> {
        const response = await runInInjectionContext(this.injector, () =>
            READ_TOOL.execute(),
        );
        this.result.set(response.content[0]?.text ?? '');
    }
}
