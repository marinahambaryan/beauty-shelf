import { useMutation, useQueryClient } from '@tanstack/react-query';

import type { ItemPatch, OwnershipStatus } from '@/domain/library';
import type { PersonalProductInput } from '@/domain/validation';
import { useUserId } from '@/lib/auth';
import { requireSupabase } from '@/lib/supabase';
import {
  addManually,
  applyToNewItem,
  addVariantToLibrary,
  combineEntries,
  deleteLibraryItem,
  setLibraryOrder,
  setPhoto,
  updateLibraryItem,
  type LibraryEntry,
} from './library';
import {
  addToCollection,
  createCollection,
  deleteCollection,
  markPurchased,
  removeFromCollection,
  saveShelfLayout,
  setCollectionOrder,
  updateCollection,
  updateShoppingItem,
  type CollectionLook,
  type CollectionSummary,
  type NewItem,
  type ShelfPlacement,
} from './collections';
import { cutOutLater, saveCutout } from './cutout';
import { removePhotos, uploadPhoto } from './photos';
import { keys } from './queries';
import { deleteReview, saveReview, type MyReview } from './reviews';
import { updateDisplayName } from './profile';
import { sendToCatalogue } from './submissions';

/** Anything that changes the library refreshes the lists, counts and shelf that show it. */
/** Reloads the library and collections, e.g. after a product added yourself joins the catalogue. */
export function useRefreshLibrary() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: keys.library }),
      queryClient.invalidateQueries({ queryKey: keys.collections }),
    ]);
}

export function useAddVariant() {
  const refresh = useRefreshLibrary();
  return useMutation({
    mutationFn: (input: { variantId: string; status: OwnershipStatus; notes: string | null }) =>
      addVariantToLibrary(requireSupabase(), input),
    onSuccess: () => refresh(),
  });
}

/**
 * A catalogue product picked in "Which one is it?" (D83), added with what the New product form
 * already said: where it goes, the "Yours" answers (dates, rating…), their own photo and the
 * routine shelf. Nothing is asked twice. Already in their products: nothing changes.
 */
export function useAddCatalogueFromForm() {
  const userId = useUserId();
  const refresh = useRefreshLibrary();
  return useMutation({
    mutationFn: async (input: {
      variantId: string;
      status: OwnershipStatus;
      notes: string | null;
      patch?: ItemPatch;
      photoUri?: string | null;
      /** The photo is a shop's or one found online: cut it out too (D85). */
      photoFromShop?: boolean;
      /** Its cut-out, already made on the form (D90). */
      photoCutout?: string | null;
      routine?: { shelf: { id: string; version: number } | null; placements: ShelfPlacement[]; name: string };
    }): Promise<{ libraryItemId: string; created: boolean; partial: boolean }> => {
      const db = requireSupabase();
      const r = await addVariantToLibrary(db, { variantId: input.variantId, status: input.status, notes: input.notes });
      let partial = false;
      if (!r.created) return { ...r, partial };
      try {
        if (input.patch) await applyToNewItem(db, r.libraryItemId, input.patch);
      } catch {
        partial = true;
      }
      if (input.photoUri) {
        let path: string | null = null;
        try {
          path = await uploadPhoto(db, userId, input.photoUri);
          const { data } = await db.from('library_items').select('version').eq('id', r.libraryItemId).single();
          if (data) await updateLibraryItem(db, { id: r.libraryItemId, version: data.version, patch: { photo_path: path } });
          if (input.photoFromShop && input.photoCutout) await saveCutout(db, path, input.photoCutout);
          else if (input.photoFromShop) cutOutLater(db, path, input.photoUri);
        } catch {
          partial = true;
          await removePhotos(db, [path]);
        }
      }
      try {
        if (input.routine) await saveShelfLayout(db, input.routine.shelf, [...input.routine.placements, { libraryItemId: r.libraryItemId, note: null }], input.routine.name);
      } catch {
        partial = true;
      }
      return { ...r, partial };
    },
    onSuccess: () => refresh(),
  });
}

/** "Make it one" on the Two of the same card (D84). */
export function useCombineEntries() {
  const refresh = useRefreshLibrary();
  return useMutation({
    mutationFn: ({ keepId, dropId }: { keepId: string; dropId: string }) => combineEntries(requireSupabase(), keepId, dropId),
    onSettled: () => refresh(),
  });
}

