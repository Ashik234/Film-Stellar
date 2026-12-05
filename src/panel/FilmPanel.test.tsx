// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { parseCatalog } from '../data/catalog';
import type { FilmDetails, MapJson, People } from '../data/types';
import { FilmPanel } from './FilmPanel';

afterEach(cleanup);

const cat = parseCatalog({
  v: 1, media: 'movie', built: 'b', count: 3, genres: ['Drama', 'Thriller'], clusters: [],
  gems: { minRating: 8, maxVotes: 100 },
  films: {
    id: [550, 807, 1422], title: ['Fight Club', 'Se7en', 'The Departed'], year: [1999, 1995, 2006],
    x: [0, 1, 2], y: [0, 1, 2], cluster: [0, 0, 0], size: [1, 1, 1], genres: [3, 2, 1],
    rating: [84, 84, 82], votes: [1, 1, 1], director: ['David Fincher', 'David Fincher', ''],
  },
} as MapJson);

const details: FilmDetails = {
  tmdbId: 550, overview: 'An insomniac office worker…', runtime: 139, language: 'en', originalTitle: 'Fight Club', genres: ['Drama'], poster: '',
  directors: [{ id: 7467, name: 'David Fincher' }],
  cast: [
    { id: 819, name: 'Edward Norton', order: 0 },
    { id: 287, name: 'Brad Pitt', order: 1 },
    { id: 1283, name: 'Helena Bonham Carter', order: 2 },
  ],
  neighbours: [1, 2], sims: [0.91, 0.88],
};
const people: People = {
  directors: [{ id: 7467, name: 'David Fincher', films: [1, 0] }],
  actors: [{ id: 287, name: 'Brad Pitt', films: [1, 0] }],
};

const props = { cat, index: 0, details, people, onPerson: vi.fn(), onFilm: vi.fn(), onClose: vi.fn() };

describe('FilmPanel', () => {
  it('FilmPanel renders placeholder without poster', () => {
    render(<FilmPanel {...props} />);
    expect(screen.queryByRole('img', { name: /poster/i })).toBeNull();
    expect(screen.getByTestId('poster-placeholder')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Fight Club' })).toBeTruthy();
    expect(screen.getByText('2h 19m')).toBeTruthy();
  });

  it('renders the poster when there is one', () => {
    render(<FilmPanel {...props} index={1} details={{ ...details, tmdbId: 807, poster: '/se7en.jpg' }} />);
    const img = screen.getByRole('img', { name: /poster/i }) as HTMLImageElement;
    expect(img.src).toContain('/w342/se7en.jpg');
  });

  it('falls back to the placeholder when the poster image fails to load', () => {
    render(<FilmPanel {...props} index={1} details={{ ...details, tmdbId: 807, poster: '/gone.jpg' }} />);
    fireEvent.error(screen.getByRole('img', { name: /poster/i }));
    expect(screen.queryByRole('img', { name: /poster/i })).toBeNull();
    expect(screen.getByTestId('poster-placeholder')).toBeTruthy();
  });

  it('cast member not in people index renders as text, not button', () => {
    render(<FilmPanel {...props} />);
    expect(screen.getByRole('button', { name: 'Brad Pitt' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Edward Norton' })).toBeNull();
    expect(screen.getByText('Edward Norton')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'David Fincher' })).toBeTruthy();
  });

  it('lists kindred films with similarity', () => {
    render(<FilmPanel {...props} />);
    expect(screen.getByRole('button', { name: /Se7en/ })).toBeTruthy();
    expect(screen.getByText('91%')).toBeTruthy();
  });

  it('shows names as text while people are still loading', () => {
    render(<FilmPanel {...props} people={null} />);
    expect(screen.queryByRole('button', { name: 'Brad Pitt' })).toBeNull();
  });
});
