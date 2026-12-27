import { hideToast, pressToast, useToast } from '@/lib/toast';
import { useToastPlaceNow } from '@/lib/toast-place';
import { ActionToast } from './action-toast';

const dismiss = () => hideToast();

/** The app-wide message (D115), over every screen. Plain confirmations go after 4 seconds; one with a button after 8, like Undo. */
export function GlobalToast() {
  const toast = useToast();
  const place = useToastPlaceNow();
  if (!toast) return null;
  const { button, more } = toast;
  // Undo sits beside the message, as it does after a swipe on Profile.
  const undo = button?.label === 'Undo' ? () => pressToast() : undefined;
  const buttons = [
    ...(button && !undo ? [{ label: button.label, onPress: () => pressToast() }] : []),
    ...(more ? [{ label: more.label, onPress: () => pressToast('more') }] : []),
  ];
  return <ActionToast key={toast.key} message={toast.message} undo={undo} buttons={buttons} onDismiss={dismiss} place={place} seconds={button ? 8 : 4} />;
}
