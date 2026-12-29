import { Alert } from 'react-native';

let open = false;

/**
 * Asks before a page closes with something on it that would be lost, in the phone's own popup.
 * One at a time: a second tap on Back doesn't open another.
 */
export function askToLeave({ title, body, leave }: { title: string; body?: string; leave: () => void }) {
  if (process.env.EXPO_OS === 'web') {
    // Browsers have no Alert.
    if (globalThis.confirm?.(title)) leave();
    return;
  }
  if (open) return;
  open = true;
  const answer = (then?: () => void) => () => {
    open = false;
    then?.();
  };
  Alert.alert(title, body, [
    { text: 'Stay', style: 'cancel', onPress: answer() },
    { text: 'Leave', style: 'destructive', onPress: answer(leave) },
  ]);
}
