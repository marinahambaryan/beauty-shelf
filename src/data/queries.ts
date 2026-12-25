import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { useCallback, useMemo } from 'react';

import type { ProductEvent } from '@/domain/events';
import type { ProductCategory } from '@/domain/library';
import { pickShelf, useCurrentShelfId } from '@/lib/current-shelf';
import { useHiddenProducts } from '@/lib/removing';
import { requireSupabase } from '@/lib/supabase';
import { listShopLinks, supabaseCatalog } from './catalog';
import { listCollections, type CollectionSummary } from './collections';
import { listRecentEvents } from './events';
import { getMyReview, getRatingSummary, listReviews, listTopRated } from './reviews';
import { collectionsWithout, withoutProducts } from './hidden';
import { libraryCounts, listLibrary, type LibraryEntry } from './library';
import { getProfile } from './profile';
import { getSubmission } from './submissions';

/** Central query keys so mutations can invalidate precisely. */
export const keys = {
  library: ['library'] as const,
  libraryCounts: ['library', 'counts'] as const,
  /** Under 'library' so every library write refreshes it too. */
  recentEvents: ['library', 'events'] as const,
  collections: ['collections'] as const,
  profile: ['profile'] as const,
  catalogSearch: (query: string, category: ProductCategory | null) => ['catalog', 'search', query, category] as const,
  catalogProduct: (id: string) => ['catalog', 'product', id] as const,
  submission: (personalProductId: string) => ['submission', personalProductId] as const,
  /** Everything about one product's public ratings, so a review write refreshes it all. */
  reviews: (productId: string) => ['reviews', productId] as const,
  myReview: (productId: string) => ['reviews', productId, 'mine'] as const,
  ratingSummary: (productId: string) => ['reviews', productId, 'summary'] as const,
  reviewList: (productId: string) => ['reviews', productId, 'list'] as const,
  topRated: ['reviews', 'top'] as const,
};

/** Your products. One you just removed is out of every list at once, while Undo can still bring it back. */
export function useLibrary() {
  const hidden = useHiddenProducts();
  return useQuery({
    queryKey: keys.library,
    queryFn: () => listLibrary(requireSupabase()),
    select: useCallback((all: LibraryEntry[]) => withoutProducts(all, (e) => e.id, hidden), [hidden]),
  });
}
export const useLibraryCounts = () =>
  useQuery({ queryKey: keys.libraryCounts, queryFn: () => libraryCounts(requireSupabase()) });
export function useRecentEvents() {
  const hidden = useHiddenProducts();
  return useQuery({
    queryKey: keys.recentEvents,
    queryFn: () => listRecentEvents(requireSupabase(), 100),
    select: useCallback((all: ProductEvent[]) => withoutProducts(all, (e) => e.libraryItemId, hidden), [hidden]),
  });
}
export function useCollections() {
  const hidden = useHiddenProducts();
  return useQuery({
    queryKey: keys.collections,
    queryFn: () => listCollections(requireSupabase()),
    select: useCallback((all: CollectionSummary[]) => collectionsWithout(all, hidden), [hidden]),
  });
}
export const useProfile = () => useQuery({ queryKey: keys.profile, queryFn: () => getProfile(requireSupabase()) });
/** Your shelves, oldest first, read from the collections list. */
export function useShelves() {
  const collections = useCollections();
  const shelves = useMemo(() => (collections.data ?? []).filter((c) => c.type === 'shelf'), [collections.data]);
  return { ...collections, shelves };
}

/** The shelf Home shows: the one picked on this device, else the first. */
export function useShelf() {
  const result = useShelves();
  const remembered = useCurrentShelfId();
  return { ...result, shelf: pickShelf(result.shelves, remembered) };
}

/** One library entry, read from the library list so every screen agrees on it. */
export function useLibraryItem(id: string | undefined) {
  const library = useLibrary();
  const entry = id ? library.data?.find((e) => e.id === id) : undefined;
  return { ...library, entry };
}

/** The latest time a product added manually was sent to the catalogue. */
export const useSubmission = (personalProductId: string) =>
  useQuery({
    queryKey: keys.submission(personalProductId),
    queryFn: () => getSubmission(requireSupabase(), personalProductId),
  });

/**
 * While the next search loads, the previous results stay on screen only if they're for the same
 * category (typing more of a name). Switching category shows "Searching" instead, never the
 * last category's products under the new heading.
 */
const sameCategoryOnly =
  (category: ProductCategory | null) =>
  <T,>(previous: T | undefined, previousQuery: { queryKey: readonly unknown[] } | undefined): T | undefined =>
    previousQuery && previousQuery.queryKey[3] === category ? previous : undefined;

