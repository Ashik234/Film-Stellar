// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { useStore } from '../store';
import { Tour } from './Tour';
import { shouldShowTour, TOUR_KEY } from './tourState';

beforeEach(() => localStorage.clear());
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('first-visit tour', () => {
  it('shows step 1 on a plain first visit and walks through all three steps', () => {
    render(<Tour initialHash="" />);
    expect(screen.getByRole('dialog', { name: /tour/i, description: /Every star is a film/ })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByText(/Click a director or actor/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByText(/Taste picks/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(localStorage.getItem(TOUR_KEY)).toBe('true');
  });

  it('steps aside for good once the visitor opens a film', () => {
    useStore.setState({ selected: -1 });
    render(<Tour initialHash="" />);
    act(() => useStore.setState({ selected: 3 }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(localStorage.getItem(TOUR_KEY)).toBe('true');
    useStore.setState({ selected: -1 });
  });

  it('stays hidden after it has been dismissed', () => {
    render(<Tour initialHash="" />);
    fireEvent.click(screen.getByRole('button', { name: 'Skip' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    cleanup();
    render(<Tour initialHash="" />);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('Escape skips it', () => {
    render(<Tour initialHash="" />);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(localStorage.getItem(TOUR_KEY)).toBe('true');
  });

  it('is never shown on a deep link', () => {
    for (const h of ['#/film/27205', '#/director/137427', '#/actor/1', '#/genre/horror']) {
      expect(shouldShowTour(h)).toBe(false);
      render(<Tour initialHash={h} />);
      expect(screen.queryByRole('dialog')).toBeNull();
      cleanup();
    }
    expect(shouldShowTour('')).toBe(true);
    expect(shouldShowTour('#/nonsense')).toBe(true); // unknown routes land on the home sky
  });

  it('storage that throws does not crash: the tour shows and can still be dismissed', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    render(<Tour initialHash="" />);
    expect(screen.getByRole('dialog', { name: /tour/i })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Skip' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
