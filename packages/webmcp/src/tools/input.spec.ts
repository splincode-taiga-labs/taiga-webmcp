import {describe, expect, it, vi} from 'vitest';

import {tuiWebMcpFilterTool} from './filter.tool';
import {tuiWebMcpMultiSelectionTool} from './multi-selection.tool';
import {tuiWebMcpPaginationTool} from './pagination.tool';
import {tuiWebMcpReadTool} from './read.tool';
import {tuiWebMcpSelectionTool} from './selection.tool';
import {tuiWebMcpSortTool} from './sort.tool';

describe('WebMCP runtime input shapes', () => {
    const config = {name: 'tool', description: 'Tool'};

    it('rejects malformed or unexpected arguments before accessing application state', async () => {
        const mutate = vi.fn();
        const options = vi.fn(() => [{id: 'one', label: 'One'}]);
        const getTotal = vi.fn(() => 5);
        const tools = [
            {
                tool: tuiWebMcpFilterTool({...config, setQuery: mutate}),
                valid: {query: 'Ada'},
            },
            {
                tool: tuiWebMcpSelectionTool({...config, options, select: mutate}),
                valid: {id: 'one'},
            },
            {
                tool: tuiWebMcpMultiSelectionTool({...config, options, select: mutate}),
                valid: {ids: ['one']},
            },
            {
                tool: tuiWebMcpSortTool({...config, columns: ['name'], setSort: mutate}),
                valid: {column: 'name', direction: 'asc'},
            },
            {
                tool: tuiWebMcpPaginationTool({
                    ...config,
                    pageSizes: [2],
                    getTotal,
                    setPagination: mutate,
                }),
                valid: {page: 0, size: 2},
            },
        ];

        for (const {tool, valid} of tools) {
            for (const input of [
                null,
                undefined,
                42,
                'text',
                [],
                {},
                {...valid, unexpected: true},
                Object.assign([], valid),
            ]) {
                expect(await tool.execute(input)).toEqual({
                    content: [{type: 'text', text: 'Invalid tool arguments'}],
                    isError: true,
                });
            }
        }

        expect(mutate).not.toHaveBeenCalled();
        expect(options).not.toHaveBeenCalled();
        expect(getTotal).not.toHaveBeenCalled();

        for (const {tool, valid} of tools) {
            expect((await tool.execute(valid)).isError).toBeUndefined();
        }

        expect(mutate).toHaveBeenCalledTimes(tools.length);
    });

    it('rejects accessors without evaluating the getter', async () => {
        const setQuery = vi.fn();
        const getQuery = vi.fn(() => 'Ada');
        const filter = tuiWebMcpFilterTool({...config, setQuery});
        const accessor = Object.defineProperty({}, 'query', {
            enumerable: true,
            get: getQuery,
        });

        expect((await filter.execute(accessor)).isError).toBe(true);
        expect(getQuery).not.toHaveBeenCalled();
        expect(setQuery).not.toHaveBeenCalled();
    });

    it('uses validated data descriptors instead of invoking proxy reads', () => {
        const setQuery = vi.fn();
        const get = vi.fn(() => 'different query');
        const filter = tuiWebMcpFilterTool({...config, setQuery});
        const args = new Proxy({query: 'Ada'}, {get});

        expect(filter.execute(args)).toEqual({
            content: [{type: 'text', text: 'Filter updated'}],
        });
        expect(get).not.toHaveBeenCalled();
        expect(setQuery).toHaveBeenCalledExactlyOnceWith('Ada', undefined);
    });

    it('uses the actual array length when validating a proxied selection', () => {
        const select = vi.fn();
        const options = vi.fn(() => [
            {id: 'one', label: 'One'},
            {id: 'two', label: 'Two'},
        ]);
        const tool = tuiWebMcpMultiSelectionTool({
            ...config,
            maxSelection: 1,
            options,
            select,
        });
        const ids = new Proxy(['one', 'two'], {
            get: (target, key, receiver): unknown =>
                key === 'length' ? 1 : Reflect.get(target, key, receiver),
        });

        expect(tool.execute({ids})).toEqual({
            content: [{type: 'text', text: 'Invalid selection IDs'}],
            isError: true,
        });
        expect(options).not.toHaveBeenCalled();
        expect(select).not.toHaveBeenCalled();
    });

    it('rejects hidden and symbol keys before executing callbacks', async () => {
        const setQuery = vi.fn();
        const read = vi.fn(() => ({count: 1}));
        const filter = tuiWebMcpFilterTool({...config, setQuery});
        const snapshot = tuiWebMcpReadTool({...config, read});
        const hidden = Object.defineProperty({query: 'Ada'}, 'unexpected', {
            value: true,
        });
        const symbol = {query: 'Ada', [Symbol('unexpected')]: true};
        const hiddenQuery = Object.defineProperty({}, 'query', {value: 'Ada'});

        for (const input of [hidden, symbol, hiddenQuery]) {
            expect((await filter.execute(input)).isError).toBe(true);
        }

        expect(
            (await snapshot.execute(Object.defineProperty({}, 'hidden', {value: 1})))
                .isError,
        ).toBe(true);
        expect(setQuery).not.toHaveBeenCalled();
        expect(read).not.toHaveBeenCalled();
    });

    it('accepts frozen and null-prototype data objects', async () => {
        const setQuery = vi.fn();
        const filter = tuiWebMcpFilterTool({...config, setQuery});
        const query = Object.assign(Object.create(null) as object, {query: 'Ada'});

        expect((await filter.execute(query)).isError).toBeUndefined();
        expect(
            (await filter.execute(Object.freeze({query: 'Grace'}))).isError,
        ).toBeUndefined();
        expect(setQuery).toHaveBeenNthCalledWith(1, 'Ada', undefined);
        expect(setQuery).toHaveBeenNthCalledWith(2, 'Grace', undefined);
    });

    it('rejects missing required fields with the correct key count', async () => {
        const setSort = vi.fn();
        const tool = tuiWebMcpSortTool({...config, columns: ['name'], setSort});

        expect((await tool.execute({column: 'name', unexpected: 'asc'})).isError).toBe(
            true,
        );
        expect(setSort).not.toHaveBeenCalled();
    });

    it('rejects unexpected read arguments before reading', async () => {
        const read = vi.fn(() => ({count: 1}));
        const tool = tuiWebMcpReadTool({...config, read});

        for (const input of [null, [], 42, 'text', {unexpected: true}, new Date()]) {
            expect((await tool.execute(input)).isError).toBe(true);
        }

        expect(read).not.toHaveBeenCalled();
        expect((await tool.execute()).isError).toBeUndefined();
        expect((await tool.execute({})).isError).toBeUndefined();
        expect(read).toHaveBeenCalledTimes(2);
    });

    it('uses the bounded indexed values of a direct multiselection array, not its iterator', async () => {
        const select = vi.fn();
        const options = vi.fn(() => [
            {id: 'one', label: 'One'},
            {id: 'two', label: 'Two'},
        ]);
        const tool = tuiWebMcpMultiSelectionTool({
            ...config,
            maxSelection: 1,
            options,
            select,
        });
        const ids = ['one'];
        const iterator = vi.fn(function* () {
            yield 'one';
            yield 'two';
        });

        Object.defineProperty(ids, Symbol.iterator, {value: iterator});

        expect((await tool.execute({ids})).isError).toBeUndefined();
        expect(select).toHaveBeenCalledExactlyOnceWith(['one'], undefined);
        expect(iterator).not.toHaveBeenCalled();
    });

    it('rejects holes and accessor elements before reading options or mutating state', async () => {
        const select = vi.fn();
        const options = vi.fn(() => [{id: 'one', label: 'One'}]);
        const tool = tuiWebMcpMultiSelectionTool({...config, options, select});
        const inherited = new Array<string>(1);
        const prototype = Object.create(Array.prototype, {0: {value: 'one'}}) as object;
        const accessor = ['one'];
        const getId = vi.fn(() => 'one');

        Object.setPrototypeOf(inherited, prototype);
        Object.defineProperty(accessor, 0, {get: getId});

        for (const ids of [new Array<string>(1), inherited, accessor]) {
            expect((await tool.execute({ids})).isError).toBe(true);
        }

        expect(getId).not.toHaveBeenCalled();
        expect(options).not.toHaveBeenCalled();
        expect(select).not.toHaveBeenCalled();
        expect(
            (await tool.execute({ids: Object.freeze(['one'])})).isError,
        ).toBeUndefined();
        expect(select).toHaveBeenCalledExactlyOnceWith(['one'], undefined);
    });

    it('counts Unicode code points consistently with the filter JSON Schema', async () => {
        const setQuery = vi.fn();
        const tool = tuiWebMcpFilterTool({...config, maxLength: 1, setQuery});

        expect((await tool.execute({query: '🙂'})).isError).toBeUndefined();
        expect((await tool.execute({query: '🙂a'})).isError).toBe(true);
        expect(setQuery).toHaveBeenCalledExactlyOnceWith('🙂', undefined);
    });
});
