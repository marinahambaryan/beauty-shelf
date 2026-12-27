import { useMutation, useQueryClient } from '@tanstack/react-query';

import { restorePatch, type ItemPatch, type OwnershipStatus } from '@/domain/library';
import { placingPatch, type Placing } from '@/domain/my-shelf';
import { ratingFollows } from '@/domain/rating';
import { undoUsedUp } from '@/domain/swipe';
import { splitVariant } from '@/domain/variant';
import type { PersonalProductInput } from '@/domain/validation';
import { useUserId } from '@/lib/auth';
import { markRemovedHere } from '@/lib/empty-page';
import { changedElsewhere } from '@/lib/errors';
import { finishRemoval, removeWithUndo } from '@/lib/removing';
import { requireSupabase } from '@/lib/supabase';
import { showToast } from '@/lib/toast';
import {
  addManually,
  applyToNewItem,
  addVariantToLibrary,
  combineEntries,
  deleteLibraryItem,
  setLibraryOrder,
  setPhoto,
  takeOutOfHave,
  updateLibraryItem,
  type LibraryEntry,
} from './library';
import {
  addToCollection,
  createCollection,
  deleteCollection,
  markPurchased,
  noteOnShelves,
  putBackOnShelves,
  putLastOnShelf,
  removeFromCollection,
  saveShelfLayout,
  setCollectionOrder,
  shelfSpots,
  takeOffShelves,
  updateCollection,
  updateShoppingItem,
  type CollectionLook,
  type CollectionSummary,
  type NewItem,
  type ShelfPlacement,
  type ShelfSpot,
} from './collections';
import { cutOutLater, saveCutout } from './cutout';
import { removePhotos, uploadPhoto } from './photos';
import { keys } from './queries';
import { deleteReview, saveReview, type MyReview } from './reviews';
import { updateDisplayName } from './profile';
import { addNewToCatalogue, reportProduct, sendToCatalogue, type ReportReason } from './submissions';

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

/** After an add: the library, and Search, where a new product should turn up straight away. */
function useRefreshAfterAdd() {
  const queryClient = useQueryClient();
  const refresh = useRefreshLibrary();
  return () => {
    void queryClient.invalidateQueries({ queryKey: ['catalog', 'search'] });
    return refresh();
  };
}

export function useAddVariant() {
  const refresh = useRefreshLibrary();
  return useMutation({
    mutationFn: async (input: { variantId: string; status: OwnershipStatus; notes: string | null }) => {
      await finishRemoval();
      return addVariantToLibrary(requireSupabase(), input);
    },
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
      /** Put it on this shelf, the one Home shows; null when there's none yet. */
      routine?: { shelfId: string | null };
    }): Promise<{ libraryItemId: string; created: boolean; partial: boolean }> => {
      const db = requireSupabase();
      await finishRemoval();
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
          const { data, error } = await db.from('library_items').select('version').eq('id', r.libraryItemId).single();
          if (error) throw error;
          await updateLibraryItem(db, { id: r.libraryItemId, version: data.version, patch: { photo_path: path } });
          if (input.photoFromShop && input.photoCutout) await saveCutout(db, path, input.photoCutout);
          else if (input.photoFromShop) cutOutLater(db, path, input.photoUri);
        } catch {
          partial = true;
          await removePhotos(db, [path]);
        }
      }
      try {
        if (input.routine) await putLastOnShelf(db, r.libraryItemId, input.routine.shelfId);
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
  const spotsOf = useShelfSpots();
  return useMutation({
    mutationFn: async ({ keepId, dropId }: { keepId: string; dropId: string }): Promise<void> => {
      const db = requireSupabase();
      await finishRemoval();
      // The one on the shelf may be the one that goes: its place and note go to the one that stays.
      const spots = spotsOf(dropId);
      await combineEntries(db, keepId, dropId);
      await putBackOnShelves(db, keepId, spots).catch(() => false);
    },
    onSettled: () => refresh(),
  });
}

