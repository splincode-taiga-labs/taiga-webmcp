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

  it('rejects missing required fields with the correct key count', async () => {
    const setSort = vi.fn();
    const tool = tuiWebMcpSortTool({...config, columns: ['name'], setSort});

    expect((await tool.execute({column: 'name', unexpected: 'asc'})).isError).toBe(true);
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

  it('counts Unicode code points consistently with the filter JSON Schema', async () => {
    const setQuery = vi.fn();
    const tool = tuiWebMcpFilterTool({...config, maxLength: 1, setQuery});

    expect((await tool.execute({query: '🙂'})).isError).toBeUndefined();
    expect((await tool.execute({query: '🙂a'})).isError).toBe(true);
    expect(setQuery).toHaveBeenCalledExactlyOnceWith('🙂', undefined);
  });
});
