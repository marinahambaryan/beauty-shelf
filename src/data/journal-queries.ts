import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo } from 'react';

import { entriesByDay, lastLike, movePin, usedIn, type JournalEntry, type JournalProduct } from '@/domain/journal';
import { sameAs } from '@/domain/my-shelf';
import { useUserId } from '@/lib/auth';
import { markRemovedHere } from '@/lib/empty-page';
import { finishRemoval } from '@/lib/removing';
import { requireSupabase } from '@/lib/supabase';
import {
  addJournalEntry,
  addJournalPhotos,
  clearDeletedPhotos,
  deleteJournalEntry,
  getJournalEntry,
  listJournalMonth,
  listJournalOf,
  listJournalUntil,
  removeJournalPhoto,
  removeJournalPin,
  setJournalNote,
  setJournalPin,
  setJournalProducts,
  type NewPhoto,
} from './journal';
import type { LibraryEntry } from './library';
import { useLibrary } from './queries';

/** All under 'journal', so a write refreshes every page that shows it. */
export const journalKeys = {
  all: ['journal'] as const,
  month: (month: string) => ['journal', 'month', month] as const,
  entry: (id: string) => ['journal', 'entry', id] as const,
  until: (day: string) => ['journal', 'until', day] as const,
  of: (ids: readonly string[]) => ['journal', 'of', ...ids] as const,
};

/** What's saved in these months, day by day. */
export function useJournalMonths(months: readonly string[]) {
  const reads = useQueries({
    queries: months.map((month) => ({ queryKey: journalKeys.month(month), queryFn: () => listJournalMonth(requireSupabase(), month) })),
  });
  // useQueries makes a new array every time; the data in it only changes with a read.
  const stamp = reads.map((r) => r.dataUpdatedAt).join();
  const key = months.join();
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `stamp` and `key` stand for `reads`
  const days = useMemo(() => entriesByDay(reads.flatMap((r) => r.data ?? [])), [stamp, key]);
  return { days, reads: new Map(months.map((m, i) => [m, reads[i]!])) };
}

export const useJournalEntry = (id: string) => useQuery({ queryKey: journalKeys.entry(id), queryFn: () => getJournalEntry(requireSupabase(), id), enabled: id !== '' });

/** The last one at the same time of day before this moment; null when there's none. */
export function useLastLike(at: { day: string; time: string; id?: string }) {
  const { data } = useQuery({ queryKey: journalKeys.until(at.day), queryFn: () => listJournalUntil(requireSupabase(), at.day) });
  return useMemo(() => (data ? lastLike(data, { day: at.day, time: at.time, id: at.id }) : null), [data, at.day, at.time, at.id]);
}

/** Where every one you have of this product is in your Journal. */
export function useJournalOf(entry: LibraryEntry) {
  const library = useLibrary();
  const ids = sameAs(library.data ?? [entry], entry).map((e) => e.id).sort();
  return useQuery({ queryKey: journalKeys.of(ids), queryFn: () => listJournalOf(requireSupabase(), ids) });
}

/** Turns an entry's products into ones to draw. */
export function useUsedIn() {
  const { data } = useLibrary();
  return useMemo(() => {
    const byId = new Map((data ?? []).map((e) => [e.id, e]));
    return (products: readonly JournalProduct[]) => usedIn(products, byId);
  }, [data]);
}

/** Finishes deleting photos a lost connection left behind. Once each time the Journal opens. */
export function useClearDeletedPhotos() {
  useEffect(() => void clearDeletedPhotos(requireSupabase()), []);
}

const useRefreshJournal = () => {
  const client = useQueryClient();
  return () => client.invalidateQueries({ queryKey: journalKeys.all });
};

export function useAddJournalEntry() {
  const userId = useUserId();
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (input: { day: string; time: string; photos: readonly NewPhoto[]; libraryItemIds: readonly string[] }) => {
      // One just removed can't be in it; its Undo is over.
      await finishRemoval();
      return addJournalEntry(requireSupabase(), userId, input);
    },
    onSuccess: async (id) => {
      void client.invalidateQueries({ queryKey: journalKeys.all });
      // Its page opens next: ready, instead of loading first.
      await client.prefetchQuery({ queryKey: journalKeys.entry(id), queryFn: () => getJournalEntry(requireSupabase(), id) });
    },
  });
}

export function useAddJournalPhotos(entryId: string) {
  const userId = useUserId();
  const refresh = useRefreshJournal();
  return useMutation({
    mutationFn: (photos: readonly NewPhoto[]) => addJournalPhotos(requireSupabase(), userId, entryId, photos),
    onSuccess: refresh,
  });
}

export function useSetJournalProducts(entryId: string) {
  const refresh = useRefreshJournal();
  return useMutation({
    mutationFn: async (libraryItemIds: readonly string[]) => {
      await finishRemoval();
      await setJournalProducts(requireSupabase(), entryId, libraryItemIds);
    },
    onSuccess: refresh,
  });
}

export function useSetJournalNote(entryId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (note: string) => setJournalNote(requireSupabase(), entryId, note),
    onSuccess: (_done, note) => {
      client.setQueryData<JournalEntry | null>(journalKeys.entry(entryId), (e) => (e ? { ...e, note: note.trim() || null } : e));
      return client.invalidateQueries({ queryKey: journalKeys.all });
    },
  });
}

export function useRemoveJournalPhoto(entryId: string) {
  const refresh = useRefreshJournal();
  return useMutation({ mutationFn: (photoId: string) => removeJournalPhoto(requireSupabase(), entryId, photoId), onSuccess: refresh });
}

type PinChange = { productId: string; to: { photoId: string; x: number; y: number } | null };
/** Puts, moves or (`to: null`) takes off a pin. It shows at once, and goes back when it can't be saved. */
export function useChangePin(entryId: string) {
  const client = useQueryClient();
  const key = journalKeys.entry(entryId);
  return useMutation({
    mutationFn: ({ productId, to }: PinChange) => (to ? setJournalPin(requireSupabase(), { productId, ...to }) : removeJournalPin(requireSupabase(), productId)),
    onMutate: async ({ productId, to }) => {
      await client.cancelQueries({ queryKey: key });
      const before = client.getQueryData<JournalEntry | null>(key);
      if (before) client.setQueryData<JournalEntry>(key, { ...before, photos: movePin(before.photos, productId, to) });
      return { before };
    },
    onError: (_e, _change, context) => client.setQueryData(key, context?.before),
    onSettled: () => client.invalidateQueries({ queryKey: key }),
  });
}

export function useDeleteJournalEntry(entryId: string) {
  const refresh = useRefreshJournal();
  return useMutation({
    mutationFn: () => deleteJournalEntry(requireSupabase(), entryId),
    onSuccess: () => {
      markRemovedHere(entryId);
      // Not waited for: the page closes itself first, before it reads that its entry is gone.
      void refresh();
    },
  });
}