export function useAddManually() {
  const userId = useUserId();
  const refresh = useRefreshAfterAdd();
  return useMutation({
    /**
     * Creates the product, then applies what else the form asked (D49): the "Yours" answers,
     * and a place on the routine shelf. The product is added either way; `partial` says if
     * one of those follow-ups didn't save, so the product page can say so. Joining the catalogue
     * (D81) is part of it, so it still happens when the form is left meanwhile; it's best
     * effort, and the product page offers it again.
     */
    mutationFn: async (
      input: PersonalProductInput & {
        photoUri: string | null;
        sourceUrl?: string | null;
        imageFromShop?: boolean;
        cutoutBase64?: string | null;
        patch?: ItemPatch;
        catalogue: Parameters<typeof addNewToCatalogue>[2];
        /** Put it on this shelf, the one Home shows; null when there's none yet. */
        routine?: { shelfId: string | null };
      },
    ): Promise<{ id: string; partial: boolean }> => {
      const db = requireSupabase();
      await finishRemoval();
      const id = await addManually(db, userId, input);
      let partial = false;
      try {
        if (input.patch) await applyToNewItem(db, id, input.patch);
      } catch {
        partial = true;
      }
      try {
        if (input.routine) await putLastOnShelf(db, id, input.routine.shelfId);
      } catch {
        partial = true;
      }
      await addNewToCatalogue(db, id, input.catalogue).catch(() => false);
      return { id, partial };
    },
    onSuccess: () => refresh(),
  });
}

/**
 * Changes one product. Refused because it changed on another device, it fetches the newer version,
 * or every next try would be refused too. `keepsEdits` is for the editor: its page says so itself,
 * with Reload.
 */
export function useUpdateItem({ keepsEdits = false }: { keepsEdits?: boolean } = {}) {
  const refresh = useRefreshLibrary();
  return useMutation({
    mutationFn: (input: { id: string; version: number; patch: ItemPatch }) => updateLibraryItem(requireSupabase(), input),
    onSuccess: () => refresh(),
    onError: (e) => (!keepsEdits && changedElsewhere(e) ? refresh() : undefined),
  });
}

/** Where a product stands on your shelves now. Read it before a change that takes it off them, for Undo. */
export function useShelfSpots() {
  const queryClient = useQueryClient();
  return (libraryItemId: string) => shelfSpots(queryClient.getQueryData<CollectionSummary[]>(keys.collections) ?? [], libraryItemId);
}

/**
 * Undo for Used up and Toss it: back in Have as it was, with its dates, Want, its place on the
 * shelf and its note on the glass. `whole` is false when it's back in Have but some of that
 * didn't save. When it arrived in Have (for Recently added) is the database's own, and stays new.
 */
export function useUndoLeftHave() {
  const refresh = useRefreshLibrary();
  return useMutation({
    mutationFn: async (input: { before: LibraryEntry; version: number; did: 'usedUp' | 'tossed'; spots: ShelfSpot[] }): Promise<{ whole: boolean }> => {
      const db = requireSupabase();
      await finishRemoval();
      const { first, then } = input.did === 'usedUp' ? undoUsedUp(input.before) : { first: restorePatch(), then: null };
      const version = await updateLibraryItem(db, { id: input.before.id, version: input.version, patch: first });
      let whole = true;
      try {
        if (then) await updateLibraryItem(db, { id: input.before.id, version, patch: then });
      } catch {
        whole = false;
      }
      try {
        if (!(await putBackOnShelves(db, input.before.id, input.spots))) whole = false;
      } catch {
        whole = false;
      }
      return { whole };
    },
    onSettled: () => refresh(),
  });
}

