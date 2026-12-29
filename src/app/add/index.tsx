import { useLocalSearchParams } from 'expo-router';

import { CatalogSearch } from '@/components/catalog-search';

/** Add product, step one, opened over the tabs: the same search as the Search tab, with a Close button. `to` is the page its + was on. */
export default function AddSearchScreen() {
  const { to } = useLocalSearchParams<{ to?: string }>();
  return <CatalogSearch modal to={to === 'wishlist' || to === 'finished' ? to : 'owned'} />;
}
