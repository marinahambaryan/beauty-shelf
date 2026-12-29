import { Alert } from 'react-native';

import { askToLeave } from '../ask-to-leave';

const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
const tap = (label: string) => alert.mock.lastCall![2]!.find((b) => b.text === label)!.onPress!();
beforeEach(() => alert.mockClear());

it('asks with only the question, and leaves on Leave', () => {
  const leave = jest.fn();
  askToLeave({ title: 'Leave without saving?', leave });
  const [title, body, buttons] = alert.mock.lastCall!;
  expect([title, body]).toEqual(['Leave without saving?', undefined]);
  expect(buttons!.map((b) => [b.text, b.style])).toEqual([['Stay', 'cancel'], ['Leave', 'destructive']]);
  expect(leave).not.toHaveBeenCalled();
  tap('Leave');
  expect(leave).toHaveBeenCalledTimes(1);
});

it('opens once for two taps on Back, and can ask again after Stay', () => {
  const leave = jest.fn();
  askToLeave({ title: 'Leave without saving?', leave });
  askToLeave({ title: 'Leave without saving?', leave });
  expect(alert).toHaveBeenCalledTimes(1);
  tap('Stay');
  expect(leave).not.toHaveBeenCalled();
  askToLeave({ title: 'Leave without saving?', leave });
  expect(alert).toHaveBeenCalledTimes(2);
  tap('Stay');
});
