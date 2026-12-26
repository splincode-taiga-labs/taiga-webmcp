import {
    Component,
    Injectable,
    computed,
    inject,
    provideExperimentalWebMcpTools,
    signal,
} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {TuiTable, TuiTablePagination} from '@taiga-ui/addon-table';
import {TuiInput} from '@taiga-ui/core';
import {
    type TuiWebMcpPaginationState,
    type TuiWebMcpSortDirection,
    tuiWebMcpFilterTool,
    tuiWebMcpPaginationTool,
    tuiWebMcpReadTool,
    tuiWebMcpSortTool,
} from '@taiga-ui-labs/webmcp';

const RECORDS = [
    {id: 'bruno', name: 'Bruno', team: 'Design', role: 'Designer'},
    {id: 'clara', name: 'Clara', team: 'Platform', role: 'Developer'},
    {id: 'daria', name: 'Daria', team: 'Design', role: 'Designer'},
    {id: 'elias', name: 'Elias', team: 'Platform', role: 'Reviewer'},
    {id: 'farah', name: 'Farah', team: 'Design', role: 'Reviewer'},
    {id: 'ada', name: 'Ada', team: 'Platform', role: 'Developer'},
];

const PAGE_SIZES = [2, 4];

@Injectable()
class TableState {
    readonly query = signal('');
    readonly direction = signal<TuiWebMcpSortDirection>('asc');
    readonly pagination = signal<TuiWebMcpPaginationState>({page: 0, size: 2});
    readonly matching = computed(() => {
        const term = this.query().trim().toLowerCase();
        const records = RECORDS.filter(({name, team}) =>
            `${name} ${team}`.toLowerCase().includes(term),
        );
        const order = this.direction() === 'asc' ? 1 : -1;
        return records.sort(
            (left, right) => order * left.name.localeCompare(right.name, 'en'),
        );
    });
    readonly visible = computed(() => {
        const {page, size} = this.pagination();
        return this.matching().slice(page * size, (page + 1) * size);
    });

    setQuery(query: string): void {
        this.query.set(query);
        this.pagination.update(({size}) => ({page: 0, size}));
    }

    setDirection(direction: TuiWebMcpSortDirection): void {
        this.direction.set(direction);
        this.pagination.update(({size}) => ({page: 0, size}));
    }
}

const filter = tuiWebMcpFilterTool({
    name: 'filterRecords',
    description: 'Filter the fictional example records by name or team.',
    setQuery: (query) => inject(TableState).setQuery(query),
});

const sort = tuiWebMcpSortTool({
    name: 'sortRecords',
    description: 'Sort fictional example records by name.',
    columns: ['name'],
    setSort: ({direction}) => inject(TableState).setDirection(direction),
});

const page = tuiWebMcpPaginationTool({
    name: 'paginateRecords',
    description: 'Choose a page of fictional example records.',
    pageSizes: PAGE_SIZES,
    getTotal: () => inject(TableState).matching().length,
    setPagination: (value) => inject(TableState).pagination.set(value),
});

const read = tuiWebMcpReadTool({
    name: 'readRecords',
    description: 'Read visible fictional record IDs and table state only.',
    read: () => {
        const state = inject(TableState);
        return {
            query: state.query(),
            direction: state.direction(),
            ...state.pagination(),
            total: state.matching().length,
            ids: state.visible().map(({id}) => id),
        };
    },
});

export const TABLE_PROVIDERS = [
    TableState,
    provideExperimentalWebMcpTools([filter]),
    provideExperimentalWebMcpTools([sort]),
    provideExperimentalWebMcpTools([page]),
    provideExperimentalWebMcpTools([read]),
];

@Component({
    selector: 'app-records-table',
    imports: [FormsModule, TuiInput, TuiTable, TuiTablePagination],
    template: `
        <h1>Records</h1>
        <label for="records-filter">Filter records</label>
        <tui-textfield>
            <input
                id="records-filter"
                tuiInput
                [ngModel]="state.query()"
                (ngModelChange)="state.setQuery($event)"
            />
        </tui-textfield>
        <table
            tuiTable
            aria-label="Fictional records"
        >
            <thead>
                <tr>
                    <th
                        tuiTh
                        [attr.aria-sort]="
                            state.direction() === 'asc' ? 'ascending' : 'descending'
                        "
                    >
                        <button
                            type="button"
                            (click)="
                                state.setDirection(
                                    state.direction() === 'asc' ? 'desc' : 'asc'
                                )
                            "
                        >
                            Sort by name
                        </button>
                    </th>
                    <th tuiTh>Team</th>
                    <th tuiTh>Role</th>
                </tr>
            </thead>
            <tbody tuiTbody>
                @for (record of state.visible(); track record.id) {
                    <tr>
                        <td tuiTd>{{ record.name }}</td>
                        <td tuiTd>{{ record.team }}</td>
                        <td tuiTd>{{ record.role }}</td>
                    </tr>
                }
            </tbody>
        </table>
        <tui-table-pagination
            data-testid="records-pagination"
            [page]="state.pagination().page"
            [size]="state.pagination().size"
            [items]="pageSizes"
            [total]="state.matching().length"
            (paginationChange)="state.pagination.set($event)"
        />
    `,
})
export class RecordsTable {
    protected readonly state = inject(TableState);
    protected readonly pageSizes = PAGE_SIZES;
}