/** Your routine, from outside My shelf: put a product on it, take it off, or change its note. */
export function useRoutine() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (
      input:
        | { do: 'add'; id: string; shelfId: string | null }
        | { do: 'putBack'; id: string; spots: readonly ShelfSpot[] }
        | { do: 'takeOff'; id: string }
        | { do: 'note'; id: string; note: string | null },
    ): Promise<boolean> => {
      const db = requireSupabase();
      await finishRemoval();
      if (input.do === 'add') await putLastOnShelf(db, input.id, input.shelfId);
      else if (input.do === 'putBack') return putBackOnShelves(db, input.id, input.spots);
      else if (input.do === 'takeOff') await takeOffShelves(db, input.id);
      else await noteOnShelves(db, input.id, input.note);
      return true;
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: keys.collections }),
  });
}

/**
 * Another one of a product you have (D127): its own entry, so it has its own dates and can be used
 * up, or taken out, on its own. It joins the same catalogue product; the note comes along.
 */
export function useAddTwin() {
  const userId = useUserId();
  const refresh = useRefreshLibrary();
  return useMutation({
    mutationFn: async ({ of, how }: { of: LibraryEntry; how: Placing }): Promise<string> => {
      const db = requireSupabase();
      await finishRemoval();
      // In the catalogue it finds the same shade by its whole label, so that stays in one piece.
      const { shade, size } = of.catalogueVariantId ? { shade: of.variant, size: null } : splitVariant(of.variant);
      const id = await addManually(db, userId, {
        brand: of.brand,
        name: of.name,
        category: of.category,
        status: 'owned',
        shade,
        size,
        notes: of.notes,
        photoUri: of.catalogueVariantId ? null : of.ownPhotoUrl,
        imageFromShop: !of.catalogueVariantId && of.hasCutout,
        sourceUrl: of.sourceUrl,
      });
      // The product is there either way; without this it would only miss its place or its dates.
      try {
        await applyToNewItem(db, id, { ...placingPatch(how), ...(of.lastsMonths ? { lasts_months: of.lastsMonths } : {}) });
      } catch (error) {
        await deleteLibraryItem(db, id).catch(() => undefined);
        throw error;
      }
      if (of.catalogueVariantId) await addNewToCatalogue(db, id, { pageImages: [], barcode: null });
      return id;
    },
    onSettled: () => refresh(),
  });
}

/** Undo for that, or for a product just added from Search: it was never there. */
export function useTakeBackAdd() {
  const queryClient = useQueryClient();
  const deleteNow = useDeleteNow();
  return useMutation({
    mutationFn: async (id: string) => {
      const entry = queryClient.getQueryData<LibraryEntry[]>(keys.library)?.find((e) => e.id === id);
      if (entry) return deleteNow(entry);
      await deleteLibraryItem(requireSupabase(), id);
      void queryClient.invalidateQueries({ queryKey: keys.library });
    },
  });
}

/** Out of Have, with the ones you used up before left in Empties (D127). */
export function useTakeOutOfHave() {
  const refresh = useRefreshLibrary();
  return useMutation({
    mutationFn: async (entry: LibraryEntry): Promise<'empties' | 'archived'> => {
      const db = requireSupabase();
      await finishRemoval();
      return takeOutOfHave(db, entry);
    },
    onSettled: () => refresh(),
  });
}

/** What the message says after that Undo. */
export const undoneMessage = ({ whole }: { whole: boolean }) => (whole ? 'Back in Have' : 'Back in Have. Check its dates and your routine, not everything came back.');

export function useSetPhoto() {
  const userId = useUserId();
  const refresh = useRefreshLibrary();
  return useMutation({
    mutationFn: ({ entry, uri, fromShop }: { entry: LibraryEntry; uri: string | null; fromShop?: boolean }) =>
      setPhoto(requireSupabase(), userId, entry, uri, { fromShop }),
    onSettled: () => refresh(),
  });
}

