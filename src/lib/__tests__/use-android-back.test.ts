import { BackHandler } from 'react-native';

import { onAndroidBack } from '../use-android-back';

describe('onAndroidBack', () => {
  afterEach(() => jest.restoreAllMocks());

  it('closes what is open and keeps the page, until it is stopped', () => {
    let press: (() => boolean | null | undefined) | undefined;
    jest.spyOn(BackHandler, 'addEventListener').mockImplementation((name, tell) => {
      expect(name).toBe('hardwareBackPress');
      press = tell as typeof press;
      return { remove: () => (press = undefined) } as ReturnType<typeof BackHandler.addEventListener>;
    });
    const close = jest.fn();
    const stop = onAndroidBack(close);
    expect(press?.()).toBe(true);
    expect(close).toHaveBeenCalledTimes(1);
    stop();
    expect(press).toBeUndefined();
  });
});