/** Catalogue search. Keeps the previous results on screen while the next query loads (same category). */
export const useCatalogSearch = (query: string, category: ProductCategory | null, enabled = true) =>
  useQuery({
    queryKey: keys.catalogSearch(query, category),
    enabled,
    queryFn: () => supabaseCatalog(requireSupabase()).search({ query, category: category ?? undefined }),
    placeholderData: sameCategoryOnly(category),
    staleTime: 5 * 60_000,
  });

/** Results come 20 at a time (D74); the next page loads as you scroll to the end. */
export const SEARCH_PAGE = 20;
export const useCatalogSearchPages = (query: string, category: ProductCategory | null, enabled = true) =>
  useInfiniteQuery({
    queryKey: [...keys.catalogSearch(query, category), 'pages'] as const,
    enabled,
    initialPageParam: 0,
    queryFn: ({ pageParam }) =>
      supabaseCatalog(requireSupabase()).search({ query, category: category ?? undefined, limit: SEARCH_PAGE, offset: pageParam }),
    getNextPageParam: (last, all) => (last.length < SEARCH_PAGE ? undefined : all.length * SEARCH_PAGE),
    placeholderData: sameCategoryOnly(category),
    staleTime: 5 * 60_000,
  });

/** Brands that could be the first words of what was typed (splitBrand). */
export const useBrandsLike = (typed: string, enabled = true) => {
  const word = typed.trim().split(/\s+/)[0] ?? '';
  return useQuery({
    queryKey: ['catalog', 'brands', word.toLowerCase()] as const,
    enabled: enabled && word.length > 1,
    queryFn: () => supabaseCatalog(requireSupabase()).brandsStarting(word),
    staleTime: 5 * 60_000,
  });
};

export const useCatalogCount = (query: string, category: ProductCategory | null, enabled = true) =>
  useQuery({
    queryKey: [...keys.catalogSearch(query, category), 'count'] as const,
    enabled,
    queryFn: () => supabaseCatalog(requireSupabase()).count({ query, category: category ?? undefined }),
    placeholderData: sameCategoryOnly(category),
    staleTime: 5 * 60_000,
  });

export const useCatalogProduct = (id: string | undefined) =>
  useQuery({
    queryKey: keys.catalogProduct(id ?? ''),
    queryFn: () => supabaseCatalog(requireSupabase()).getProduct(id ?? ''),
    enabled: Boolean(id),
    staleTime: 5 * 60_000,
  });

/** Your own public review of a catalogue product; nothing for products added manually. */
export const useMyReview = (productId: string | null | undefined) =>
  useQuery({
    queryKey: keys.myReview(productId ?? ''),
    queryFn: () => getMyReview(requireSupabase(), productId as string),
    enabled: Boolean(productId),
  });
export const useRatingSummary = (productId: string | null | undefined) =>
  useQuery({
    queryKey: keys.ratingSummary(productId ?? ''),
    queryFn: () => getRatingSummary(requireSupabase(), productId as string),
    enabled: Boolean(productId),
  });
/** Where to buy a catalogue product (D44). */
export const useShopLinks = (productId: string | null | undefined) =>
  useQuery({
    queryKey: ['shopLinks', productId ?? ''],
    queryFn: () => listShopLinks(requireSupabase(), productId as string),
    enabled: Boolean(productId),
  });
/** The three newest written reviews for the product page. */
export const useReviews = (productId: string | null | undefined, limit = 3) =>
  useQuery({
    queryKey: [...keys.reviewList(productId ?? ''), limit],
    queryFn: () => listReviews(requireSupabase(), productId as string, limit),
    enabled: Boolean(productId),
  });

/** "See all": every written review, newest first, 20 at a time. */
const REVIEW_PAGE = 20;
export const useReviewPages = (productId: string) =>
  useInfiniteQuery({
    queryKey: [...keys.reviewList(productId), 'pages'] as const,
    initialPageParam: 0,
    queryFn: ({ pageParam }) => listReviews(requireSupabase(), productId, REVIEW_PAGE, pageParam),
    getNextPageParam: (last, all) => (last.length < REVIEW_PAGE ? undefined : all.length * REVIEW_PAGE),
  });

/** Search's "Top rated": public ratings only, never what people keep in their libraries. */
export const useTopRated = () =>
  useQuery({ queryKey: keys.topRated, queryFn: () => listTopRated(requireSupabase(), 5), staleTime: 10 * 60_000 });
