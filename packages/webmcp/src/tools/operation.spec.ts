import {describe, expect, it, vi} from 'vitest';

import {tuiWebMcpFilterTool} from './filter.tool';
import {tuiWebMcpMultiSelectionTool} from './multi-selection.tool';
import {tuiWebMcpPaginationTool} from './pagination.tool';
import {tuiWebMcpReadTool} from './read.tool';
import {tuiWebMcpSelectionTool} from './selection.tool';
import {tuiWebMcpSortTool} from './sort.tool';

describe('WebMCP callback completion', () => {
    const config = {name: 'tool', description: 'Tool'};
    const failure = {
        content: [{type: 'text', text: 'Tool operation failed'}],
        isError: true,
    };

    it('preserves synchronous execution for synchronous callbacks', () => {
        const setQuery = vi.fn();
        const tool = tuiWebMcpFilterTool({...config, setQuery});

        expect(tool.execute({query: 'Ada'})).toEqual({
            content: [{type: 'text', text: 'Filter updated'}],
        });
        expect(setQuery).toHaveBeenCalledExactlyOnceWith('Ada', undefined);
    });

    it('waits for all mutation callbacks before reporting success', async () => {
        let finish!: () => void;
        const pending = new Promise<void>((resolve) => {
            finish = resolve;
        });
        const mutate = vi.fn(() => pending);
        const options = () => [{id: 'one', label: 'One'}];
        const results = [
            tuiWebMcpFilterTool({...config, setQuery: mutate}).execute({query: 'Ada'}),
            tuiWebMcpSelectionTool({...config, options, select: mutate}).execute({
                id: 'one',
            }),
            tuiWebMcpMultiSelectionTool({...config, options, select: mutate}).execute({
                ids: ['one'],
            }),
            tuiWebMcpSortTool({...config, columns: ['name'], setSort: mutate}).execute({
                column: 'name',
                direction: 'asc',
            }),
            tuiWebMcpPaginationTool({
                ...config,
                pageSizes: [2],
                getTotal: () => 5,
                setPagination: mutate,
            }).execute({page: 0, size: 2}),
        ];
        if (!results.every((result) => result instanceof Promise)) {
            throw new Error('Expected every asynchronous operation to return a promise');
        }

        const completed = vi.fn();
        const all = Promise.all(results).then(completed);

        await Promise.resolve();
        expect(mutate).toHaveBeenCalledTimes(5);
        expect(completed).not.toHaveBeenCalled();

        finish();
        await all;
        expect(completed).toHaveBeenCalledWith(
            expect.arrayContaining([
                {content: [{type: 'text', text: 'Filter updated'}]},
                {content: [{type: 'text', text: 'Selected: One'}]},
                {content: [{type: 'text', text: 'Selected 1 items'}]},
                {content: [{type: 'text', text: 'Sorted by name (asc)'}]},
                {content: [{type: 'text', text: 'Showing page 0 (size 2; total 5)'}]},
            ]),
        );
    });

    it('reads a lazy PromiseLike callback once and waits for its completion', async () => {
        let release!: () => void;
        const pending = new Promise<void>((resolve) => {
            release = resolve;
        });
        const getThen = vi.fn(() => pending.then.bind(pending));
        const lazy = Object.defineProperty({} as PromiseLike<void>, 'then', {
            get: getThen,
        });
        const tool = tuiWebMcpFilterTool({...config, setQuery: () => lazy});
        const done = vi.fn();
        const result = Promise.resolve(tool.execute({query: 'Ada'})).then(done);

        await Promise.resolve();
        expect(done).not.toHaveBeenCalled();
        release();
        await result;
        expect(done).toHaveBeenCalledExactlyOnceWith({
            content: [{type: 'text', text: 'Filter updated'}],
        });
        expect(getThen).toHaveBeenCalledOnce();
    });

    it('awaits a proxied PromiseLike snapshot with a virtual then method', async () => {
        const pending = Promise.resolve({count: 2});
        const snapshot = new Proxy(
            {},
            {
                get: (_, key) =>
                    key === 'then' ? pending.then.bind(pending) : undefined,
            },
        );
        const tool = tuiWebMcpReadTool({...config, read: () => snapshot});

        expect(await tool.execute()).toEqual({
            content: [{type: 'text', text: '{"count":2}'}],
        });
    });

    it('sanitizes asynchronous rejections and synchronous throws', async () => {
        const reject = () => Promise.reject(new Error('private data'));
        const fail = () => {
            throw new Error('private data');
        };
        const options = () => [{id: 'one', label: 'One'}];

        for (const mutate of [reject, fail]) {
            const results = await Promise.all([
                tuiWebMcpFilterTool({...config, setQuery: mutate}).execute({
                    query: 'Ada',
                }),
                tuiWebMcpSelectionTool({...config, options, select: mutate}).execute({
                    id: 'one',
                }),
                tuiWebMcpMultiSelectionTool({...config, options, select: mutate}).execute(
                    {ids: ['one']},
                ),
                tuiWebMcpSortTool({
                    ...config,
                    columns: ['name'],
                    setSort: mutate,
                }).execute({
                    column: 'name',
                    direction: 'asc',
                }),
                tuiWebMcpPaginationTool({
                    ...config,
                    pageSizes: [2],
                    getTotal: () => 5,
                    setPagination: mutate,
                }).execute({page: 0, size: 2}),
            ]);

            expect(results).toEqual([failure, failure, failure, failure, failure]);
        }
    });

    it('rejects failing state readers before mutation', async () => {
        const mutate = vi.fn();
        const fail = () => {
            throw new Error('private data');
        };

        expect(
            await tuiWebMcpSelectionTool({
                ...config,
                options: fail,
                select: mutate,
            }).execute({id: 'one'}),
        ).toEqual(failure);
        expect(
            await tuiWebMcpMultiSelectionTool({
                ...config,
                options: fail,
                select: mutate,
            }).execute({
                ids: ['one'],
            }),
        ).toEqual(failure);
        expect(
            await tuiWebMcpPaginationTool({
                ...config,
                pageSizes: [2],
                getTotal: fail,
                setPagination: mutate,
            }).execute({page: 0, size: 2}),
        ).toEqual(failure);
        expect(mutate).not.toHaveBeenCalled();
    });

    it('serializes resolved snapshots and applies the same byte limit', async () => {
        const read = () => Promise.resolve({count: 2});
        const tool = tuiWebMcpReadTool({...config, read});
        const limited = tuiWebMcpReadTool({...config, read, maxBytes: 2});

        expect(await tool.execute()).toEqual({
            content: [{type: 'text', text: '{"count":2}'}],
        });
        expect(await limited.execute()).toEqual({
            content: [{type: 'text', text: 'Snapshot exceeds the configured byte limit'}],
            isError: true,
        });
        expect(
            await tuiWebMcpReadTool({
                ...config,
                read: () => Promise.reject(new Error('private data')),
            }).execute(),
        ).toEqual(failure);
    });
});
