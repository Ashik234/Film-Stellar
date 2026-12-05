// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { parseCatalog } from '../data/catalog';
import type { MapJson } from '../data/types';
import { indexCollections, type Collection } from './collections';
import { FranchiseSection } from './FranchiseSection';

afterEach(cleanup);

const cat = parseCatalog({
  v: 1, media: 'movie', built: 'b', count: 4, genres: [], clusters: [], gems: { minRating: 7, maxVotes: 9 },
  films: {
    id: [120, 121, 122, 603], title: ['Fellowship', 'Two Towers', 'Return', 'The Matrix'], year: [2001, 2002, 2003, 1999],
    x: [0, 0, 0, 0], y: [0, 0, 0, 0], cluster: [0, 0, 0, 0], size: [0, 0, 0, 0], genres: [0, 0, 0, 0],
    rating: [88, 88, 89, 82], votes: [9, 9, 9, 9], director: ['', '', '', ''],
  },
} as MapJson);
const lotr: Collection = { id: 119, name: 'The Lord of the Rings Collection', films: [0, 1, 2] };

describe('collections', () => {
  it('maps every member film to its collection', () => {
    const by = indexCollections([lotr, { id: 5, name: 'Other', films: [3] }]);
    expect(by.get(1)).toBe(lotr);
    expect(by.get(3)?.name).toBe('Other');
    expect(by.get(9)).toBeUndefined();
  });
});

describe('FranchiseSection', () => {
  it('is absent when the film has no collection', () => {
    const { container } = render(<FranchiseSection cat={cat} collection={null} current={3} onFilm={() => {}} />);
    expect(container.textContent).toBe('');
  });

  it('lists the collection in release order, marks the open film, and the others are clickable', () => {
    const onFilm = vi.fn();
    render(<FranchiseSection cat={cat} collection={lotr} current={1} onFilm={onFilm} />);
    expect(screen.getByText('Part of The Lord of the Rings Collection (3)')).toBeTruthy();
    const rows = screen.getAllByRole('listitem').map((li) => li.textContent);
    expect(rows).toEqual(['Fellowship2001', 'Two Towers2002', 'Return2003']);
    expect(screen.getByText('Two Towers').closest('[aria-current]')).toBeTruthy();
    fireEvent.click(screen.getByText('Return'));
    expect(onFilm).toHaveBeenCalledWith(2);
  });
});
