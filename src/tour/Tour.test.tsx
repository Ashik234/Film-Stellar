// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { useStore } from '../store';
import { Tour } from './Tour';
import { shouldShowTour, STEPS, TOUR_KEY, TOUR_VERSION } from './tourState';

beforeEach(() => localStorage.clear());
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('first-visit tour', () => {
  it('shows step 1 on a plain first visit and walks through every step', () => {
    render(<Tour initialHash="" />);
    expect(screen.getByRole('dialog', { name: /tour/i, description: /Every star is a film/ })).toBeTruthy();
    STEPS.forEach((step, k) => {
      expect(screen.getByText(step.text)).toBeTruthy();
      expect(screen.getByText(`${k + 1} / ${STEPS.length}`)).toBeTruthy();
      fireEvent.click(screen.getByRole('button', { name: k === STEPS.length - 1 ? 'Done' : 'Next' }));
    });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(localStorage.getItem(TOUR_KEY)).toBe(String(TOUR_VERSION));
  });

  it('covers the newer features too', () => {
    const all = STEPS.map((st) => st.text).join(' ');
    for (const word of ['Surprise', 'Filters', 'world cinema', 'Watchlist', 'where to watch', 'journey']) {
      expect(all.toLowerCase()).toContain(word.toLowerCase());
    }
  });

  it('a visitor who finished the old three-step tour sees the new one once', () => {
    localStorage.setItem(TOUR_KEY, 'true');
    expect(shouldShowTour('')).toBe(true);
    localStorage.setItem(TOUR_KEY, String(TOUR_VERSION));
    expect(shouldShowTour('')).toBe(false);
  });

  it('steps aside for good once the visitor opens a film', () => {
    useStore.setState({ selected: -1 });
    render(<Tour initialHash="" />);
    act(() => useStore.setState({ selected: 3 }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(localStorage.getItem(TOUR_KEY)).toBe(String(TOUR_VERSION));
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
    expect(localStorage.getItem(TOUR_KEY)).toBe(String(TOUR_VERSION));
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