export function useAddManually() {
  const userId = useUserId();
  const refresh = useRefreshLibrary();
  return useMutation({
    /**
     * Creates the product, then applies what else the form asked (D49): the "Yours" answers,
     * and a place on the routine shelf. The product is added either way; `partial` says if
     * one of those follow-ups didn't save, so the product page can say so.
     */
    mutationFn: async (
      input: PersonalProductInput & {
        photoUri: string | null;
        sourceUrl?: string | null;
        imageFromShop?: boolean;
        cutoutBase64?: string | null;
        patch?: ItemPatch;
        routine?: { shelf: { id: string; version: number } | null; placements: ShelfPlacement[]; name: string };
      },
    ): Promise<{ id: string; partial: boolean }> => {
      const db = requireSupabase();
      const id = await addManually(db, userId, input);
      let partial = false;
      try {
        if (input.patch) await applyToNewItem(db, id, input.patch);
      } catch {
        partial = true;
      }
      try {
        if (input.routine) await saveShelfLayout(db, input.routine.shelf, [...input.routine.placements, { libraryItemId: id, note: null }], input.routine.name);
      } catch {
        partial = true;
      }
      return { id, partial };
    },
    onSuccess: () => refresh(),
  });
}

export function useUpdateItem() {
  const refresh = useRefreshLibrary();
  return useMutation({
    mutationFn: (input: { id: string; version: number; patch: ItemPatch }) => updateLibraryItem(requireSupabase(), input),
    // Not on error: a stale save keeps the person's edits on screen until they choose Reload.
    onSuccess: () => refresh(),
  });
}

export function useSetPhoto() {
  const userId = useUserId();
  const refresh = useRefreshLibrary();
  return useMutation({
    mutationFn: ({ entry, uri, fromShop }: { entry: LibraryEntry; uri: string | null; fromShop?: boolean }) =>
      setPhoto(requireSupabase(), userId, entry, uri, { fromShop }),
    onSettled: () => refresh(),
  });
}

export function useDeleteItem() {
  const queryClient = useQueryClient();
  const refresh = useRefreshLibrary();
  return useMutation({
    mutationFn: async (entry: LibraryEntry) => {
      const db = requireSupabase();
      await deleteLibraryItem(db, entry.id);
      // A manually added product is deleted with its only entry, so its photo goes too.
      await removePhotos(db, [entry.photoPath, entry.source === 'personal' ? entry.imagePath : null]);
    },
    onSuccess: (_data, entry) => {
      queryClient.setQueryData<LibraryEntry[]>(keys.library, (old) => old?.filter((e) => e.id !== entry.id));
      return refresh();
    },
  });
}

export function useSaveShelf() {
  const queryClient = useQueryClient();
  return useMutation({
    /** Layout first (creating the shelf if needed), then the name if it changed. */
    mutationFn: async (input: {
      shelf: { id: string; version: number; name: string } | null;
      placements: ShelfPlacement[];
      name: string;
    }) => {
      const db = requireSupabase();
      const saved = await saveShelfLayout(db, input.shelf, input.placements, input.name);
      if (input.shelf && input.shelf.name !== input.name) {
        await updateCollection(db, { id: saved.id, version: saved.version, patch: { name: input.name } });
        // Renaming moved the version on again; the caller refetches before saving again.
        return { id: saved.id, version: null };
      }
      return saved;
    },
    // Also on error: a version conflict means the stored shelf moved on, so fetch it.
    onSettled: () => queryClient.invalidateQueries({ queryKey: keys.collections }),
  });
}

/** Collection changes refresh the collections; adding or deleting can touch the library too. */
function useRefreshCollections() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: keys.collections });
}

export function useCreateCollection() {
  const refresh = useRefreshCollections();
  return useMutation({
    mutationFn: (input: { name: string; look: CollectionLook }) => createCollection(requireSupabase(), input),
    onSuccess: () => refresh(),
  });
}

export function useUpdateCollection() {
  const refresh = useRefreshCollections();
  return useMutation({
    mutationFn: (input: { id: string; version: number; patch: { name?: string; look?: CollectionLook } }) =>
      updateCollection(requireSupabase(), input),
    onSettled: () => refresh(),
  });
}

export function useDeleteCollection() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteCollection(requireSupabase(), id),
    onSuccess: (_d, id) => {
      queryClient.setQueryData<CollectionSummary[]>(keys.collections, (old) => old?.filter((c) => c.id !== id));
      return queryClient.invalidateQueries({ queryKey: keys.collections });
    },
  });
}

export function useAddToCollection() {
  const refresh = useRefreshCollections();
  return useMutation({
    mutationFn: (input: { collectionId: string; items: NewItem[] }) =>
      addToCollection(requireSupabase(), input.collectionId, input.items),
    onSettled: () => refresh(),
  });
}

export function useRemoveFromCollection() {
  const refresh = useRefreshCollections();
  return useMutation({
    mutationFn: (itemIds: string[]) => removeFromCollection(requireSupabase(), itemIds),
    onSettled: () => refresh(),
  });
}

