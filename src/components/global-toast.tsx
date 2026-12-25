import { hideToast, useToast } from '@/lib/toast';
import { ActionToast } from './action-toast';

/** The app-wide message (D115), over every screen. Plain confirmations go after 4 seconds; one with a button after 8, like Undo. */
export function GlobalToast() {
  const toast = useToast();
  if (!toast) return null;
  const { button } = toast;
  const buttons = button && [
    {
      label: button.label,
      onPress: () => {
        hideToast();
        button.onPress();
      },
    },
  ];
  return <ActionToast key={toast.key} message={toast.message} buttons={buttons} onDismiss={hideToast} seconds={button ? 8 : 4} />;
}
