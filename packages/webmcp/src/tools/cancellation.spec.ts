import {describe, expect, it, vi} from 'vitest';

import {tuiWebMcpFilterTool} from './filter.tool';
import {tuiWebMcpMultiSelectionTool} from './multi-selection.tool';
import {tuiWebMcpPaginationTool} from './pagination.tool';
import {tuiWebMcpReadTool} from './read.tool';
import {tuiWebMcpSelectionTool} from './selection.tool';
import {tuiWebMcpSortTool} from './sort.tool';

describe('WebMCP execution cancellation', () => {
    const config = {name: 'tool', description: 'Tool'};
    const canceled = {
        content: [{type: 'text', text: 'Tool operation canceled'}],
        isError: true,
    };

    it('does not access state or invoke callbacks after cancellation', () => {
        const controller = new AbortController();
        controller.abort('private reason');
        const client = {signal: controller.signal};
        const mutate = vi.fn();
        const options = vi.fn(() => [{id: 'one', label: 'One'}]);
        const getTotal = vi.fn(() => 5);
        const read = vi.fn(() => ({count: 1}));

        const results = [
            tuiWebMcpFilterTool({...config, setQuery: mutate}).execute(
                {query: 'Ada'},
                client,
            ),
            tuiWebMcpSelectionTool({...config, options, select: mutate}).execute(
                {id: 'one'},
                client,
            ),
            tuiWebMcpMultiSelectionTool({...config, options, select: mutate}).execute(
                {ids: ['one']},
                client,
            ),
            tuiWebMcpSortTool({...config, columns: ['name'], setSort: mutate}).execute(
                {column: 'name', direction: 'asc'},
                client,
            ),
            tuiWebMcpPaginationTool({
                ...config,
                pageSizes: [2],
                getTotal,
                setPagination: mutate,
            }).execute({page: 0, size: 2}, client),
            tuiWebMcpReadTool({...config, read}).execute({}, client),
        ];

        expect(results).toEqual([
            canceled,
            canceled,
            canceled,
            canceled,
            canceled,
            canceled,
        ]);
        expect(mutate).not.toHaveBeenCalled();
        expect(options).not.toHaveBeenCalled();
        expect(getTotal).not.toHaveBeenCalled();
        expect(read).not.toHaveBeenCalled();
    });

    it('forwards the exact execution signal to every mutation and read callback', async () => {
        const signal = new AbortController().signal;
        const client = {signal};
        const mutate = vi.fn();
        const read = vi.fn(() => ({count: 1}));
        const options = () => [{id: 'one', label: 'One'}];

        await tuiWebMcpFilterTool({...config, setQuery: mutate}).execute(
            {query: 'Ada'},
            client,
        );
        await tuiWebMcpSelectionTool({...config, options, select: mutate}).execute(
            {id: 'one'},
            client,
        );
        await tuiWebMcpMultiSelectionTool({...config, options, select: mutate}).execute(
            {ids: ['one']},
            client,
        );
        await tuiWebMcpSortTool({...config, columns: ['name'], setSort: mutate}).execute(
            {column: 'name', direction: 'asc'},
            client,
        );
        await tuiWebMcpPaginationTool({
            ...config,
            pageSizes: [2],
            getTotal: () => 5,
            setPagination: mutate,
        }).execute({page: 0, size: 2}, client);
        await tuiWebMcpReadTool({...config, read}).execute({}, client);

        expect(mutate.mock.calls).toEqual([
            ['Ada', signal],
            ['one', signal],
            [['one'], signal],
            [{column: 'name', direction: 'asc'}, signal],
            [{page: 0, size: 2}, signal],
        ]);
        expect(read).toHaveBeenCalledExactlyOnceWith(signal);
    });

    it('rechecks cancellation between state validation and mutation', () => {
        const controller = new AbortController();
        const select = vi.fn();
        const tool = tuiWebMcpSelectionTool({
            ...config,
            options: () => {
                controller.abort();
                return [{id: 'one', label: 'One'}];
            },
            select,
        });

        expect(tool.execute({id: 'one'}, {signal: controller.signal})).toEqual(canceled);
        expect(select).not.toHaveBeenCalled();
    });

    it('keeps concurrent calls independent when one operation is canceled', async () => {
        const first = new AbortController();
        const second = new AbortController();
        const committed = vi.fn();
        let releaseFirst!: () => void;
        let releaseSecond!: () => void;
        const firstGate = new Promise<void>((resolve) => {
            releaseFirst = resolve;
        });
        const secondGate = new Promise<void>((resolve) => {
            releaseSecond = resolve;
        });
        const tool = tuiWebMcpFilterTool({
            ...config,
            setQuery: async (query, signal) => {
                await (query === 'Ada' ? firstGate : secondGate);
                signal?.throwIfAborted();
                committed(query);
            },
        });

        const a = tool.execute({query: 'Ada'}, {signal: first.signal});
        const b = tool.execute({query: 'Grace'}, {signal: second.signal});

        first.abort('private reason');
        releaseSecond();
        expect(await b).toEqual({content: [{type: 'text', text: 'Filter updated'}]});
        releaseFirst();
        expect(await a).toEqual(canceled);
        expect(committed).toHaveBeenCalledExactlyOnceWith('Grace');
    });

    it('returns cancellation while an asynchronous read is still pending', async () => {
        const controller = new AbortController();
        const serialize = vi.fn(() => ({private: true}));
        let release!: (value: unknown) => void;
        const pending = new Promise((resolve) => {
            release = resolve;
        });
        const tool = tuiWebMcpReadTool({...config, read: () => pending});
        const result = tool.execute({}, {signal: controller.signal});

        controller.abort('private reason');
        try {
            expect(
                await Promise.race([
                    result,
                    new Promise((resolve) => setTimeout(() => resolve('pending'), 50)),
                ]),
            ).toEqual(canceled);
        } finally {
            release({toJSON: serialize});
        }

        await Promise.resolve();
        expect(serialize).not.toHaveBeenCalled();
    });

    it('handles a late rejected mutation after returning cancellation', async () => {
        const controller = new AbortController();
        const removeListener = vi.spyOn(controller.signal, 'removeEventListener');
        let reject!: (reason: Error) => void;
        const pending = new Promise<void>((_, fail) => {
            reject = fail;
        });
        const tool = tuiWebMcpFilterTool({
            ...config,
            setQuery: () => {
                controller.abort();
                return pending;
            },
        });
        const result = tool.execute({query: 'Ada'}, {signal: controller.signal});

        expect(await result).toEqual(canceled);
        expect(removeListener).toHaveBeenCalledWith('abort', expect.any(Function));
        reject(new Error('private data'));
        await new Promise((resolve) => setTimeout(resolve, 0));
    });

    it('never reports late success or serializes a canceled read snapshot', async () => {
        const controller = new AbortController();
        const serialize = vi.fn(() => ({private: true}));
        let release!: () => void;
        const gate = new Promise<void>((resolve) => {
            release = resolve;
        });
        const mutation = tuiWebMcpFilterTool({...config, setQuery: () => gate});
        const read = tuiWebMcpReadTool({
            ...config,
            read: async () => {
                await gate;
                return {toJSON: serialize};
            },
        });
        const client = {signal: controller.signal};
        const a = mutation.execute({query: 'Ada'}, client);
        const b = read.execute({}, client);

        controller.abort();
        release();

        expect(await a).toEqual(canceled);
        expect(await b).toEqual(canceled);
        expect(serialize).not.toHaveBeenCalled();
    });
});
