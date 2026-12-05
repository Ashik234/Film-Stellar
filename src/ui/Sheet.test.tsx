// @vitest-environment jsdom
import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { Sheet } from './Sheet';

beforeAll(() => {
  window.matchMedia = ((q: string) => ({
    matches: q.includes('min-width'), media: q, addEventListener: () => {}, removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia;
});
afterEach(cleanup);

describe('Sheet Escape', () => {
  it('closes only the most recently opened sheet', () => {
    const closeA = vi.fn();
    const closeB = vi.fn();
    const { rerender } = render(
      <>
        <Sheet open label="A" onClose={closeA}>a</Sheet>
      </>,
    );
    rerender(
      <>
        <Sheet open label="A" onClose={closeA}>a</Sheet>
        <Sheet open label="B" onClose={closeB}>b</Sheet>
      </>,
    );
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(closeB).toHaveBeenCalledTimes(1);
    expect(closeA).not.toHaveBeenCalled();
  });

  it('ignores Escape while typing in an input', () => {
    const close = vi.fn();
    const { getByRole } = render(
      <Sheet open label="A" onClose={close}>
        <input aria-label="q" />
      </Sheet>,
    );
    fireEvent.keyDown(getByRole('textbox'), { key: 'Escape' });
    expect(close).not.toHaveBeenCalled();
  });
});