/** Deletes a product, and takes it off the lists on screen. */
function useDeleteNow() {
  const queryClient = useQueryClient();
  const refresh = useRefreshLibrary();
  return async (entry: LibraryEntry) => {
    const db = requireSupabase();
    await deleteLibraryItem(db, entry.id);
    // A manually added product is deleted with its only entry, so its photo goes too.
    await removePhotos(db, [entry.photoPath, entry.source === 'personal' ? entry.imagePath : null]);
    markRemovedHere(entry.id);
    queryClient.setQueryData<LibraryEntry[]>(keys.library, (old) => old?.filter((e) => e.id !== entry.id));
    // Not waited for: it's gone from the list already, and the page it was on goes back at once.
    void refresh();
  };
}

/** At once: Undo right after adding, and Remove without a connection, which has to say it failed. */
export function useDeleteItem() {
  return useMutation({ mutationFn: useDeleteNow() });
}

/** "Remove from my products", with Undo (D125): "Removed …" shows at the bottom of any screen. */
export function useRemoveWithUndo() {
  const deleteNow = useDeleteNow();
  return (entry: LibraryEntry, name = entry.name) => removeWithUndo({ id: entry.id, name, run: () => deleteNow(entry) });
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
      await finishRemoval();
      const saved = await saveShelfLayout(db, input.shelf, input.placements, input.name);
      if (input.shelf && input.shelf.name !== input.name) {
        await updateCollection(db, { id: saved.id, version: saved.version, patch: { name: input.name } });
        // Renaming moved the version on again; the caller refetches before saving again.
        return { id: saved.id, version: null };
      }
      return saved;
    },
    // Also on error: a version conflict means the stored shelf moved on, so fetch it. A product removed
    // on another device fails too, every time, until it's off this one: fetch your products as well.
    onError: () => void queryClient.invalidateQueries({ queryKey: keys.library }),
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
      markRemovedHere(id);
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

/** Tells the admins something is off with a catalogue product (D123). The thanks shows even if the sheet was closed first. */
export function useReportProduct() {
  return useMutation({
    // `name` is for the message if it fails after the sheet was closed.
    mutationFn: ({ productId, reason }: { productId: string; name: string; reason: ReportReason }) => reportProduct(requireSupabase(), productId, reason),
    onSuccess: () => showToast('Thanks. We’ll check it.'),
  });
}

/**
 * Posts or edits your public review. Sets the name reviews show first when you didn't
 * have one, so posting is one step. It doesn't wait for the refetch, so the page can close at
 * once; after a failure your review isn't read again, so what you typed stays put.
 * The rating on your own products follows (`ratingFollows`). Done here, so it happens from every
 * page a review is edited on, and even if that page was closed while posting.
 */
export function useSaveReview() {
  const queryClient = useQueryClient();
  const refresh = useRefreshLibrary();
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
    onSuccess: (_d, input) => {
      void queryClient.invalidateQueries({ queryKey: keys.reviews(input.productId) });
      void queryClient.invalidateQueries({ queryKey: keys.topRated });
      void queryClient.invalidateQueries({ queryKey: keys.myReviews });
      const mine = ratingFollows(queryClient.getQueryData<LibraryEntry[]>(keys.library) ?? [], input.productId, input.rating);
      if (mine.length) {
        // The review is out either way, so one of these failing isn't worth a message.
        const saves = mine.map((e) => updateLibraryItem(requireSupabase(), { id: e.id, version: e.version, patch: { rating: input.rating } }));
        void Promise.allSettled(saves).then(() => refresh());
      }
    },
    // The name may be saved even if the review wasn't.
    onSettled: () => void queryClient.invalidateQueries({ queryKey: keys.profile }),
  });
}

export function useDeleteReview() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { id: string; productId: string }) => deleteReview(requireSupabase(), input.id),
    onSuccess: (_d, input) => {
      void queryClient.invalidateQueries({ queryKey: keys.reviews(input.productId) });
      void queryClient.invalidateQueries({ queryKey: keys.topRated });
      void queryClient.invalidateQueries({ queryKey: keys.myReviews });
    },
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
