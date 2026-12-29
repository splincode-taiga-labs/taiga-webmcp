import {describe, expect, it, vi} from 'vitest';

import {tuiWebMcpFilterTool} from './filter.tool';
import {tuiWebMcpPaginationTool} from './pagination.tool';
import {tuiWebMcpSortTool} from './sort.tool';
import {tuiWebMcpReadTool} from './read.tool';
import {tuiWebMcpSelectionTool} from './selection.tool';
import {tuiWebMcpMultiSelectionTool} from './multi-selection.tool';

describe('WebMCP tools', () => {
    it('updates the application filter state', async () => {
        const setQuery = vi.fn();
        const tool = tuiWebMcpFilterTool({
            name: 'filter',
            description: 'Filter',
            setQuery,
        });

        expect((await tool.execute({query: 'Ada'})).isError).toBeUndefined();
        expect(setQuery).toHaveBeenCalledWith('Ada', undefined);
    });

    it('rejects non-string and excessive input before mutation', async () => {
        const setQuery = vi.fn();
        const tool = tuiWebMcpFilterTool({
            name: 'filter',
            description: 'Filter',
            maxLength: 3,
            setQuery,
        });

        expect((await tool.execute({query: 5})).isError).toBe(true);
        expect((await tool.execute({query: 'abcd'})).isError).toBe(true);
        expect(setQuery).not.toHaveBeenCalled();
    });

    it('counts Unicode code points and preserves filter text at the limit', async () => {
        const setQuery = vi.fn();
        const tool = tuiWebMcpFilterTool({
            name: 'filter',
            description: 'Filter',
            maxLength: 3,
            setQuery,
        });

        expect((await tool.execute({query: '😀🚀🌱'})).isError).toBeUndefined();
        expect((await tool.execute({query: '😀abc'})).isError).toBe(true);
        expect((await tool.execute({query: '😀'.repeat(1000)})).isError).toBe(true);
        expect(setQuery).toHaveBeenCalledExactlyOnceWith('😀🚀🌱', undefined);
    });

    it('rejects invalid maxLength options', () => {
        expect(() =>
            tuiWebMcpFilterTool({
                name: 'x',
                description: 'x',
                maxLength: 0,
                setQuery: vi.fn(),
            }),
        ).toThrow(RangeError);
    });

    it('only selects an allowed stable ID and refreshes options each invocation', async () => {
        const select = vi.fn();
        let values = [{id: '1', label: 'Ada'}];
        const tool = tuiWebMcpSelectionTool({
            name: 'select',
            description: 'Select',
            options: () => values,
            select,
        });

        expect((await tool.execute({id: '2'})).isError).toBe(true);
        values = [{id: '2', label: 'Grace'}];
        expect((await tool.execute({id: '2'})).content[0]?.text).toBe('Selected: Grace');
        expect(select).toHaveBeenCalledExactlyOnceWith('2', undefined);
    });

    it('rejects empty or ambiguous single selections without mutation', async () => {
        const select = vi.fn();
        const tool = tuiWebMcpSelectionTool({
            name: 'select',
            description: 'Select',
            options: () => [
                {id: '', label: 'Empty'},
                {id: 'one', label: 'First'},
                {id: 'one', label: 'Duplicate'},
                {id: 'two', label: 'Valid'},
            ],
            select,
        });

        expect((await tool.execute({id: ''})).isError).toBe(true);
        expect((await tool.execute({id: 'one'})).isError).toBe(true);
        expect(select).not.toHaveBeenCalled();
        expect((await tool.execute({id: 'two'})).isError).toBeUndefined();
        expect(select).toHaveBeenCalledExactlyOnceWith('two', undefined);
    });

    it('bounds single-select IDs before consulting the host', async () => {
        const select = vi.fn();
        const options = vi.fn(() => [
            {id: '🧪é', label: 'Allowed'},
            {id: '🧪éx', label: 'Over the limit'},
        ]);
        const tool = tuiWebMcpSelectionTool({
            name: 'select',
            description: 'Select',
            maxIdLength: 2,
            options,
            select,
        });

        expect((await tool.execute({id: '🧪éx'})).isError).toBe(true);
        expect(options).not.toHaveBeenCalled();
        expect(select).not.toHaveBeenCalled();
        expect(tool.inputSchema.properties.id).toMatchObject({maxLength: 2});
        expect((await tool.execute({id: '🧪é'})).isError).toBeUndefined();
        expect(select).toHaveBeenCalledExactlyOnceWith('🧪é', undefined);
    });

    it('rejects a mixed batch containing an oversized ID before consulting the host', async () => {
        const select = vi.fn();
        const options = vi.fn(() => [
            {id: '🧪', label: 'Allowed'},
            {id: '🧪x', label: 'Over the limit'},
        ]);
        const tool = tuiWebMcpMultiSelectionTool({
            name: 'select',
            description: 'Select',
            maxIdLength: 1,
            options,
            select,
        });

        expect((await tool.execute({ids: ['🧪', '🧪x']})).isError).toBe(true);
        expect(options).not.toHaveBeenCalled();
        expect(select).not.toHaveBeenCalled();
        expect(tool.inputSchema.properties.ids.items).toMatchObject({maxLength: 1});
        expect((await tool.execute({ids: ['🧪']})).isError).toBeUndefined();
        expect(select).toHaveBeenCalledExactlyOnceWith(['🧪'], undefined);
    });

    it('rejects invalid ID limits for both selection helpers', () => {
        for (const factory of [tuiWebMcpSelectionTool, tuiWebMcpMultiSelectionTool]) {
            for (const maxIdLength of [
                0,
                -1,
                1.5,
                Infinity,
                Number.MAX_SAFE_INTEGER + 1,
            ]) {
                expect(() =>
                    factory({
                        name: 'select',
                        description: 'Select',
                        options: () => [],
                        select: vi.fn(),
                        maxIdLength,
                    }),
                ).toThrow(RangeError);
            }
        }
    });

    it('selects several approved stable IDs atomically and preserves input order', async () => {
        const select = vi.fn();
        const tool = tuiWebMcpMultiSelectionTool({
            name: 'selectTeams',
            description: 'Select teams',
            options: () => [
                {id: 'team-platform', label: 'Platform'},
                {id: 'team-design', label: 'Design Systems'},
            ],
            select,
            maxSelection: 2,
        });

        expect(tool.inputSchema.properties.ids).toMatchObject({
            type: 'array',
            items: {type: 'string', minLength: 1},
            uniqueItems: true,
            maxItems: 2,
        });
        expect(
            (await tool.execute({ids: ['team-design', 'team-platform']})).isError,
        ).toBeUndefined();
        expect(select).toHaveBeenCalledExactlyOnceWith(
            ['team-design', 'team-platform'],
            undefined,
        );
        expect((await tool.execute({ids: []})).isError).toBeUndefined();
        expect(select).toHaveBeenLastCalledWith([], undefined);
    });

    it('rejects invalid multi-selections without mutation', async () => {
        const select = vi.fn();
        const tool = tuiWebMcpMultiSelectionTool({
            name: 'selectTeams',
            description: 'Select teams',
            options: () => [{id: 'team-platform', label: 'Platform'}],
            select,
            maxSelection: 1,
        });

        for (const ids of [
            null,
            'team-platform',
            [42],
            ['team-platform', 42],
            ['team-platform', 'team-platform'],
            ['unknown'],
            ['team-platform', 'unknown'],
        ]) {
            expect((await tool.execute({ids})).isError).toBe(true);
        }
        expect(select).not.toHaveBeenCalled();
    });

    it('never partially applies an allowed and a disallowed ID', async () => {
        const select = vi.fn();
        const tool = tuiWebMcpMultiSelectionTool({
            name: 'choose',
            description: 'Choose',
            options: () => [{id: 'one', label: 'One'}],
            select,
            maxSelection: 2,
        });

        expect((await tool.execute({ids: ['one', 'unavailable']})).isError).toBe(true);
        expect(select).not.toHaveBeenCalled();
    });

    it('checks fresh available options on every invocation', async () => {
        const select = vi.fn();
        let options = [{id: 'one', label: 'One'}];
        const tool = tuiWebMcpMultiSelectionTool({
            name: 'choose',
            description: 'Choose',
            options: () => options,
            select,
        });

        expect((await tool.execute({ids: ['one']})).isError).toBeUndefined();
        options = [{id: 'two', label: 'Two'}];
        expect((await tool.execute({ids: ['one']})).isError).toBe(true);
        expect((await tool.execute({ids: ['two']})).isError).toBeUndefined();
        expect(select).toHaveBeenCalledTimes(2);
    });

    it('rejects ambiguous allowed options and invalid limits', async () => {
        const select = vi.fn();
        const tool = tuiWebMcpMultiSelectionTool({
            name: 'choose',
            description: 'Choose',
            options: () => [
                {id: 'one', label: 'First'},
                {id: 'one', label: 'Duplicate'},
            ],
            select,
        });
        expect((await tool.execute({ids: ['one']})).isError).toBe(true);
        expect(select).not.toHaveBeenCalled();

        for (const maxSelection of [-1, 0, 1.5, Number.POSITIVE_INFINITY]) {
            expect(() =>
                tuiWebMcpMultiSelectionTool({
                    name: 'choose',
                    description: 'Choose',
                    options: () => [],
                    select,
                    maxSelection,
                }),
            ).toThrow(RangeError);
        }
    });

    it('returns only an application-approved snapshot', async () => {
        const read = vi.fn(() => ({count: 2}));
        const tool = tuiWebMcpReadTool({name: 'read', description: 'Read', read});

        expect((await tool.execute()).content[0]?.text).toBe('{"count":2}');
        expect(read).toHaveBeenCalledOnce();
    });

    it('reports unserializable snapshots without exposing serialization errors', async () => {
        const circular: {self?: unknown} = {};
        circular.self = circular;

        for (const value of [undefined, 1n, circular]) {
            const tool = tuiWebMcpReadTool({
                name: 'read',
                description: 'Read',
                read: () => value,
            });

            expect(await tool.execute()).toEqual({
                content: [{type: 'text', text: 'Snapshot is not JSON serializable'}],
                isError: true,
            });
        }
    });

    it('serializes an explicit null snapshot', async () => {
        const tool = tuiWebMcpReadTool({
            name: 'read',
            description: 'Read',
            read: () => null,
        });

        expect(await tool.execute()).toEqual({content: [{type: 'text', text: 'null'}]});
    });

    it('allows snapshots at the UTF-8 byte limit', async () => {
        const tool = tuiWebMcpReadTool({
            name: 'read',
            description: 'Read',
            read: () => '🙂',
            maxBytes: 6,
        });

        expect(await tool.execute()).toEqual({content: [{type: 'text', text: '"🙂"'}]});
    });

    it('rejects oversized snapshots without returning partial data', async () => {
        const tool = tuiWebMcpReadTool({
            name: 'read',
            description: 'Read',
            read: () => '🙂',
            maxBytes: 5,
        });

        expect(await tool.execute()).toEqual({
            content: [{type: 'text', text: 'Snapshot exceeds the configured byte limit'}],
            isError: true,
        });
    });

    it('rejects invalid snapshot byte limits at registration', () => {
        const config = {name: 'read', description: 'Read', read: () => null};

        for (const maxBytes of [0, -1, 1.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
            expect(() => tuiWebMcpReadTool({...config, maxBytes})).toThrow(
                'maxBytes must be a positive safe integer',
            );
        }
    });

    it('sorts only whitelisted columns in supported directions', async () => {
        const setSort = vi.fn();
        const tool = tuiWebMcpSortTool({
            name: 'sort',
            description: 'Sort employees',
            columns: ['name', 'team'],
            setSort,
        });

        expect(
            (await tool.execute({column: 'name', direction: 'desc'})).isError,
        ).toBeUndefined();
        expect(setSort).toHaveBeenCalledExactlyOnceWith(
            {column: 'name', direction: 'desc'},
            undefined,
        );
        expect((await tool.execute({column: 'salary', direction: 'asc'})).isError).toBe(
            true,
        );
        expect((await tool.execute({column: 'name', direction: 'up'})).isError).toBe(
            true,
        );
        expect((await tool.execute({column: null, direction: 'asc'})).isError).toBe(true);
        expect(setSort).toHaveBeenCalledTimes(1);
    });

    it('keeps configured sort columns when presentation trims the schema enum', async () => {
        const setSort = vi.fn();
        const tool = tuiWebMcpSortTool({
            name: 'sort',
            description: 'Sort employees',
            columns: ['name', 'team'],
            setSort,
        });

        tool.inputSchema.properties.column.enum.pop();

        await tool.execute({column: 'team', direction: 'asc'});
        expect(setSort).toHaveBeenCalledExactlyOnceWith(
            {column: 'team', direction: 'asc'},
            undefined,
        );
    });

    it('rejects empty or ambiguous sorting allowlists', () => {
        const config = {name: 'sort', description: 'Sort', setSort: vi.fn()};
        expect(() => tuiWebMcpSortTool({...config, columns: []})).toThrow();
        expect(() => tuiWebMcpSortTool({...config, columns: ['name', 'name']})).toThrow();
    });

    it('rejects non-string columns from runtime configuration before registration', () => {
        const config = {name: 'sort', description: 'Sort', setSort: vi.fn()};

        for (const columns of [[42], ['name', true], ['name', {}]]) {
            expect(() =>
                tuiWebMcpSortTool({...config, columns: columns as string[]}),
            ).toThrow('columns must contain unique, non-empty names');
        }

        expect(config.setSort).not.toHaveBeenCalled();
    });

    it('navigates zero-based pages with allowed sizes', async () => {
        const setPagination = vi.fn();
        const tool = tuiWebMcpPaginationTool({
            name: 'paginate',
            description: 'Change page',
            pageSizes: [2, 4],
            getTotal: () => 5,
            setPagination,
        });

        expect((await tool.execute({page: 2, size: 2})).isError).toBeUndefined();
        expect(setPagination).toHaveBeenCalledExactlyOnceWith(
            {page: 2, size: 2},
            undefined,
        );
        expect((await tool.execute({page: -1, size: 2})).isError).toBe(true);
        expect((await tool.execute({page: 1.5, size: 2})).isError).toBe(true);
        expect((await tool.execute({page: 0, size: 3})).isError).toBe(true);
        expect((await tool.execute({page: 3, size: 2})).isError).toBe(true);
        expect((await tool.execute({page: 1, size: NaN})).isError).toBe(true);
        expect(setPagination).toHaveBeenCalledTimes(1);
    });

    it('keeps configured page sizes when presentation trims the schema enum', async () => {
        const setPagination = vi.fn();
        const tool = tuiWebMcpPaginationTool({
            name: 'paginate',
            description: 'Change page',
            pageSizes: [2, 4],
            getTotal: () => 5,
            setPagination,
        });

        tool.inputSchema.properties.size.enum.pop();

        await tool.execute({page: 0, size: 4});
        expect(setPagination).toHaveBeenCalledExactlyOnceWith(
            {page: 0, size: 4},
            undefined,
        );
    });

    it('uses fresh totals and permits page 0 of an empty result', async () => {
        let total = 0;
        const setPagination = vi.fn();
        const tool = tuiWebMcpPaginationTool({
            name: 'paginate',
            description: 'Change page',
            pageSizes: [2],
            getTotal: () => total,
            setPagination,
        });

        expect((await tool.execute({page: 0, size: 2})).isError).toBeUndefined();
        expect((await tool.execute({page: 1, size: 2})).isError).toBe(true);
        total = 5;
        expect((await tool.execute({page: 2, size: 2})).isError).toBeUndefined();
        total = -1;
        expect((await tool.execute({page: 0, size: 2})).isError).toBe(true);
        expect(setPagination).toHaveBeenCalledTimes(2);
    });

    it('advertises the safe integer limit for page indices', async () => {
        const setPagination = vi.fn();
        const tool = tuiWebMcpPaginationTool({
            name: 'paginate',
            description: 'Change page',
            pageSizes: [1],
            getTotal: () => Number.MAX_SAFE_INTEGER,
            setPagination,
        });

        expect(tool.inputSchema.properties.page).toEqual({
            type: 'integer',
            minimum: 0,
            maximum: Number.MAX_SAFE_INTEGER,
        });
        expect(
            (await tool.execute({page: Number.MAX_SAFE_INTEGER - 1, size: 1})).isError,
        ).toBeUndefined();
        expect(
            (await tool.execute({page: Number.MAX_SAFE_INTEGER + 1, size: 1})).isError,
        ).toBe(true);
        expect(setPagination).toHaveBeenCalledExactlyOnceWith(
            {page: Number.MAX_SAFE_INTEGER - 1, size: 1},
            undefined,
        );
    });

    it('rejects invalid pagination configuration', () => {
        const config = {
            name: 'paginate',
            description: 'Change page',
            getTotal: () => 0,
            setPagination: vi.fn(),
        };
        expect(() => tuiWebMcpPaginationTool({...config, pageSizes: []})).toThrow();
        expect(() => tuiWebMcpPaginationTool({...config, pageSizes: [2, 2]})).toThrow();
        expect(() => tuiWebMcpPaginationTool({...config, pageSizes: [0]})).toThrow();
        expect(() => tuiWebMcpPaginationTool({...config, pageSizes: [1.5]})).toThrow();
    });
});