export function useSetCollectionOrder() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { id: string; version: number; itemIds: string[] }) => setCollectionOrder(requireSupabase(), input),
    // Show the new order straight away; the refetch confirms it (or undoes it on error).
    onMutate: (input) => {
      const previous = queryClient.getQueryData<CollectionSummary[]>(keys.collections);
      queryClient.setQueryData<CollectionSummary[]>(keys.collections, (old) =>
        old?.map((c) => {
          if (c.id !== input.id) return c;
          const byId = new Map(c.items.map((i) => [i.id, i]));
          return { ...c, items: input.itemIds.flatMap((id) => (byId.has(id) ? [byId.get(id)!] : [])) };
        }),
      );
      return { previous };
    },
    // Offline the refetch waits, so put the old order back now rather than show an unsaved one.
    onError: (_e, _input, context) => queryClient.setQueryData(keys.collections, context?.previous),
    onSettled: () => queryClient.invalidateQueries({ queryKey: keys.collections }),
  });
}

export function useUpdateShoppingItem() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { id: string; checked?: boolean; quantity?: number }) =>
      updateShoppingItem(requireSupabase(), input.id, input),
    onMutate: (input) => {
      const previous = queryClient.getQueryData<CollectionSummary[]>(keys.collections);
      queryClient.setQueryData<CollectionSummary[]>(keys.collections, (old) =>
        old?.map((c) => ({
          ...c,
          items: c.items.map((i) =>
            i.id === input.id
              ? { ...i, checked: input.checked ?? i.checked, quantity: input.quantity ?? i.quantity }
              : i,
          ),
        })),
      );
      return { previous };
    },
    onError: (_e, _input, context) => queryClient.setQueryData(keys.collections, context?.previous),
    onSettled: () => queryClient.invalidateQueries({ queryKey: keys.collections }),
  });
}

export function useMarkPurchased() {
  const refresh = useRefreshLibrary();
  return useMutation({
    mutationFn: (input: { itemId: string; remove: boolean }) => markPurchased(requireSupabase(), input),
    onSettled: () => refresh(),
  });
}

export function useSendToCatalogue(personalProductId: string) {
  const queryClient = useQueryClient();
  const refresh = useRefreshLibrary();
  return useMutation({
    mutationFn: ({ note, sharePhoto }: { note: string | null; sharePhoto?: boolean }) =>
      sendToCatalogue(requireSupabase(), { personalProductId, note, sharePhoto }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: keys.submission(personalProductId) });
      refresh();
    },
  });
}

/**
 * Posts or edits your public review. Sets the name reviews show first when you didn't
 * have one, so posting is one step.
 */
export function useSaveReview() {
  const queryClient = useQueryClient();
  const userId = useUserId();
  return useMutation({
    mutationFn: async (input: {
      productId: string;
      rating: number;
      body: string | null;
      existing: Pick<MyReview, 'id' | 'version'> | null;
      displayName?: string;
    }) => {
      const db = requireSupabase();
      if (input.displayName) await updateDisplayName(db, userId, input.displayName);
      await saveReview(db, input);
    },
    onSettled: (_d, _e, input) =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: keys.reviews(input.productId) }),
        queryClient.invalidateQueries({ queryKey: keys.profile }),
      ]),
  });
}

export function useDeleteReview() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { id: string; productId: string }) => deleteReview(requireSupabase(), input.id),
    onSettled: (_d, _e, input) => queryClient.invalidateQueries({ queryKey: keys.reviews(input.productId) }),
  });
}

/**
 * Saves a tab's custom order. The list updates on screen at once (optimistic) and is
 * refreshed from the server afterwards, so a failed save puts the old order back.
 */
export function useSetLibraryOrder() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ status, ids }: { status: OwnershipStatus; ids: string[] }) => setLibraryOrder(requireSupabase(), status, ids),
    onMutate: async ({ ids }) => {
      await queryClient.cancelQueries({ queryKey: keys.library });
      const previous = queryClient.getQueryData<LibraryEntry[]>(keys.library);
      const position = new Map(ids.map((id, i) => [id, i]));
      queryClient.setQueryData<LibraryEntry[]>(keys.library, (old) =>
        old?.map((e) => (position.has(e.id) ? { ...e, position: position.get(e.id) ?? null } : e)),
      );
      return { previous };
    },
    onError: (_e, _input, context) => queryClient.setQueryData(keys.library, context?.previous),
    onSettled: () => queryClient.invalidateQueries({ queryKey: keys.library, exact: true }),
  });
}
