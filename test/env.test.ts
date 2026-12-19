import { afterEach, describe, expect, it } from 'vitest';
import './setup.js';
import { intEnv } from '../src/env.js';

describe('a number read from the environment', () => {
  afterEach(() => {
    delete process.env.POSTROOM_TEST_NUMBER;
  });

  it('is the fallback for a value left blank, as for one that is not a number', () => {
    // Number('') is 0: a variable left empty once read as 0, and clamped to a one-second timeout or a one-millisecond interval.
    process.env.POSTROOM_TEST_NUMBER = '';
    expect(intEnv('POSTROOM_TEST_NUMBER', 300, 1)).toBe(300);
    process.env.POSTROOM_TEST_NUMBER = '  ';
    expect(intEnv('POSTROOM_TEST_NUMBER', 300, 1)).toBe(300);
    process.env.POSTROOM_TEST_NUMBER = 'not a number';
    expect(intEnv('POSTROOM_TEST_NUMBER', 300, 1)).toBe(300);
    expect(intEnv('POSTROOM_TEST_NUMBER_UNSET', 300, 1)).toBe(300);
  });

  it('is still a number when written out, floored and clamped to its limits', () => {
    process.env.POSTROOM_TEST_NUMBER = '45.9';
    expect(intEnv('POSTROOM_TEST_NUMBER', 300, 1)).toBe(45);
    process.env.POSTROOM_TEST_NUMBER = '0';
    expect(intEnv('POSTROOM_TEST_NUMBER', 300, 1)).toBe(1);
    process.env.POSTROOM_TEST_NUMBER = '9999';
    expect(intEnv('POSTROOM_TEST_NUMBER', 300, 1, 600)).toBe(600);
  });
});
