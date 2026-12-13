import {describe, expect, it, vi} from 'vitest';

import {tuiWebMcpFilterTool} from './filter.tool';
import {tuiWebMcpMultiSelectionTool} from './multi-selection.tool';
import {tuiWebMcpPaginationTool} from './pagination.tool';
import {tuiWebMcpReadTool} from './read.tool';
import {tuiWebMcpSelectionTool} from './selection.tool';
import {tuiWebMcpSortTool} from './sort.tool';

describe('WebMCP runtime input shapes', () => {
  const config = {name: 'tool', description: 'Tool'};

  it('rejects malformed or unexpected arguments before accessing application state', () => {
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
        expect(tool.execute(input)).toEqual({
          content: [{type: 'text', text: 'Invalid tool arguments'}],
          isError: true,
        });
      }
    }

    expect(mutate).not.toHaveBeenCalled();
    expect(options).not.toHaveBeenCalled();
    expect(getTotal).not.toHaveBeenCalled();

    for (const {tool, valid} of tools) {
      expect(tool.execute(valid).isError).toBeUndefined();
    }

    expect(mutate).toHaveBeenCalledTimes(tools.length);
  });

  it('rejects missing required fields even when the object has the expected number of keys', () => {
    const setSort = vi.fn();
    const tool = tuiWebMcpSortTool({...config, columns: ['name'], setSort});

    expect(tool.execute({column: 'name', unexpected: 'asc'}).isError).toBe(true);
    expect(setSort).not.toHaveBeenCalled();
  });

  it('accepts empty read arguments and rejects any unexpected arguments before reading', () => {
    const read = vi.fn(() => ({count: 1}));
    const tool = tuiWebMcpReadTool({...config, read});

    for (const input of [null, [], 42, 'text', {unexpected: true}, new Date()]) {
      expect(tool.execute(input).isError).toBe(true);
    }

    expect(read).not.toHaveBeenCalled();
    expect(tool.execute().isError).toBeUndefined();
    expect(tool.execute({}).isError).toBeUndefined();
    expect(read).toHaveBeenCalledTimes(2);
  });

  it('counts Unicode code points consistently with the filter JSON Schema', () => {
    const setQuery = vi.fn();
    const tool = tuiWebMcpFilterTool({...config, maxLength: 1, setQuery});

    expect(tool.execute({query: '🙂'}).isError).toBeUndefined();
    expect(tool.execute({query: '🙂a'}).isError).toBe(true);
    expect(setQuery).toHaveBeenCalledExactlyOnceWith('🙂');
  });
});
