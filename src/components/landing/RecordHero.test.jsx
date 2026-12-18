// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { RecordHero } from './RecordCards';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

function start(reducedMotion) {
  vi.useFakeTimers();
  vi.stubGlobal('matchMedia', () => ({
    matches: reducedMotion, addEventListener() {}, removeEventListener() {},
  }));
  render(<RecordHero />);
}

it('advances both cards together and holds the selected close when paused', () => {
  start(false);
  act(() => vi.advanceTimersByTime(2100));
  expect(screen.getByText('Trade 2 of 60')).toBeTruthy();
  expect(screen.getByText('+0.9R')).toBeTruthy();
  expect(screen.getByText('−1.0R')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Pause sample replay' }));
  act(() => vi.advanceTimersByTime(5000));
  expect(screen.getByText('Trade 2 of 60')).toBeTruthy();
});

it('starts stationary with reduced motion and supports manual stepping', () => {
  start(true);
  act(() => vi.advanceTimersByTime(5000));
  expect(screen.getByText('Trade 1 of 60')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Next sample trade' }));
  expect(screen.getByText('Trade 2 of 60')).toBeTruthy();
});
