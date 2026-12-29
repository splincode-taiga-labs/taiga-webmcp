import {describe, expect, it, vi} from 'vitest';

import {tuiWebMcpFilterTool} from './filter.tool';
import {tuiWebMcpMultiSelectionTool} from './multi-selection.tool';
import {tuiWebMcpPaginationTool} from './pagination.tool';
import {tuiWebMcpReadTool} from './read.tool';
import {tuiWebMcpSelectionTool} from './selection.tool';
import {tuiWebMcpSortTool} from './sort.tool';

describe('WebMCP safety contract', () => {
    const config = {name: 'tool', description: 'Tool'};

    it('distinguishes read-only tools from state-changing tools', () => {
        const mutate = vi.fn();
        const options = () => [{id: 'one', label: 'One'}];
        const tools = [
            tuiWebMcpFilterTool({...config, setQuery: mutate}),
            tuiWebMcpSelectionTool({...config, options, select: mutate}),
            tuiWebMcpMultiSelectionTool({...config, options, select: mutate}),
            tuiWebMcpSortTool({...config, columns: ['name'], setSort: mutate}),
            tuiWebMcpPaginationTool({
                ...config,
                pageSizes: [2],
                getTotal: () => 5,
                setPagination: mutate,
            }),
        ];

        for (const tool of tools) {
            expect(tool.annotations).toMatchObject({readOnlyHint: false});
            expect(tool.annotations).not.toHaveProperty('consequentialHint');
        }

        expect(tools[1]?.annotations).toMatchObject({untrustedContentHint: true});
        expect(tuiWebMcpReadTool({...config, read: () => null}).annotations).toEqual({
            readOnlyHint: true,
            untrustedContentHint: true,
        });
    });

    it('returns only projected fields and denies reads after permission revocation', async () => {
        const record = {id: 'one', label: 'One', internalNote: 'private fixture'};
        let allowed = true;
        const tool = tuiWebMcpReadTool({
            ...config,
            read: () => {
                if (!allowed) {
                    throw new Error(record.internalNote);
                }

                return {id: record.id, label: record.label};
            },
        });

        expect(await tool.execute()).toEqual({
            content: [{type: 'text', text: '{"id":"one","label":"One"}'}],
        });

        allowed = false;
        expect(await tool.execute()).toEqual({
            content: [{type: 'text', text: 'Tool operation failed'}],
            isError: true,
        });
    });

    it('rejects a known ID after access changes without updating selection', async () => {
        let allowed = true;
        let selected = '';
        const select = vi.fn((id: string) => {
            selected = id;
        });
        const tool = tuiWebMcpSelectionTool({
            ...config,
            options: () => (allowed ? [{id: 'one', label: 'One'}] : []),
            select,
        });

        expect((await tool.execute({id: 'one'})).isError).toBeUndefined();
        allowed = false;
        expect((await tool.execute({id: 'one'})).isError).toBe(true);
        expect(select).toHaveBeenCalledTimes(1);
        expect(selected).toBe('one');
    });

    it('passes the validated ID without reading a changing option ID again', () => {
        const select = vi.fn();
        const getId = vi
            .fn<() => string>()
            .mockReturnValueOnce('one')
            .mockReturnValue('two');
        const option = {
            get id(): string {
                return getId();
            },
            label: 'One',
        };
        const tool = tuiWebMcpSelectionTool({...config, options: () => [option], select});

        expect(tool.execute({id: 'one'})).toEqual({
            content: [{type: 'text', text: 'Selected: One'}],
        });
        expect(select).toHaveBeenCalledExactlyOnceWith('one', undefined);
        expect(getId).toHaveBeenCalledOnce();
    });

    it('captures the selection label before an async mutation invalidates its option', async () => {
        let available = true;
        const option = {
            id: 'one',
            get label(): string {
                if (!available) {
                    throw new Error('Option no longer available');
                }
                return 'One';
            },
        };
        const select = vi.fn(async () => {
            await Promise.resolve();
            available = false;
        });
        const tool = tuiWebMcpSelectionTool({...config, options: () => [option], select});

        expect(await tool.execute({id: 'one'})).toEqual({
            content: [{type: 'text', text: 'Selected: One'}],
        });
        expect(select).toHaveBeenCalledExactlyOnceWith('one', undefined);
    });

    it('rejects an invalid selection label before changing application state', () => {
        const select = vi.fn();
        const label = Object.create(null) as string;
        const tool = tuiWebMcpSelectionTool({
            ...config,
            options: () => [{id: 'one', label}],
            select,
        });

        expect(tool.execute({id: 'one'}).isError).toBe(true);
        expect(select).not.toHaveBeenCalled();
    });

    it('rejects an empty option ID even when a subsequent read changes it', () => {
        const select = vi.fn();
        const getId = vi
            .fn<() => string>()
            .mockReturnValueOnce('')
            .mockReturnValue('two');
        const tool = tuiWebMcpMultiSelectionTool({
            ...config,
            options: () => [
                {id: 'one', label: 'One'},
                {
                    get id(): string {
                        return getId();
                    },
                    label: 'Two',
                },
            ],
            select,
        });

        expect(tool.execute({ids: ['one']})).toEqual({
            content: [{type: 'text', text: 'Selection is not available'}],
            isError: true,
        });
        expect(select).not.toHaveBeenCalled();
        expect(getId).toHaveBeenCalledOnce();
    });

    it('rejects sparse allowed options before applying a selection', () => {
        const select = vi.fn();
        const options = [{id: 'one', label: 'One'}];

        options.length = 2;

        const tool = tuiWebMcpMultiSelectionTool({
            ...config,
            options: () => options,
            select,
        });

        expect(tool.execute({ids: ['one']})).toEqual({
            content: [{type: 'text', text: 'Selection is not available'}],
            isError: true,
        });
        expect(select).not.toHaveBeenCalled();
    });

    it('does not commit an unconfirmed or unauthorized application operation', async () => {
        const confirm = vi.fn(() => Promise.resolve(false));
        const save = vi.fn(() => Promise.reject(new Error('Private server error')));
        const tool = tuiWebMcpSelectionTool({
            ...config,
            options: () => [{id: 'one', label: 'One'}],
            select: async () => {
                if (!(await confirm())) {
                    throw new Error('Selection not confirmed');
                }

                await save();
            },
        });
        const failure = {
            content: [{type: 'text', text: 'Tool operation failed'}],
            isError: true,
        };

        expect(await tool.execute({id: 'one'})).toEqual(failure);
        expect(save).not.toHaveBeenCalled();

        confirm.mockResolvedValue(true);
        expect(await tool.execute({id: 'one'})).toEqual(failure);
        expect(save).toHaveBeenCalledOnce();
    });
});
