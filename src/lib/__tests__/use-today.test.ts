import { AppState } from 'react-native';

import { watchDay } from '../use-today';

describe('watchDay', () => {
  let change: (state: 'active' | 'background') => void = () => {};
  beforeEach(() => {
    jest.useFakeTimers({ now: new Date(2026, 11, 25, 23, 59, 0) });
    jest.spyOn(AppState, 'addEventListener').mockImplementation((_, tell) => {
      change = tell as typeof change;
      return { remove: () => {} } as ReturnType<typeof AppState.addEventListener>;
    });
  });
  afterEach(() => {
    jest.restoreAllMocks();
    jest.useRealTimers();
  });

  it('checks just after midnight, every night, until you leave', () => {
    const check = jest.fn();
    const stop = watchDay(check);
    jest.advanceTimersByTime(59_000);
    expect(check).not.toHaveBeenCalled();
    jest.advanceTimersByTime(3_000);
    expect(check).toHaveBeenCalledTimes(1);
    jest.advanceTimersByTime(24 * 3_600_000);
    expect(check).toHaveBeenCalledTimes(2);
    stop();
    jest.advanceTimersByTime(48 * 3_600_000);
    expect(check).toHaveBeenCalledTimes(2);
  });

  it('checks when you come back to the app', () => {
    const check = jest.fn();
    const stop = watchDay(check);
    change('background');
    expect(check).not.toHaveBeenCalled();
    change('active');
    expect(check).toHaveBeenCalledTimes(1);
    stop();
  });
});
