import { useEffect, useState } from 'react';
import { Keyboard, Platform } from 'react-native';

/**
 * How tall the on-screen keyboard is right now (0 when hidden), so something can sit
 * just above it. iOS reports before the keyboard moves, Android after. On the web
 * there is no event and it stays 0.
 */
export function useKeyboardHeight() {
  // It may be open already: a message at the bottom appears while you type. The web has no metrics.
  const [height, setHeight] = useState(() => (Platform.OS === 'web' ? 0 : (Keyboard.metrics()?.height ?? 0)));
  useEffect(() => {
    const show = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hide = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const a = Keyboard.addListener(show, (e) => setHeight(e.endCoordinates.height));
    const b = Keyboard.addListener(hide, () => setHeight(0));
    // Something that appears while it's on its way down missed the first of the two.
    const c = Keyboard.addListener('keyboardDidHide', () => setHeight(0));
    return () => {
      a.remove();
      b.remove();
      c.remove();
    };
  }, []);
  return height;
}
