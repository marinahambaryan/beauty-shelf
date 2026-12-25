import { useQueryClient, type QueryKey } from '@tanstack/react-query';
import { router, useIsFocused, type Href } from 'expo-router';
import { useEffect, useEffectEvent, useRef } from 'react';

import { checkConnection, useOnline } from './connectivity';
import { didntLoad, offlineMessage, pageState, wasRemovedHere, type PageRead } from './empty-page';
import { goBack } from './navigation';
import { showingToast, showToast } from './toast';

/** A page still sliding in, or uncovered by one sliding out, waits for that before it closes. */
const SETTLE_MS = 600;

/**
 * No page is kept open only for a message (D124). When what a page is about isn't there any more,
 * or couldn't be read and nothing saved has it, the page closes itself: you're back where you
 * tapped, and a message at the bottom says why, with Try again when it didn't load. Opened from a
 * link, with nothing behind it, it makes way for Search. Until then the page shows it's loading.
 */
export function useLeaveEmptyPage({
  reads,
  found,
  id,
  gone,
  what,
  again,
  refresh = [],
}: {
  /** The reads the page can't do without. */
  reads: readonly PageRead[];
  /** There's something to show: the page stays, whatever a refresh does. */
  found: boolean;
  /** The product or collection it's about: one you removed yourself closes without a message. */
  id?: string;
  /** Said when it isn't there any more. Without it, the page is a list, which is never gone. */
  gone?: string;
  /** What didn't load: "This product". */
  what: string;
  /** The page itself, for Try again. */
  again: Href;
  /** Lists that may still show what's gone. */
  refresh?: readonly QueryKey[];
}) {
  const client = useQueryClient();
  const online = useOnline();
  const focused = useIsFocused();
  const state = pageState(reads, found, online, wasRemovedHere(id));
  const left = useRef(false);
  // The connection was asked about once and seemed fine: if it fails again, that's the answer.
  const asked = useRef(false);
  const focusedAt = useRef(0);

  useEffect(() => {
    if (focused) focusedAt.current = Date.now();
  }, [focused]);

  const askServer = useEffectEvent(() => {
    for (const r of reads) if (!r.isFetchedAfterMount) void r.refetch();
  });

  const leave = useEffectEvent(() => {
    left.current = true;
    goBack('/search');
    if (state === 'removed') return;
    if (state === 'gone') {
      for (const queryKey of refresh) void client.invalidateQueries({ queryKey });
      // Two pages about the same thing close one after the other: said once.
      if (gone && showingToast() !== gone) showToast(gone);
      return;
    }
    const message = state === 'offline' ? offlineMessage(what) : didntLoad(what, reads.find((r) => r.isError)?.error);
    showToast(message, { label: 'Try again', onPress: () => router.push(again) });
  });

  useEffect(() => {
    // Only the page in front closes; one under another page or sheet waits its turn.
    if (!focused || left.current || state === 'here' || state === 'loading') return;
    if (state === 'unsure') return askServer();
    let active = true;
    const close = async () => {
      if (state === 'offline' && !asked.current) {
        asked.current = true;
        // Back already: the read carries on by itself.
        if (await checkConnection()) return;
      }
      await new Promise((done) => setTimeout(done, Math.max(0, focusedAt.current + SETTLE_MS - Date.now())));
      if (active && !left.current) leave();
    };
    void close();
    return () => {
      active = false;
    };
  }, [state, focused]);
}
