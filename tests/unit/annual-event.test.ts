import {
  expect,
  test,
} from 'vitest';
import { isAnnualEventActiveAt } from '../../app/tools/annual-event';

const winter = {
  startsOn: { month: 12, day: 1 },
  endsBefore: { month: 3, day: 1 },
};

test.each([
  ['2027-11-30T23:59:59Z', false],
  ['2027-12-01T00:00:00Z', true],
  ['2028-01-01T00:00:00Z', true],
  ['2028-02-29T23:59:59Z', true],
  ['2028-03-01T00:00:00Z', false],
  ['2029-03-01T00:00:00Z', false],
])('a season spanning New Year at %s is %s', (date, enabled) => {
  expect(isAnnualEventActiveAt(Date.parse(date), winter)).toBe(enabled);
});

test.each([
  ['2027-10-30T23:59:59Z', false],
  ['2027-10-31T00:00:00Z', true],
  ['2027-10-31T23:59:59Z', true],
  ['2027-11-01T00:00:00Z', false],
])('a one-day event at %s is %s', (date, enabled) => {
  const holiday = {
    startsOn: { month: 10, day: 31 },
    endsBefore: { month: 11, day: 1 },
  };
  expect(isAnnualEventActiveAt(Date.parse(date), holiday)).toBe(enabled);
});

test.each([
  [true, '2027-07-01', true],
  ['true', '2027-07-01', true],
  [false, '2027-12-01', false],
  ['false', '2027-12-01', false],
  ['auto', '2027-12-01', true],
  ['auto', '2028-03-01', false],
])('an event with mode %s on %s is %s', (mode, date, enabled) => {
  expect(isAnnualEventActiveAt(Date.parse(date), winter, mode)).toBe(enabled);
});
