import {

  afterEach,
  expect,
  test,
  vi,
} from 'vitest';
import {
  advanceFallingFlake,
  createFallingFlake,
} from '../../app/components/global/snow/snow-motion';

afterEach(() => vi.restoreAllMocks());

test('flakes fall and sway independently even when they start level with each other', () => {
  const random = vi.spyOn(Math, 'random');
  random.mockReturnValue(0.1);
  const first = createFallingFlake(0.2);
  random.mockReturnValue(0.8);
  const second = createFallingFlake(0.2);

  advanceFallingFlake(first, 1);
  advanceFallingFlake(second, 1);

  expect(first.progress).toBeGreaterThan(second.progress);
  expect(first.swaySpeed).toBeGreaterThan(second.swaySpeed);
  expect(first.x).not.toBe(second.x);
});

test('flakes are replaced at the top with a new lane and speed', () => {
  const random = vi.spyOn(Math, 'random');
  random.mockReturnValue(0.1);
  const flake = createFallingFlake(0.99);
  const previous = { ...flake };

  random.mockReturnValue(0.8);
  advanceFallingFlake(flake, 1);

  expect(flake.progress).toBe(0);
  expect(flake.x).not.toBe(previous.x);
  expect(flake.fallSpeed).not.toBe(previous.fallSpeed);
});
