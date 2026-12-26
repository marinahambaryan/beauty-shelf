import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';

import { PRODUCT_SORTS, type ProductSort } from '@/domain/products';

const KEY = 'beauty-shelf/products-sort';

/** How All products is sorted, remembered on this device. */
let sort: ProductSort = 'expiring';
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

AsyncStorage.getItem(KEY)
  .then((saved) => {
    const known = PRODUCT_SORTS.find((s) => s === saved);
    if (!known) return;
    sort = known;
    emit();
  })
  .catch(() => {});

export function setProductsSort(next: ProductSort) {
  sort = next;
  emit();
  AsyncStorage.setItem(KEY, next).catch(() => {});
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
export const useProductsSort = () => useSyncExternalStore(subscribe, () => sort, () => sort);
