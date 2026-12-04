// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useSearchTerm, useTable } from './table-hooks.js';
import type { Node, TableState } from './wire.gen.js';

const inertia = vi.hoisted(() => ({ props: {} as Record<string, unknown>, get: vi.fn() }));

vi.mock('@inertiajs/react', () => ({ router: { get: inertia.get }, usePoll: () => undefined, usePage: () => ({ props: inertia.props }) }));

describe('useTable', () => {
  const state: TableState = { sort: 'title', page: 1, perPage: 10, search: '', searchColumns: {}, filters: {}, columns: [], hidden: [], indicators: [], group: '', reordering: false };
  const node = { id: 'table', type: 'table', props: { tableId: 'posts', perPageOptions: [10] }, children: [] } as unknown as Node;

  beforeEach(() => {
    inertia.get.mockReset();
    inertia.props = { page: { route: 'admin.posts.index' }, data: { tables: { posts: { rows: [], state, meta: {} } } } };
  });

  it("shows a new sort at once, and the table's own once its rows arrive", () => {
    const { result } = renderHook(() => useTable(node));
    expect(result.current.sortDirection('title')).toBe('asc');

    act(() => result.current.sortBy('title'));
    expect(result.current.sortDirection('title')).toBe('desc');
    expect(result.current.loading).toBe(false);
    const options = inertia.get.mock.calls[0]![2];
    act(() => options.onStart());
    expect(result.current.loading).toBe(true);

    act(() => options.onFinish());
    expect(result.current.loading).toBe(false);
    expect(result.current.sortDirection('title')).toBe('asc');
  });
});

describe('useSearchTerm', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('searches once typing pauses, with the last term', () => {
    const onSearch = vi.fn();
    const { result } = renderHook(() => useSearchTerm('', onSearch));

    act(() => result.current[1]('g'));
    act(() => vi.advanceTimersByTime(200));
    act(() => result.current[1]('go'));
    expect(result.current[0]).toBe('go');
    act(() => vi.advanceTimersByTime(399));
    expect(onSearch).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(1));
    expect(onSearch).toHaveBeenCalledExactlyOnceWith('go');
  });

  it("doesn't search for the term the table already has", () => {
    const onSearch = vi.fn();
    const { result } = renderHook(() => useSearchTerm('go', onSearch));

    act(() => result.current[1]('gox'));
    act(() => result.current[1]('go'));
    act(() => vi.advanceTimersByTime(400));
    expect(onSearch).not.toHaveBeenCalled();
  });

  it('follows the table and drops a pending search when the table changes the term', () => {
    const onSearch = vi.fn();
    const { result, rerender } = renderHook(({ value }) => useSearchTerm(value, onSearch), { initialProps: { value: 'go' } });

    act(() => result.current[1]('gopher'));
    rerender({ value: '' });
    expect(result.current[0]).toBe('');
    act(() => vi.advanceTimersByTime(400));
    expect(onSearch).not.toHaveBeenCalled();
  });
});
