export interface TuiWebMcpResult {
    readonly content: ReadonlyArray<{readonly type: 'text'; readonly text: string}>;
    readonly isError?: boolean;
}

export interface TuiWebMcpFilterOptions {
    /** Unique within the current page. */
    readonly name: string;
    readonly description: string;
    /** Update the same UI state; honor the execution signal when doing asynchronous work. */
    readonly setQuery: (query: string, signal?: AbortSignal) => void | PromiseLike<void>;
    /** Maximum Unicode code points in the filter query (120 by default). */
    readonly maxLength?: number;
}

export interface TuiWebMcpSelectionOption {
    readonly id: string;
    readonly label: string;
}

export interface TuiWebMcpSelectionOptions {
    /** Unique within the current page. */
    readonly name: string;
    readonly description: string;
    /** Read allowed values when the tool executes, not at registration time. */
    readonly options: () => readonly TuiWebMcpSelectionOption[];
    readonly select: (id: string, signal?: AbortSignal) => void | PromiseLike<void>;
    /** Optional maximum Unicode code points in a supplied ID. */
    readonly maxIdLength?: number;
}

export interface TuiWebMcpReadOptions {
    readonly name: string;
    readonly description: string;
    /** Return an authorized JSON snapshot (or promise); honor the execution signal. */
    readonly read: (signal?: AbortSignal) => unknown;
    /** Optional maximum UTF-8 byte length of the serialized snapshot. */
    readonly maxBytes?: number;
}

export type TuiWebMcpSortDirection = 'asc' | 'desc';

export interface TuiWebMcpSortState {
    readonly column: string;
    readonly direction: TuiWebMcpSortDirection;
}

export interface TuiWebMcpSortOptions {
    readonly name: string;
    readonly description: string;
    /** Only explicitly approved columns may be exposed to agents. */
    readonly columns: readonly string[];
    readonly setSort: (
        sort: TuiWebMcpSortState,
        signal?: AbortSignal,
    ) => void | PromiseLike<void>;
}

export interface TuiWebMcpPaginationState {
    /** Zero-based page index, matching Taiga UI TablePagination. */
    readonly page: number;
    readonly size: number;
}

export interface TuiWebMcpPaginationOptions {
    readonly name: string;
    readonly description: string;
    readonly pageSizes: readonly number[];
    /** Read the filtered total on each invocation, never reuse stale bounds. */
    readonly getTotal: () => number;
    readonly setPagination: (
        pagination: TuiWebMcpPaginationState,
        signal?: AbortSignal,
    ) => void | PromiseLike<void>;
}

/** Configuration for an atomic selection of multiple stable IDs. */
export interface TuiWebMcpMultiSelectionOptions {
    readonly name: string;
    readonly description: string;
    /** Only choices currently authorized and available to the user. */
    readonly options: () => readonly TuiWebMcpSelectionOption[];
    /** Replaces the whole selection, including when ids is empty. */
    readonly select: (
        ids: readonly string[],
        signal?: AbortSignal,
    ) => void | PromiseLike<void>;
    /** Maximum number of selected items; defaults to 100. */
    readonly maxSelection?: number;
    /** Optional maximum Unicode code points per supplied ID. */
    readonly maxIdLength?: number;
}
