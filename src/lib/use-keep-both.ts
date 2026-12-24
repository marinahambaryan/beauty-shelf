import { useQueryClient } from '@tanstack/react-query';

import type { LibraryEntry } from '@/data/library';
import { keys } from '@/data/queries';
import { twiceCardIds } from '@/domain/attention';
import { dismissCard } from './dismissed-cards';

/** You added another one on purpose, so Home doesn't ask "Two of the same". Call it once the library has it. */
export function useKeepBoth() {
  const queryClient = useQueryClient();
  return (addedId: string) => twiceCardIds(queryClient.getQueryData<LibraryEntry[]>(keys.library) ?? [], addedId).forEach(dismissCard);
}
