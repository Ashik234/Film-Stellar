// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { parseCatalog } from '../data/catalog';
import type { MapJson } from '../data/types';

const getDetails = vi.fn((i: number) => Promise.resolve({ poster: i === 0 ? '/a.jpg' : '' }));
vi.mock('../data/lazy', () => ({ getDetails: (i: number) => getDetails(i) }));
const { Tooltip } = await import('./Tooltip');

const cat = parseCatalog({
  v: 1, media: 'movie', built: 'b', count: 2, genres: ['Drama'], clusters: [], gems: { minRating: 8, maxVotes: 1 },
  films: {
    id: [1, 2], title: ['Alpha', 'Beta'], year: [2000, 2001], x: [0, 0], y: [0, 0], cluster: [0, 0], size: [0, 0],
    genres: [1, 1], rating: [70, 70], votes: [1, 1], director: ['D', ''],
  },
} as MapJson);

beforeEach(() => {
  vi.useFakeTimers();
  getDetails.mockClear();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('Tooltip poster', () => {
  it('shows the poster only after a deliberate hover (~250 ms)', async () => {
    render(<Tooltip cat={cat} index={0} />);
    expect(screen.queryByRole('img')).toBeNull();
    await act(async () => {
      vi.advanceTimersByTime(260);
    });
    expect(getDetails).toHaveBeenCalledWith(0);
    expect((screen.getByRole('img') as HTMLImageElement).src).toContain('/w92/a.jpg');
  });

  it('a quick sweep loads nothing', async () => {
    const { rerender } = render(<Tooltip cat={cat} index={0} />);
    await act(async () => {
      vi.advanceTimersByTime(100);
    });
    rerender(<Tooltip cat={cat} index={1} />);
    await act(async () => {
      vi.advanceTimersByTime(100);
    });
    rerender(<Tooltip cat={cat} index={-1} />);
    await act(async () => {
      vi.advanceTimersByTime(500);
    });
    expect(getDetails).not.toHaveBeenCalled();
  });
});
