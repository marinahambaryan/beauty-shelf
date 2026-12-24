import { hideToast, useToast } from '@/lib/toast';
import { ActionToast } from './action-toast';

/** The app-wide message (D115), over every screen. Plain confirmations go after 4 seconds. */
export function GlobalToast() {
  const toast = useToast();
  if (!toast) return null;
  return <ActionToast key={toast.key} message={toast.message} onDismiss={hideToast} seconds={4} />;
}
