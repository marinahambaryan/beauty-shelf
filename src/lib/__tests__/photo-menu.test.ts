import { Alert, type AlertButton } from 'react-native';

import { photoMenu } from '../photo-menu';

describe('photoMenu', () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  beforeEach(() => alert.mockClear());
  const acts = () => ({ onChoose: jest.fn(), onTake: jest.fn(), onFindOnline: jest.fn(), onRemove: jest.fn() });
  const buttons = (call: number) => alert.mock.calls[call]?.[2] as AlertButton[];
  const names = (call: number) => buttons(call).map((b) => b.text);

  it('shows everything at once on iPhone', () => {
    photoMenu({ hasPhoto: true, android: false, ...acts() });
    expect(names(0)).toEqual(['Choose another', 'Take photo', 'Find online', 'Remove', 'Cancel']);
  });

  it('never needs more than three buttons on Android, and can always be closed', () => {
    const a = acts();
    photoMenu({ hasPhoto: true, android: true, ...a });
    expect(names(0)).toEqual(['Cancel', 'Remove', 'Change photo']);
    buttons(0)[1]?.onPress?.();
    expect(a.onRemove).toHaveBeenCalledTimes(1);
    buttons(0)[2]?.onPress?.();
    expect(names(1)).toEqual(['Choose another', 'Take photo', 'Find online']);
    photoMenu({ hasPhoto: false, android: true, ...a });
    expect(names(2)).toEqual(['Choose photo', 'Take photo', 'Find online']);
    photoMenu({ hasPhoto: false, android: true, ...a, onFindOnline: undefined });
    expect(names(3)).toEqual(['Choose photo', 'Take photo', 'Cancel']);
    for (const call of alert.mock.calls) expect(call[3]).toEqual({ cancelable: true });
  });
});
